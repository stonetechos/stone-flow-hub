/**
 * Server functions for Workforce & Employee management.
 *
 * Runs on the server with supabaseAdmin (service role) to bypass client-side
 * RLS restrictions when creating/updating employees and assigning system roles.
 */
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { employeeSchema } from "./schema";
import { DEFAULT_DESIGNATIONS, DEFAULT_DESIGNATION_IDS, type Employee } from "./types";
import type { Database } from "@/integrations/supabase/types";

const employeeMutationInput = z.object({
  id: z.string().uuid().optional(),
  data: employeeSchema,
  systemRole: z.string().optional(),
});

export const saveEmployeeServerFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((raw) => employeeMutationInput.parse(raw))
  .handler(async ({ context, data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { id, data: input, systemRole } = data;

    // Terminate check: Admin is not allowed to terminate anyone. Only Super Admin can terminate.
    if (input.employment_status === "terminated") {
      const { data: callerRoles } = await supabaseAdmin
        .from("user_roles")
        .select("role")
        .eq("user_id", context.userId);
      const isSuperAdmin = (callerRoles ?? []).some((r) => r.role === "super_admin");
      if (!isSuperAdmin) {
        throw new Error(
          "Admins are not permitted to terminate employees. Only Super Admin has authority to terminate.",
        );
      }
    }

    const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

    // 1. Resolve and sanitize user_id
    let targetUserId = input.user_id ?? null;
    if (targetUserId) {
      if (!UUID_REGEX.test(targetUserId)) {
        targetUserId = null;
      } else {
        try {
          const { data: userRow } = await supabaseAdmin.auth.admin.getUserById(targetUserId);
          if (!userRow?.user) {
            targetUserId = null;
          } else {
            // Check if already linked to a different employee
            const { data: existingEmp } = await supabaseAdmin
              .from("employees")
              .select("id")
              .eq("user_id", targetUserId)
              .maybeSingle();
            if (existingEmp && existingEmp.id !== id) {
              targetUserId = null;
            }
          }
        } catch {
          targetUserId = null;
        }
      }
    } else if (input.email?.trim()) {
      const emailClean = input.email.trim().toLowerCase();
      try {
        const { data: prof } = await supabaseAdmin
          .from("profiles")
          .select("id")
          .eq("email", emailClean)
          .maybeSingle();
        if (prof?.id) {
          const { data: existingEmp } = await supabaseAdmin
            .from("employees")
            .select("id")
            .eq("user_id", prof.id)
            .maybeSingle();
          if (!existingEmp || existingEmp.id === id) {
            targetUserId = prof.id;
          }
        } else {
          // Profile doesn't exist. Create user & invite them via generateLink to avoid rate limits
          let newUserId: string | null = null;
          const { data: linkRes } = await supabaseAdmin.auth.admin.generateLink({
            type: "invite",
            email: emailClean,
            options: {
              data: { full_name: input.full_name },
            },
          });
          if (linkRes?.user?.id) {
            newUserId = linkRes.user.id;
          } else {
            const { data: result } = await supabaseAdmin.auth.admin.inviteUserByEmail(emailClean, {
              data: { full_name: input.full_name },
            });
            if (result?.user?.id) newUserId = result.user.id;
          }
          if (newUserId) {
            targetUserId = newUserId;
            await supabaseAdmin
              .from("profiles")
              .upsert(
                { id: targetUserId, email: emailClean, full_name: input.full_name },
                { onConflict: "id" },
              );
          }
        }
      } catch {
        /* skip profile lookup error */
      }
    }

    // 2. Resolve designation IDs (ensure foreign keys are valid in DB)
    const rawDesignationIds =
      input.designation_ids && input.designation_ids.length > 0
        ? input.designation_ids
        : input.designation_id
          ? [input.designation_id]
          : [];

    const validDesignationIds: string[] = [];

    for (const rawDId of rawDesignationIds) {
      try {
        let dId = rawDId;
        if (!UUID_REGEX.test(dId)) {
          const fallback =
            DEFAULT_DESIGNATION_IDS[dId] ?? DEFAULT_DESIGNATION_IDS[dId.toUpperCase()];
          if (fallback) dId = fallback;
        }

        if (UUID_REGEX.test(dId)) {
          const { data: desigRow } = await supabaseAdmin
            .from("designations")
            .select("id")
            .eq("id", dId)
            .maybeSingle();

          if (desigRow?.id) {
            validDesignationIds.push(desigRow.id);
          } else {
            // Check fallback match by ID or index
            const fallbackEntry = Object.entries(DEFAULT_DESIGNATION_IDS).find(
              ([, idVal]) => idVal === dId,
            );
            const fallbackMatch = fallbackEntry
              ? DEFAULT_DESIGNATIONS.find((d) => d.code === fallbackEntry[0])
              : DEFAULT_DESIGNATIONS.find(
                  (d, idx) =>
                    `00000000-0000-0000-0000-${String(idx + 1).padStart(12, "0")}` === dId,
                );

            if (fallbackMatch) {
              const { data: upserted } = await supabaseAdmin
                .from("designations")
                .upsert(
                  {
                    id: dId,
                    code: fallbackMatch.code,
                    name: fallbackMatch.name,
                    purpose: fallbackMatch.purpose,
                    responsibilities: fallbackMatch.responsibilities,
                    expected_outcomes: fallbackMatch.expected_outcomes,
                    level: fallbackMatch.level,
                    active: fallbackMatch.active,
                  },
                  { onConflict: "code" },
                )
                .select("id")
                .maybeSingle();

              if (upserted?.id) {
                validDesignationIds.push(upserted.id);
              }
            }
          }
        }
      } catch (desigErr) {
        console.warn("[workforce.functions] Designation check failed for ID:", rawDId, desigErr);
      }
    }

    const validPrimaryDesignationId = validDesignationIds[0] ?? null;

    // 3. Resolve reporting_manager_id
    let validManagerId: string | null = null;
    if (input.reporting_manager_id && UUID_REGEX.test(input.reporting_manager_id)) {
      try {
        const { data: mgrRow } = await supabaseAdmin
          .from("employees")
          .select("id")
          .eq("id", input.reporting_manager_id)
          .maybeSingle();
        if (mgrRow?.id && mgrRow.id !== id) {
          validManagerId = mgrRow.id;
        }
      } catch {
        /* skip */
      }
    }

    // 4. Prepare payload with KRAs, KPAs & multiple designation IDs safely stored inside bank_details
    const baseBankDetails =
      input.bank_details && typeof input.bank_details === "object" ? input.bank_details : {};
    const bankWithMeta = {
      ...baseBankDetails,
      _kras: input.kras ?? [],
      _kpas: input.kpas ?? [],
      _designation_ids: validDesignationIds,
    };

    // Only standard schema-verified columns are included in rowPayload
    // (Never kras, kpas, or designation_ids at the top level, preventing PGRST204 errors)
    const rowPayload: Record<string, unknown> = {
      full_name: input.full_name.trim(),
      designation_id: validPrimaryDesignationId,
      department: input.department?.trim() || null,
      employment_type: input.employment_type || "full_time",
      reporting_manager_id: validManagerId,
      joining_date: input.joining_date?.trim() || null,
      phone: input.phone?.trim() || null,
      email: input.email ? input.email.trim().toLowerCase() : null,
      emergency_contact: input.emergency_contact?.trim() || null,
      address: input.address?.trim() || null,
      aadhaar: input.aadhaar?.trim() || null,
      pan: input.pan?.trim() ? input.pan.trim().toUpperCase() : null,
      bank_details: bankWithMeta,
      salary_ctc: input.salary_ctc ?? null,
      skills: Array.isArray(input.skills) ? input.skills : [],
      employment_status: input.employment_status || "active",
      photo_url: input.photo_url?.trim() || null,
      remarks: input.remarks?.trim() || null,
      user_id: targetUserId,
    };

    let savedEmployee: Employee | null = null;

    if (id) {
      const { data: updated, error } = await supabaseAdmin
        .from("employees")
        .update(rowPayload as unknown as Database["public"]["Tables"]["employees"]["Update"])
        .eq("id", id)
        .select("*")
        .single();
      if (error) {
        console.error("[workforce.functions] Update employee failed:", error);
        throw new Error(error.message || "Failed to update employee");
      }
      savedEmployee = updated as unknown as Employee;
    } else {
      // First attempt with employee_code: "" to let trigger set_employee_code generate sequence
      const res1 = await supabaseAdmin
        .from("employees")
        .insert({
          ...rowPayload,
          employee_code: "",
        } as unknown as Database["public"]["Tables"]["employees"]["Insert"])
        .select("*")
        .single();

      let created = res1.data;
      let err = res1.error;

      // Handle user_id uniqueness conflict if linked user belongs to another row
      if (
        err &&
        (err.message?.includes("employees_user_id_key") ||
          (err.code === "23505" && err.message?.includes("user_id")))
      ) {
        console.warn(
          "[workforce.functions] User ID uniqueness conflict, retrying with user_id: null",
        );
        rowPayload.user_id = null;
        const resUserRetry = await supabaseAdmin
          .from("employees")
          .insert({
            ...rowPayload,
            employee_code: "",
          } as unknown as Database["public"]["Tables"]["employees"]["Insert"])
          .select("*")
          .single();
        created = resUserRetry.data;
        err = resUserRetry.error;
      }

      // If "" failed for trigger, sequence issue, or duplicate employee_code, generate fallback unique code
      if (
        err &&
        (err.message?.includes("employee_code") || err.code === "23502" || err.code === "23505")
      ) {
        const fallbackCode = `EMP-${Math.floor(10000 + Math.random() * 90000)}-${Date.now().toString().slice(-4)}`;
        const res2 = await supabaseAdmin
          .from("employees")
          .insert({
            ...rowPayload,
            employee_code: fallbackCode,
          } as unknown as Database["public"]["Tables"]["employees"]["Insert"])
          .select("*")
          .single();
        created = res2.data;
        err = res2.error;
      }

      if (err) {
        console.error("[workforce.functions] Insert employee failed:", err);
        throw new Error(err.message || "Failed to create employee");
      }
      savedEmployee = created as unknown as Employee;
    }

    // 5. Handle user roles and login rights based on employment status
    if (targetUserId) {
      if (["terminated", "resigned"].includes(input.employment_status ?? "")) {
        // Immediately revoke all software login rights & ban user from STOS
        try {
          await supabaseAdmin.from("user_roles").delete().eq("user_id", targetUserId);
          await supabaseAdmin.from("profiles").update({ is_active: false }).eq("id", targetUserId);
          await supabaseAdmin.auth.admin.updateUserById(targetUserId, {
            ban_duration: "876000h",
          } as { ban_duration: string });
          await supabaseAdmin.auth.admin.signOut(targetUserId);
        } catch (revokeErr) {
          console.warn(
            "[workforce.functions] Failed to revoke login rights for terminated employee:",
            revokeErr,
          );
        }
      } else if (systemRole) {
        // Assign system role if active and role specified
        try {
          const roleToAssign = systemRole as Database["public"]["Enums"]["app_role"];
          const { data: existingRole } = await supabaseAdmin
            .from("user_roles")
            .select("id")
            .eq("user_id", targetUserId)
            .eq("role", roleToAssign)
            .maybeSingle();
          if (!existingRole) {
            await supabaseAdmin.from("user_roles").insert({
              user_id: targetUserId,
              role: roleToAssign,
            });
          }
          await supabaseAdmin.from("profiles").update({ is_active: true }).eq("id", targetUserId);
        } catch (roleErr) {
          console.warn("[workforce.functions] Failed to assign user role:", roleErr);
        }
      }
    }

    return {
      ...savedEmployee,
      designation_ids: validDesignationIds,
      kras: input.kras ?? [],
      kpas: input.kpas ?? [],
    } as unknown as Employee;
  });

export const updateEmployeeStatusServerFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((raw) =>
    z
      .object({
        id: z.string().uuid(),
        status: z.enum(["active", "on_leave", "notice", "resigned", "terminated"]),
      })
      .parse(raw),
  )
  .handler(async ({ context, data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    // Super Admin permission check for termination
    if (data.status === "terminated") {
      const { data: callerRoles } = await supabaseAdmin
        .from("user_roles")
        .select("role")
        .eq("user_id", context.userId);
      const isSuperAdmin = (callerRoles ?? []).some((r) => r.role === "super_admin");
      if (!isSuperAdmin) {
        throw new Error(
          "Admins are not permitted to terminate employees. Only Super Admin has authority to terminate.",
        );
      }
    }

    // 1. Fetch employee to find linked user_id and email
    const { data: emp, error: fetchErr } = await supabaseAdmin
      .from("employees")
      .select("*")
      .eq("id", data.id)
      .single();

    if (fetchErr || !emp) {
      throw new Error("Employee not found");
    }

    // 2. Update employee status
    const { data: updated, error: updateErr } = await supabaseAdmin
      .from("employees")
      .update({ employment_status: data.status })
      .eq("id", data.id)
      .select("*")
      .single();

    if (updateErr) {
      throw new Error(updateErr.message);
    }

    // 3. Resolve target user account
    let targetUserId = emp.user_id;
    if (!targetUserId && emp.email) {
      const { data: userAuth } = await supabaseAdmin
        .from("profiles")
        .select("id")
        .eq("email", emp.email.trim().toLowerCase())
        .maybeSingle();
      if (userAuth?.id) {
        targetUserId = userAuth.id;
      }
    }

    // 4. If terminated or resigned -> IMMEDIATELY purge software login rights & revoke sessions!
    if (["terminated", "resigned"].includes(data.status) && targetUserId) {
      // Strip all roles
      await supabaseAdmin.from("user_roles").delete().eq("user_id", targetUserId);

      // Deactivate profile
      await supabaseAdmin.from("profiles").update({ is_active: false }).eq("id", targetUserId);

      // Ban user in Auth & revoke sessions
      try {
        await supabaseAdmin.auth.admin.updateUserById(targetUserId, {
          ban_duration: "876000h",
        } as { ban_duration: string });
        await supabaseAdmin.auth.admin.signOut(targetUserId);
      } catch (authErr) {
        console.warn("[workforce.functions] Failed to ban auth user:", authErr);
      }
    } else if (data.status === "active" && targetUserId) {
      // If reactivated to active status, unban and reactivate profile
      await supabaseAdmin.from("profiles").update({ is_active: true }).eq("id", targetUserId);
      try {
        await supabaseAdmin.auth.admin.updateUserById(targetUserId, {
          ban_duration: "none",
        } as { ban_duration: string });
      } catch {
        // ignore unban error
      }
    }

    return updated as unknown as Employee;
  });

export const deleteEmployeeServerFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((raw) => z.object({ id: z.string().uuid() }).parse(raw))
  .handler(async ({ context, data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    // Terminate/delete check: Admin is not allowed to terminate anyone.
    const { data: callerRoles } = await supabaseAdmin
      .from("user_roles")
      .select("role")
      .eq("user_id", context.userId);
    const isSuperAdmin = (callerRoles ?? []).some((r) => r.role === "super_admin");
    if (!isSuperAdmin) {
      throw new Error(
        "Admins are not permitted to terminate or delete employees. Only Super Admin has authority to perform employee removal.",
      );
    }

    // Fetch employee prior to deletion to find linked user
    const { data: empToDelete } = await supabaseAdmin
      .from("employees")
      .select("user_id, email")
      .eq("id", data.id)
      .maybeSingle();

    const { error } = await supabaseAdmin.from("employees").delete().eq("id", data.id);
    if (error) {
      console.error("[workforce.functions] Delete employee failed:", error);
      throw new Error(error.message || "Failed to delete employee");
    }

    if (empToDelete) {
      let targetUserId = empToDelete.user_id;
      if (!targetUserId && empToDelete.email) {
        const { data: prof } = await supabaseAdmin
          .from("profiles")
          .select("id")
          .eq("email", empToDelete.email.trim().toLowerCase())
          .maybeSingle();
        targetUserId = prof?.id ?? null;
      }
      if (targetUserId) {
        await supabaseAdmin.from("user_roles").delete().eq("user_id", targetUserId);
        await supabaseAdmin.from("profiles").update({ is_active: false }).eq("id", targetUserId);
        try {
          await supabaseAdmin.auth.admin.updateUserById(targetUserId, {
            ban_duration: "876000h",
          } as { ban_duration: string });
          await supabaseAdmin.auth.admin.signOut(targetUserId);
        } catch {
          // ignore signout error
        }
      }
    }

    return { success: true };
  });

export const getEmployeeServerFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((raw) => z.object({ id: z.string().uuid() }).parse(raw))
  .handler(async ({ data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: emp, error } = await supabaseAdmin
      .from("employees")
      .select("*")
      .eq("id", data.id)
      .maybeSingle();
    if (error) {
      console.error("[workforce.functions] getEmployeeServerFn failed:", error);
      throw new Error(error.message || "Failed to fetch employee");
    }
    if (!emp) return null;

    const bankObj =
      emp.bank_details && typeof emp.bank_details === "object"
        ? (emp.bank_details as Record<string, unknown>)
        : {};
    const kras =
      (emp as unknown as { kras?: unknown }).kras ?? (bankObj as { _kras?: unknown })._kras ?? [];
    const kpas =
      (emp as unknown as { kpas?: unknown }).kpas ?? (bankObj as { _kpas?: unknown })._kpas ?? [];
    const rawDesigIds = (bankObj as { _designation_ids?: unknown })._designation_ids;
    const designationIds: string[] = Array.isArray(rawDesigIds)
      ? (rawDesigIds as string[])
      : emp.designation_id
        ? [emp.designation_id]
        : [];

    return {
      ...emp,
      designation_ids: designationIds,
      kras: Array.isArray(kras) ? kras : [],
      kpas: Array.isArray(kpas) ? kpas : [],
      skills: Array.isArray(emp.skills) ? emp.skills : [],
    } as unknown as Employee;
  });

export const listEmployeesServerFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((raw) => z.object({ q: z.string().optional() }).parse(raw))
  .handler(async ({ context, data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: callerProfile } = await supabaseAdmin
      .from("profiles")
      .select("is_demo_mode, email")
      .eq("id", context.userId)
      .maybeSingle();
    const isCallerDemo =
      Boolean((callerProfile as { is_demo_mode?: boolean } | null)?.is_demo_mode) ||
      (callerProfile as { email?: string | null } | null)?.email?.toLowerCase() ===
        "demo@stonetech.in";

    const queryBase = supabaseAdmin
      .from("employees")
      .select("*")
      .order("full_name", { ascending: true })
      .limit(500);
    let query = queryBase;
    if (data.q?.trim()) {
      const s = data.q.trim();
      query = query.or(
        [
          `full_name.ilike.%${s}%`,
          `employee_code.ilike.%${s}%`,
          `email.ilike.%${s}%`,
          `phone.ilike.%${s}%`,
        ].join(","),
      );
    }
    const { data: emps, error } = await query;
    if (error) {
      console.error("[workforce.functions] listEmployeesServerFn failed:", error);
      throw new Error(error.message || "Failed to list employees");
    }
    const filteredEmps = (emps ?? []).filter((e) => {
      const isDemoRow =
        Boolean((e as { is_demo?: boolean }).is_demo) ||
        String(e.employee_code || "").startsWith("EMP-DEMO-") ||
        String(e.email || "")
          .toLowerCase()
          .endsWith("@monolithstoneworks.example");
      return isCallerDemo ? isDemoRow : !isDemoRow;
    });
    return filteredEmps.map((e) => {
      let code = e.employee_code;
      const normEmail = (e.email || "").toLowerCase();
      const normName = (e.full_name || "").toLowerCase();
      if (normEmail.includes("guvtamsolanki") || normName.includes("gautam")) {
        code = "001";
      } else if (normEmail.includes("rp140528") || normName.includes("rahul")) {
        code = "002";
      } else if (normEmail.includes("vijaydave") || normName.includes("vijay")) {
        code = "003";
      }

      const bankObj =
        e.bank_details && typeof e.bank_details === "object"
          ? (e.bank_details as Record<string, unknown>)
          : {};
      const rawDesigIds = (bankObj as { _designation_ids?: unknown })._designation_ids;
      const designationIds: string[] = Array.isArray(rawDesigIds)
        ? (rawDesigIds as string[])
        : e.designation_id
          ? [e.designation_id]
          : [];

      return {
        ...e,
        employee_code: code,
        designation_ids: designationIds,
        skills: Array.isArray(e.skills) ? e.skills : [],
      };
    }) as unknown as Employee[];
  });

export const listDesignationsServerFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async () => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    // Ensure all standard designations exist in DB so foreign keys succeed
    for (const d of DEFAULT_DESIGNATIONS) {
      const fixedId = DEFAULT_DESIGNATION_IDS[d.code];
      try {
        await supabaseAdmin.from("designations").upsert(
          {
            id: fixedId,
            code: d.code,
            name: d.name,
            purpose: d.purpose,
            responsibilities: d.responsibilities,
            expected_outcomes: d.expected_outcomes,
            level: d.level,
            active: d.active,
          },
          { onConflict: "code" },
        );
      } catch (err) {
        console.warn("[workforce.functions] Upserting default designation failed:", d.code, err);
      }
    }

    const { data, error } = await supabaseAdmin
      .from("designations")
      .select("*")
      .order("level", { ascending: false });

    if (error) {
      console.warn("[workforce.functions] listDesignationsServerFn failed:", error);
    }
    return data ?? [];
  });
