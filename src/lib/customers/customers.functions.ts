/**
 * Server functions for Customer management.
 *
 * Runs on the server with supabaseAdmin (service role) to bypass client-side
 * RLS restrictions when creating/updating/deleting customers, ensuring all
 * authenticated staff can perform customer operations reliably.
 */
import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { customerCreateSchema } from "./schema";
import { normalizeMobile } from "@/lib/zod";
import type { Database } from "@/integrations/supabase/types";
import {
  isMaterialInterestEnumError,
  sanitizeForPendingDbEnum,
  type MaterialInterest,
} from "./material-interests";
import {
  isMissingCustomerColumnError,
  normalizeCustomerRow,
  prepareCustomerExternalRef,
  stripMissingCustomerColumns,
} from "./normalize";

export type CustomerRow = Database["public"]["Tables"]["customers"]["Row"];

const saveCustomerInput = z.object({
  id: z.string().uuid().optional(),
  data: customerCreateSchema,
});

export const saveCustomerServerFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((raw) => saveCustomerInput.parse(raw))
  .handler(async ({ context, data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { id, data: input } = data;
    const uid = context.userId;

    const normalizedPhone = normalizeMobile(input.mobile);

    // If creating (no id), check duplicate phone only when phone is provided
    if (!id && normalizedPhone) {
      const digits = normalizedPhone.replace(/\D+/g, "");
      const isInternational = normalizedPhone.startsWith("+");
      const conditions = [`primary_phone.eq.${digits}`, `whatsapp.eq.${digits}`];
      if (isInternational) {
        conditions.push(
          `primary_phone.eq.+${digits}`,
          `whatsapp.eq.+${digits}`,
          `primary_phone.ilike.%${digits}%`,
          `whatsapp.ilike.%${digits}%`,
        );
      } else {
        const digits10 = digits.slice(-10);
        conditions.push(
          `primary_phone.eq.${digits10}`,
          `primary_phone.ilike.%${digits10}%`,
          `whatsapp.ilike.%${digits10}%`,
        );
      }

      const { data: existing } = await supabaseAdmin
        .from("customers")
        .select("id, name, customer_code")
        .or(conditions.join(","))
        .limit(1)
        .maybeSingle();

      if (existing && existing.id) {
        throw new Error(
          `A customer with this mobile already exists: ${existing.name || "Customer"} (${existing.customer_code || "Existing"})`,
        );
      }
    }

    if (!id) {
      // Ensure entity_sequences for CUS is at least the current customer count/highest sequential code
      // so new customer codes are strictly subsequent to existing records.
      try {
        const { count } = await supabaseAdmin
          .from("customers")
          .select("*", { count: "exact", head: true });
        if (count && count > 0) {
          const { data: seq } = await supabaseAdmin
            .from("entity_sequences")
            .select("last_value")
            .eq("prefix", "CUS")
            .maybeSingle();
          if (seq && seq.last_value < count) {
            await supabaseAdmin
              .from("entity_sequences")
              .update({ last_value: count })
              .eq("prefix", "CUS");
          }
        }
      } catch (seqErr) {
        console.warn("[customers.functions] CUS sequence alignment check skipped:", seqErr);
      }

      const extRef = prepareCustomerExternalRef(null, {
        company_name: input.company_name,
        contact_person: input.contact_person,
      });

      const payload: Record<string, unknown> = {
        customer_code: "",
        name: input.name,
        contact_person: input.contact_person ?? null,
        company_name: input.company_name ?? null,
        primary_phone: normalizedPhone || null,
        primary_email: input.email ?? null,
        whatsapp: input.whatsapp ? normalizeMobile(input.whatsapp) || input.whatsapp.trim() : null,
        city: input.city ?? null,
        state: input.state ?? null,
        pincode: input.pincode ?? null,
        billing_address: input.billing_address ?? null,
        gst_number: input.gst_number ?? null,
        notes: input.notes ?? null,
        customer_type: input.customer_type,
        referred_by: input.customer_type === "reference" ? (input.referred_by ?? null) : null,
        site_address: input.site_address ?? null,
        space_type: input.space_type ?? null,
        material_interests: input.material_interests ?? [],
        created_by: uid,
        external_ref: extRef,
      };

      let row: CustomerRow | null = null;
      const initialInsert = await supabaseAdmin
        .from("customers")
        .insert(payload as never)
        .select("*")
        .single();

      let insertData = initialInsert.data;
      let insertError = initialInsert.error;

      // Defensive resilience 1: If Postgres is missing company_name or contact_person in schema cache,
      // strip top-level un-migrated columns and preserve them inside external_ref JSONB.
      if (insertError && isMissingCustomerColumnError(insertError)) {
        console.warn(
          "[customers.functions] Missing column fallback triggered on insert for company_name/contact_person:",
          insertError.message,
        );
        const stripped = stripMissingCustomerColumns(payload);
        const retryResult = await supabaseAdmin
          .from("customers")
          .insert(stripped as never)
          .select("*")
          .single();
        insertData = retryResult.data;
        insertError = retryResult.error;
      }

      // Defensive resilience 2: If Postgres enum is missing 'natural_stone_cladding_tiles',
      // sanitize the payload by stripping the un-migrated enum value and recording it in notes.
      if (insertError && isMaterialInterestEnumError(insertError)) {
        console.warn(
          "[customers.functions] Enum fallback triggered on insert for material_interests:",
          insertError.message,
        );
        const { filteredInterests, sanitizedNotes } = sanitizeForPendingDbEnum(
          (payload.material_interests as MaterialInterest[]) ?? [],
          (payload.notes as string) ?? null,
        );
        const stripped = stripMissingCustomerColumns({
          ...payload,
          material_interests: filteredInterests,
          notes: sanitizedNotes,
        });
        const retryResult = await supabaseAdmin
          .from("customers")
          .insert(stripped as never)
          .select("*")
          .single();
        insertData = retryResult.data;
        insertError = retryResult.error;
      }

      if (insertError) throw new Error(insertError.message);
      row = normalizeCustomerRow(insertData as CustomerRow);

      if (input.contacts && input.contacts.length > 0 && row?.id) {
        const contactRows = input.contacts
          .filter((c) => c.name?.trim())
          .map((c) => ({
            customer_id: row.id,
            name: c.name.trim(),
            phone: c.phone ? normalizeMobile(c.phone) || c.phone.trim() : null,
            designation: c.designation?.trim() || "other",
            email: c.email?.trim() || null,
            is_primary: Boolean(c.is_primary),
          }));
        if (contactRows.length > 0) {
          const { error: cErr } = await supabaseAdmin
            .from("customer_contacts")
            .insert(contactRows as never);
          if (cErr) console.warn("[customers.functions] failed to insert contacts:", cErr);
        }
      }

      if (row) {
        try {
          const { broadcastCustomerCreated } = await import("@/lib/notifications/broadcast");
          broadcastCustomerCreated(row as CustomerRow);
        } catch (e) {
          console.warn("[customers.functions] broadcast skipped:", e);
        }
      }

      return row as CustomerRow;
    } else {
      // Update existing customer
      const { data: existingCustomer } = await supabaseAdmin
        .from("customers")
        .select("external_ref")
        .eq("id", id)
        .maybeSingle();

      const extRef = prepareCustomerExternalRef(existingCustomer?.external_ref, {
        company_name: input.company_name,
        contact_person: input.contact_person,
      });

      const updatePayload: Record<string, unknown> = {
        name: input.name,
        contact_person: input.contact_person ?? null,
        company_name: input.company_name ?? null,
        primary_phone: normalizedPhone || null,
        primary_email: input.email ?? null,
        whatsapp: input.whatsapp ? normalizeMobile(input.whatsapp) || input.whatsapp.trim() : null,
        city: input.city ?? null,
        state: input.state ?? null,
        pincode: input.pincode ?? null,
        billing_address: input.billing_address ?? null,
        gst_number: input.gst_number ?? null,
        notes: input.notes ?? null,
        customer_type: input.customer_type,
        referred_by: input.customer_type === "reference" ? (input.referred_by ?? null) : null,
        site_address: input.site_address ?? null,
        space_type: input.space_type ?? null,
        material_interests: input.material_interests ?? [],
        external_ref: extRef,
      };

      const initialUpdate = await supabaseAdmin
        .from("customers")
        .update(updatePayload as never)
        .eq("id", id)
        .select("*")
        .single();

      let updateData = initialUpdate.data;
      let updateError = initialUpdate.error;

      // Defensive resilience 1: Missing company_name/contact_person column in schema cache
      if (updateError && isMissingCustomerColumnError(updateError)) {
        console.warn(
          "[customers.functions] Missing column fallback triggered on update for company_name/contact_person:",
          updateError.message,
        );
        const stripped = stripMissingCustomerColumns(updatePayload);
        const retryResult = await supabaseAdmin
          .from("customers")
          .update(stripped as never)
          .eq("id", id)
          .select("*")
          .single();
        updateData = retryResult.data;
        updateError = retryResult.error;
      }

      // Defensive resilience 2: If Postgres enum is missing 'natural_stone_cladding_tiles'
      if (updateError && isMaterialInterestEnumError(updateError)) {
        console.warn(
          "[customers.functions] Enum fallback triggered on update for material_interests:",
          updateError.message,
        );
        const { filteredInterests, sanitizedNotes } = sanitizeForPendingDbEnum(
          (updatePayload.material_interests as MaterialInterest[]) ?? [],
          (updatePayload.notes as string) ?? null,
        );
        const stripped = stripMissingCustomerColumns({
          ...updatePayload,
          material_interests: filteredInterests,
          notes: sanitizedNotes,
        });
        const retryResult = await supabaseAdmin
          .from("customers")
          .update(stripped as never)
          .eq("id", id)
          .select("*")
          .single();
        updateData = retryResult.data;
        updateError = retryResult.error;
      }

      if (updateError) throw new Error(updateError.message);

      // Sync contacts if provided
      if (input.contacts !== undefined && id) {
        const validContacts = input.contacts.filter((c) => c.name?.trim());
        const existingIds = validContacts
          .map((c) => c.id)
          .filter((cId): cId is string => Boolean(cId));

        if (existingIds.length > 0) {
          await supabaseAdmin
            .from("customer_contacts")
            .delete()
            .eq("customer_id", id)
            .not("id", "in", `(${existingIds.join(",")})`);
        } else if (validContacts.length === 0) {
          await supabaseAdmin.from("customer_contacts").delete().eq("customer_id", id);
        }

        for (const c of validContacts) {
          const payload = {
            customer_id: id,
            name: c.name.trim(),
            phone: c.phone ? normalizeMobile(c.phone) || c.phone.trim() : null,
            designation: c.designation?.trim() || "other",
            email: c.email?.trim() || null,
            is_primary: Boolean(c.is_primary),
          };
          if (c.id) {
            await supabaseAdmin
              .from("customer_contacts")
              .update(payload as never)
              .eq("id", c.id);
          } else {
            await supabaseAdmin.from("customer_contacts").insert(payload as never);
          }
        }
      }

      return normalizeCustomerRow(updateData as CustomerRow);
    }
  });

const addContactInput = z.object({
  customerId: z.string().uuid(),
  name: z.string().trim().min(1, "Name is required"),
  phone: z.string().trim().nullable().optional(),
  designation: z.string().trim().default("other"),
  email: z.string().trim().nullable().optional(),
  is_primary: z.boolean().default(false).optional(),
});

export const addCustomerContactServerFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((raw) => addContactInput.parse(raw))
  .handler(async ({ data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { customerId, name, phone, designation, email, is_primary } = data;
    const { data: contact, error } = await supabaseAdmin
      .from("customer_contacts")
      .insert({
        customer_id: customerId,
        name,
        phone: phone ? normalizeMobile(phone) || phone : null,
        designation: designation || "other",
        email: email || null,
        is_primary: Boolean(is_primary),
      } as never)
      .select("*")
      .single();
    if (error) throw new Error(error.message);
    return contact;
  });

const deleteContactInput = z.object({
  contactId: z.string().uuid(),
});

export const deleteCustomerContactServerFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((raw) => deleteContactInput.parse(raw))
  .handler(async ({ data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error } = await supabaseAdmin
      .from("customer_contacts")
      .delete()
      .eq("id", data.contactId);
    if (error) throw new Error(error.message);
    return { success: true };
  });

const deleteCustomerInput = z.object({
  id: z.string().uuid(),
});

export const deleteCustomerServerFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((raw) => deleteCustomerInput.parse(raw))
  .handler(async ({ data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    // Guard: Prevent deletion if financial or operational records exist
    const [invoices, quotes, orders, projects] = await Promise.all([
      supabaseAdmin.from("invoices").select("id").eq("customer_id", data.id).limit(1),
      supabaseAdmin.from("quotes").select("id").eq("customer_id", data.id).limit(1),
      supabaseAdmin.from("sales_orders").select("id").eq("customer_id", data.id).limit(1),
      supabaseAdmin.from("projects").select("id").eq("customer_id", data.id).limit(1),
    ]);

    if (
      (invoices.data && invoices.data.length > 0) ||
      (quotes.data && quotes.data.length > 0) ||
      (orders.data && orders.data.length > 0) ||
      (projects.data && projects.data.length > 0)
    ) {
      throw new Error(
        "Cannot delete customer with existing quotes, orders, invoices, or projects. Deactivate or archive the customer instead.",
      );
    }

    // Clean up enquiries / contacts attached to this customer so foreign key RESTRICT doesn't block deletion
    await supabaseAdmin.from("enquiries").delete().eq("customer_id", data.id);
    await supabaseAdmin.from("customer_contacts").delete().eq("customer_id", data.id);

    const { error } = await supabaseAdmin.from("customers").delete().eq("id", data.id);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const purgeMisplacedCustomerEntriesServerFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async () => {
    // Safe no-op: customer data is unified and preserved for all organization users
    return { deleted: 0 };
  });

const updateCustomerCrmStatusInput = z.object({
  customerId: z.string().uuid(),
  is_active: z.boolean().nullish(),
  response_status: z
    .enum([
      "active_responsive",
      "payment_pending",
      "order_placed",
      "installation_team_working",
      "artwork_team_working",
      "order_completed",
      "order_cancelled_delay",
      "order_cancelled_change_of_plans",
      "regular_future_requirement",
      "followup_pending",
      "awaiting_reply",
      "inactive_no_response",
      "do_not_contact",
      "dormant",
    ])
    .nullish(),
  call_note: z.string().nullish(),
  call_outcome: z.string().nullish(),
  next_call_at: z.string().nullish(),
  next_call_channel: z.enum(["call", "whatsapp", "email", "meeting", "site_visit"]).nullish(),
  next_call_agenda: z.string().nullish(),
  complete_pending_followup_id: z.string().uuid().or(z.literal("")).nullish(),
  payment_promised_date: z.string().nullish(),
  payment_promised_amount: z.number().nonnegative().nullish(),
  payment_reminder_flag_days: z.number().int().nonnegative().nullish(),
  payment_reminder_notes: z.string().nullish(),
  payment_reminder_completed: z.boolean().nullish(),
  status_whatsapp_sent: z.boolean().nullish(),
  status_whatsapp_sent_at: z.string().nullish(),
  status_whatsapp_status_key: z.string().nullish(),
});

export const updateCustomerCrmStatusServerFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((raw) => updateCustomerCrmStatusInput.parse(raw))
  .handler(async ({ context, data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const uid = context.userId;

    const { data: existing, error: fetchErr } = await supabaseAdmin
      .from("customers")
      .select("id, name, workflow_state, notes, is_active")
      .eq("id", data.customerId)
      .single();

    if (fetchErr || !existing) {
      throw new Error(fetchErr?.message || "Customer not found");
    }

    const currentWf = (existing.workflow_state as Record<string, unknown>) || {};
    const updatedWf: Record<string, unknown> = {
      ...currentWf,
    };

    if (data.response_status) {
      updatedWf.response_status = data.response_status;
    }

    const nowIso = new Date().toISOString();

    // Track WhatsApp notification for CRM status update
    if (data.status_whatsapp_sent !== undefined) {
      if (data.status_whatsapp_sent) {
        updatedWf.status_whatsapp_sent = true;
        updatedWf.status_whatsapp_sent_at = data.status_whatsapp_sent_at || nowIso;
        updatedWf.status_whatsapp_status_key =
          data.status_whatsapp_status_key ||
          (updatedWf.response_status as string) ||
          data.response_status ||
          null;
      } else {
        updatedWf.status_whatsapp_sent = false;
        delete updatedWf.status_whatsapp_sent_at;
        delete updatedWf.status_whatsapp_status_key;
      }
    } else if (data.response_status && data.response_status !== currentWf.response_status) {
      // Whenever a new status is set and WhatsApp notification has not yet been marked sent,
      // reset notification flag so the customer is marked as "not updated with current status"
      updatedWf.status_whatsapp_sent = false;
      delete updatedWf.status_whatsapp_sent_at;
      delete updatedWf.status_whatsapp_status_key;
      updatedWf.status_updated_at = nowIso;
    }

    if (data.call_note || data.call_outcome) {
      updatedWf.last_call_at = nowIso;
      if (data.call_note) updatedWf.last_call_notes = data.call_note;
      if (data.call_outcome) updatedWf.last_call_outcome = data.call_outcome;
      updatedWf.call_count = Number(currentWf.call_count ?? 0) + 1;
    }

    // Handle Payment Promise & Follow-up Reminders
    if (data.payment_promised_date !== undefined) {
      if (data.payment_promised_date) {
        updatedWf.payment_promised_date = data.payment_promised_date;
        updatedWf.payment_promised_amount =
          data.payment_promised_amount !== undefined ? data.payment_promised_amount : null;
        updatedWf.payment_reminder_flag_days =
          typeof data.payment_reminder_flag_days === "number" ? data.payment_reminder_flag_days : 2;
        updatedWf.payment_reminder_notes = data.payment_reminder_notes ?? null;
        delete updatedWf.payment_reminder_completed_at;
      } else {
        delete updatedWf.payment_promised_date;
        delete updatedWf.payment_promised_amount;
        delete updatedWf.payment_reminder_notes;
      }
    }

    if (data.payment_reminder_completed) {
      updatedWf.payment_reminder_completed_at = nowIso;
    }

    // Auto-calculate follow-up schedule if payment promised and no explicit next_call_at was provided
    let effectiveNextCallAt = data.next_call_at;
    let effectiveNextCallAgenda = data.next_call_agenda;

    if (data.payment_promised_date && !effectiveNextCallAt) {
      const pDate = new Date(data.payment_promised_date);
      if (!isNaN(pDate.getTime())) {
        const flagDays =
          typeof data.payment_reminder_flag_days === "number" ? data.payment_reminder_flag_days : 2;
        pDate.setDate(pDate.getDate() - flagDays);
        pDate.setHours(10, 0, 0, 0); // 10:00 AM on flag start date
        const autoIso = pDate.toISOString();
        effectiveNextCallAt = pDate.getTime() < Date.now() ? nowIso : autoIso;
        effectiveNextCallAgenda = `Payment Follow-up: Customer promised payment on ${new Date(
          data.payment_promised_date,
        ).toLocaleDateString("en-IN")}`;
      }
    }

    if (effectiveNextCallAt) {
      updatedWf.next_call_at = effectiveNextCallAt;
      if (effectiveNextCallAgenda) updatedWf.next_call_agenda = effectiveNextCallAgenda;
    }

    // Determine is_active status
    let targetIsActive = existing.is_active;
    if (data.is_active !== undefined && data.is_active !== null) {
      targetIsActive = data.is_active;
    } else if (
      data.response_status === "inactive_no_response" ||
      data.response_status === "do_not_contact" ||
      data.response_status === "dormant" ||
      data.response_status === "order_cancelled_delay" ||
      data.response_status === "order_cancelled_change_of_plans"
    ) {
      targetIsActive = false;
      if (data.response_status === "dormant") {
        updatedWf.dormant_at = nowIso;
        if (data.call_note) updatedWf.dormant_reason = data.call_note;
      }
    } else if (
      data.response_status === "active_responsive" ||
      data.response_status === "payment_pending" ||
      data.response_status === "order_placed" ||
      data.response_status === "installation_team_working" ||
      data.response_status === "artwork_team_working" ||
      data.response_status === "order_completed" ||
      data.response_status === "regular_future_requirement" ||
      data.response_status === "followup_pending" ||
      data.response_status === "awaiting_reply"
    ) {
      targetIsActive = true;
    }

    // Append to notes for audit trail if a call note was recorded
    let updatedNotes = existing.notes;
    if (data.call_note && data.call_note.trim()) {
      const timestamp = new Date().toLocaleString("en-IN", {
        day: "2-digit",
        month: "short",
        hour: "2-digit",
        minute: "2-digit",
      });
      const outcomeTag = data.call_outcome ? `[${data.call_outcome}] ` : "";
      const logLine = `\n[Call · ${timestamp}] ${outcomeTag}${data.call_note.trim()}`;
      updatedNotes = existing.notes ? `${existing.notes.trim()}${logLine}` : logLine.trim();
    }

    const { data: updatedCustomer, error: updateErr } = await supabaseAdmin
      .from("customers")
      .update({
        workflow_state: updatedWf as unknown as import("@/integrations/supabase/types").Json,
        is_active: targetIsActive,
        notes: updatedNotes,
      })
      .eq("id", data.customerId)
      .select("*")
      .single();

    if (updateErr) throw new Error(updateErr.message);

    // If customer gave their order or order completed, automatically resolve any open pending followups
    if (
      data.response_status === "order_placed" ||
      data.response_status === "installation_team_working" ||
      data.response_status === "artwork_team_working" ||
      data.response_status === "order_completed"
    ) {
      await supabaseAdmin
        .from("followups")
        .update({
          status: "done",
          completed_at: nowIso,
          outcome_notes:
            data.call_note ||
            data.call_outcome ||
            (data.response_status === "order_completed"
              ? "Order completed — sales follow-up closed"
              : data.response_status === "installation_team_working"
                ? "Installation team working — sales follow-up completed"
                : data.response_status === "artwork_team_working"
                  ? "Artwork team working — sales follow-up completed"
                  : "Order placed — sales follow-up completed"),
        })
        .eq("entity_type", "customer")
        .eq("entity_id", data.customerId)
        .eq("status", "pending");

      if (data.response_status === "order_completed") {
        try {
          const { data: openQuotes } = await supabaseAdmin
            .from("quotes")
            .select("id, workflow_state")
            .eq("customer_id", data.customerId)
            .eq("status", "accepted");

          if (openQuotes && openQuotes.length > 0) {
            for (const q of openQuotes) {
              const qWf = (q.workflow_state as Record<string, unknown> | null) ?? {};
              if (
                !qWf.assigned_vendor_id ||
                qWf.assigned_vendor_id === "in_house_stock" ||
                qWf.assigned_vendor_id === "stock_lifted" ||
                qWf.assigned_vendor_id === "Unassigned Yet"
              ) {
                await supabaseAdmin
                  .from("quotes")
                  .update({
                    workflow_state: {
                      ...qWf,
                      fulfilment_type: "stock_lifted",
                      assigned_vendor_id: "stock_lifted",
                      assigned_vendor_name: "Material Lifted from Stock",
                      stock_location:
                        (qWf.stock_location as string) || "Lifted from Stock · Order Completed",
                      vendor_assigned_at: nowIso,
                    } as never,
                  })
                  .eq("id", q.id);
              }
            }
          }
        } catch (e) {
          console.warn("[customers] auto-fulfil quotes from stock skipped", e);
        }
      }
    }

    // If an existing pending follow-up was fulfilled by this call, mark it complete
    if (data.complete_pending_followup_id) {
      await supabaseAdmin
        .from("followups")
        .update({
          status: "done",
          completed_at: nowIso,
          outcome_notes:
            data.call_note || data.call_outcome || "Follow-up completed via call tracker",
        })
        .eq("id", data.complete_pending_followup_id);
    }

    // If a next call is scheduled, insert into followups table
    if (effectiveNextCallAt) {
      // Find latest enquiry / project for this customer (e.g. from website leads)
      const { data: latestEnq } = await supabaseAdmin
        .from("enquiries")
        .select("id, project_id")
        .eq("customer_id", data.customerId)
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle();

      const scheduledIso = new Date(effectiveNextCallAt).toISOString();

      const { error: insErr } = await supabaseAdmin.from("followups").insert({
        entity_type: "customer",
        entity_id: data.customerId,
        enquiry_id: latestEnq?.id ?? null,
        project_id: latestEnq?.project_id ?? null,
        scheduled_at: scheduledIso,
        channel: data.next_call_channel || "call",
        notes: effectiveNextCallAgenda || data.call_note || "Scheduled customer follow-up call",
        status: "pending",
        created_by: uid,
      });

      if (insErr) {
        console.error("[customers.functions] Error inserting followup:", insErr);
        throw new Error(insErr.message || "Failed to schedule follow-up call");
      }
    }

    return { customer: normalizeCustomerRow(updatedCustomer as CustomerRow), ok: true };
  });

const logCustomerContactInput = z.object({
  customerId: z.string().uuid(),
  channel: z.enum(["whatsapp", "call"]),
  notes: z.string().nullish(),
});

export const logCustomerContactServerFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((raw) => logCustomerContactInput.parse(raw))
  .handler(async ({ context, data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const uid = context.userId;

    const { data: customer, error: fetchErr } = await supabaseAdmin
      .from("customers")
      .select("id, name, customer_code, workflow_state, notes")
      .eq("id", data.customerId)
      .single();

    if (fetchErr || !customer) {
      throw new Error(fetchErr?.message || "Customer not found");
    }

    const currentWf = (customer.workflow_state as Record<string, unknown>) || {};
    const nowIso = new Date().toISOString();
    const isWa = data.channel === "whatsapp";

    const prevCallCount = Number(currentWf.call_count ?? 0);
    const prevWaCount = Number(currentWf.whatsapp_count ?? 0);
    const callCount = isWa ? prevCallCount : prevCallCount + 1;
    const whatsappCount = isWa ? prevWaCount + 1 : prevWaCount;
    const followupCount = callCount + whatsappCount;

    const updatedWf: Record<string, unknown> = {
      ...currentWf,
      last_contacted_at: nowIso,
      last_contacted_channel: data.channel,
      call_count: callCount,
      whatsapp_count: whatsappCount,
      followup_count: followupCount,
    };

    if (isWa) {
      updatedWf.last_whatsapp_at = nowIso;
      updatedWf.status_whatsapp_sent = true;
      updatedWf.status_whatsapp_sent_at = nowIso;
      updatedWf.status_whatsapp_status_key =
        (currentWf.response_status as string) || "active_responsive";
    } else {
      updatedWf.last_call_at = nowIso;
    }

    const timestamp = new Date().toLocaleString("en-IN", {
      day: "2-digit",
      month: "short",
      hour: "2-digit",
      minute: "2-digit",
    });
    const channelTag = isWa ? "WhatsApp" : "Call";
    const logLine = `\n[${channelTag} · ${timestamp}] ${data.notes || (isWa ? "Follow-up message sent on WhatsApp" : "Follow-up call initiated")}`;
    const updatedNotes = customer.notes ? `${customer.notes.trim()}${logLine}` : logLine.trim();

    const { data: updatedCustomer, error: updateErr } = await supabaseAdmin
      .from("customers")
      .update({
        workflow_state: updatedWf as never,
        notes: updatedNotes,
      })
      .eq("id", data.customerId)
      .select("*")
      .single();

    if (updateErr) throw new Error(updateErr.message);

    try {
      await supabaseAdmin.from("followups").insert({
        entity_type: "customer",
        entity_id: data.customerId,
        channel: data.channel,
        status: "done",
        scheduled_at: nowIso,
        completed_at: nowIso,
        notes: data.notes || (isWa ? "Follow-up via WhatsApp" : "Follow-up phone call"),
        outcome_notes: isWa ? "Message sent to customer via WhatsApp" : "Customer called",
        created_by: uid,
      });
    } catch (fErr) {
      console.warn("[customers] Could not insert followups row:", fErr);
    }

    return {
      success: true,
      customerId: data.customerId,
      followup_count: followupCount,
      last_contacted_at: nowIso,
      last_contacted_channel: data.channel,
      customer: normalizeCustomerRow(updatedCustomer as CustomerRow),
    };
  });

const updateCustomerSalespersonInput = z.object({
  customerId: z.string().uuid(),
  salesperson: z.enum(["rishi", "raman", "vijay", "aarav", "kavita", "rohan"]).nullable(),
});

export const updateCustomerSalespersonServerFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((raw) => updateCustomerSalespersonInput.parse(raw))
  .handler(async ({ data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    const { data: existing, error: fetchErr } = await supabaseAdmin
      .from("customers")
      .select("id, name, workflow_state, external_ref")
      .eq("id", data.customerId)
      .single();

    if (fetchErr || !existing) {
      throw new Error(fetchErr?.message || "Customer not found");
    }

    const currentWf = (existing.workflow_state as Record<string, unknown>) || {};
    const salespersonLabel =
      data.salesperson === "rishi"
        ? "Rishi Rai"
        : data.salesperson === "raman"
          ? "Raman Pupneja"
          : data.salesperson === "vijay"
            ? "Vijay Dave"
            : data.salesperson === "aarav"
              ? "Aarav Sharma"
              : data.salesperson === "kavita"
                ? "Kavita Singhania"
                : data.salesperson === "rohan"
                  ? "Rohan Mehta"
                  : null;

    const updatedWf: Record<string, unknown> = {
      ...currentWf,
      assigned_to: data.salesperson,
      assigned_salesperson: salespersonLabel,
      assigned_at: new Date().toISOString(),
    };

    const { data: updatedCustomer, error: updateErr } = await supabaseAdmin
      .from("customers")
      .update({
        workflow_state: updatedWf as unknown as import("@/integrations/supabase/types").Json,
      })
      .eq("id", data.customerId)
      .select("*")
      .single();

    if (updateErr) throw new Error(updateErr.message);

    return { customer: normalizeCustomerRow(updatedCustomer as CustomerRow), ok: true };
  });
