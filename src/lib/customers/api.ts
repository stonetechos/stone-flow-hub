/** Customers data access. Trust boundary — validates inputs, generates codes, dedupes on phone. */
import { getDb } from "@/integrations/supabase/server-context";
import { AppError, mapDbError } from "@/lib/errors";
import { extractPhoneDigits, normalizeMobile, sanitizeSearch } from "@/lib/zod";
import type { DbTable } from "@/lib/types";
import { customerCreateSchema, type CustomerCreateInput } from "./schema";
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
import type { CustomerResponseStatus, CustomerSalespersonKey } from "./crm-status";

export type CustomerRow = DbTable<"customers">;

export async function listCustomers(query = ""): Promise<CustomerRow[]> {
  let q = getDb()
    .from("customers")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(200);

  const s = sanitizeSearch(query);
  if (s) {
    const digits = extractPhoneDigits(query);
    let contactCustomerIds: string[] = [];

    // Also check if any contact person matches this phone or name
    try {
      const contactClauses: string[] = [
        `name.ilike.%${s}%`,
        `phone.ilike.%${s}%`,
        `whatsapp.ilike.%${s}%`,
      ];
      if (digits.length >= 4) {
        contactClauses.push(`phone.ilike.%${digits}%`, `whatsapp.ilike.%${digits}%`);
        if (digits.length >= 10) {
          const last10 = digits.slice(-10);
          contactClauses.push(`phone.ilike.%${last10}%`, `whatsapp.ilike.%${last10}%`);
        }
      }
      const { data: contacts } = await getDb()
        .from("customer_contacts")
        .select("customer_id")
        .or(contactClauses.join(","))
        .limit(50);
      if (contacts && contacts.length > 0) {
        contactCustomerIds = contacts.map((c) => c.customer_id).filter(Boolean);
      }
    } catch {
      // Safe fallback if customer_contacts is temporarily unreachable
    }

    // Search across every field a staff user reasonably types when looking up a customer.
    // Query external_ref JSONB (for resilience if dedicated columns are not yet in Postgres)
    // alongside top-level fields safely without throwing 42703 schema errors.
    const clauses = [
      `name.ilike.%${s}%`,
      `external_ref->>company_name.ilike.%${s}%`,
      `external_ref->>contact_person.ilike.%${s}%`,
      `customer_code.ilike.%${s}%`,
      `primary_phone.ilike.%${s}%`,
      `whatsapp.ilike.%${s}%`,
      `primary_email.ilike.%${s}%`,
      `gst_number.ilike.%${s}%`,
      `city.ilike.%${s}%`,
    ];

    if (digits.length >= 4) {
      clauses.push(
        `primary_phone.ilike.%${digits}%`,
        `whatsapp.ilike.%${digits}%`,
        `external_ref->>primary_phone.ilike.%${digits}%`,
        `external_ref->>mobile.ilike.%${digits}%`,
        `external_ref->>phone.ilike.%${digits}%`,
      );
      if (digits.length >= 10) {
        const last10 = digits.slice(-10);
        clauses.push(
          `primary_phone.ilike.%${last10}%`,
          `whatsapp.ilike.%${last10}%`,
          `external_ref->>primary_phone.ilike.%${last10}%`,
          `external_ref->>mobile.ilike.%${last10}%`,
        );
      }
    }

    if (contactCustomerIds.length > 0) {
      clauses.push(`id.in.(${contactCustomerIds.join(",")})`);
    }

    q = q.or(clauses.join(","));
  }
  const { data, error } = await q;
  if (error) throw new AppError(mapDbError(error));
  return (data ?? []).map((row) => normalizeCustomerRow(row));
}

export async function purgeMisplacedCustomerEntries(): Promise<void> {
  // Safe no-op: preserved for backwards-compatibility without deleting valid customer entries
}

export async function getCustomer(id: string): Promise<CustomerRow | null> {
  const { data, error } = await getDb().from("customers").select("*").eq("id", id).maybeSingle();
  if (error) throw new AppError(mapDbError(error));
  return normalizeCustomerRow(data);
}

export async function findCustomerByPhone(mobile: string): Promise<CustomerRow | null> {
  const normalized = normalizeMobile(mobile);
  if (!normalized) return null;
  const digits = normalized.replace(/\D+/g, "");
  const isInternational = normalized.startsWith("+");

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

  const { data, error } = await getDb()
    .from("customers")
    .select("*")
    .or(conditions.join(","))
    .limit(1)
    .maybeSingle();
  if (error) throw new AppError(mapDbError(error));
  if (!data) return null;
  return normalizeCustomerRow(data);
}

export async function createCustomer(input: CustomerCreateInput): Promise<CustomerRow> {
  const parsed = customerCreateSchema.parse(input);

  if (parsed.mobile) {
    const existing = await findCustomerByPhone(parsed.mobile);
    if (existing && existing.id) {
      throw new AppError(
        `A customer with this mobile already exists: ${existing.name || "Customer"} (${existing.customer_code || "Existing"})`,
        "DUPLICATE_CUSTOMER",
        409,
      );
    }
  }

  // 1. Primary path: Elevated server function (bypasses restrictive RLS for authorized staff)
  try {
    const { saveCustomerServerFn } = await import("./customers.functions");
    const res = await saveCustomerServerFn({ data: { data: parsed } });
    if (res) return normalizeCustomerRow(res as CustomerRow);
  } catch (serverErr: unknown) {
    const err = serverErr as { message?: string };
    if (err?.message?.includes("already exists")) {
      throw new AppError(err.message, "DUPLICATE_CUSTOMER", 409);
    }
    console.warn(
      "[customers.api] Server function failed, falling back to client-side insert:",
      serverErr,
    );
  }

  // 2. Client fallback (with authenticated created_by attribution)
  let uid: string | null = null;
  try {
    const { data: userData } = await getDb().auth.getUser();
    uid = userData.user?.id ?? null;
  } catch {
    // ignore
  }

  const extRef = prepareCustomerExternalRef(null, {
    company_name: parsed.company_name,
    contact_person: parsed.contact_person,
  });

  const insertPayload: Record<string, unknown> = {
    customer_code: "",
    name: parsed.name,
    contact_person: parsed.contact_person ?? null,
    company_name: parsed.company_name ?? null,
    primary_phone: normalizeMobile(parsed.mobile) || null,
    primary_email: parsed.email ?? null,
    whatsapp: parsed.whatsapp ? normalizeMobile(parsed.whatsapp) || parsed.whatsapp.trim() : null,
    city: parsed.city ?? null,
    state: parsed.state ?? null,
    pincode: parsed.pincode ?? null,
    billing_address: parsed.billing_address ?? null,
    gst_number: parsed.gst_number ?? null,
    notes: parsed.notes ?? null,
    customer_type: parsed.customer_type,
    referred_by: parsed.customer_type === "reference" ? (parsed.referred_by ?? null) : null,
    site_address: parsed.site_address ?? null,
    space_type: parsed.space_type ?? null,
    material_interests: parsed.material_interests ?? [],
    created_by: uid,
    external_ref: extRef,
  };

  let { data, error } = await getDb()
    .from("customers")
    .insert(insertPayload as never)
    .select("*")
    .single();

  // Defensive resilience 1: Missing column in schema cache
  if (error && isMissingCustomerColumnError(error)) {
    console.warn(
      "[customers.api] Missing column fallback triggered on client insert for company_name/contact_person:",
      error.message,
    );
    const stripped = stripMissingCustomerColumns(insertPayload);
    const retry = await getDb()
      .from("customers")
      .insert(stripped as never)
      .select("*")
      .single();
    data = retry.data;
    error = retry.error;
  }

  // Defensive resilience 2: Missing enum value
  if (error && isMaterialInterestEnumError(error)) {
    const { filteredInterests, sanitizedNotes } = sanitizeForPendingDbEnum(
      (insertPayload.material_interests as MaterialInterest[]) ?? [],
      (insertPayload.notes as string) ?? null,
    );
    const stripped = stripMissingCustomerColumns({
      ...insertPayload,
      material_interests: filteredInterests,
      notes: sanitizedNotes,
    });
    const retry = await getDb()
      .from("customers")
      .insert(stripped as never)
      .select("*")
      .single();
    data = retry.data;
    error = retry.error;
  }

  if (error) throw new AppError(mapDbError(error));

  const normalized = normalizeCustomerRow(data);
  if (normalized) {
    try {
      const { broadcastCustomerCreated } = await import("@/lib/notifications/broadcast");
      broadcastCustomerCreated(normalized);
    } catch (e) {
      console.warn("[customers] notification dispatch skipped", e);
    }
  }

  if (!normalized) throw new AppError("Failed to save customer");
  return normalized;
}

export async function updateCustomer(id: string, input: CustomerCreateInput): Promise<CustomerRow> {
  const parsed = customerCreateSchema.parse(input);

  // 1. Primary path: Server function
  try {
    const { saveCustomerServerFn } = await import("./customers.functions");
    const res = await saveCustomerServerFn({ data: { id, data: parsed } });
    if (res) return normalizeCustomerRow(res as CustomerRow);
  } catch (serverErr) {
    console.warn(
      "[customers.api] Server function failed, falling back to client-side update:",
      serverErr,
    );
  }

  // 2. Client fallback
  const { data: existingCustomer } = await getDb()
    .from("customers")
    .select("external_ref")
    .eq("id", id)
    .maybeSingle();

  const extRef = prepareCustomerExternalRef(existingCustomer?.external_ref, {
    company_name: parsed.company_name,
    contact_person: parsed.contact_person,
  });

  const updatePayload: Record<string, unknown> = {
    name: parsed.name,
    contact_person: parsed.contact_person ?? null,
    company_name: parsed.company_name ?? null,
    primary_phone: normalizeMobile(parsed.mobile) || null,
    primary_email: parsed.email ?? null,
    whatsapp: parsed.whatsapp ? normalizeMobile(parsed.whatsapp) || parsed.whatsapp.trim() : null,
    city: parsed.city ?? null,
    state: parsed.state ?? null,
    pincode: parsed.pincode ?? null,
    billing_address: parsed.billing_address ?? null,
    gst_number: parsed.gst_number ?? null,
    notes: parsed.notes ?? null,
    customer_type: parsed.customer_type,
    referred_by: parsed.customer_type === "reference" ? (parsed.referred_by ?? null) : null,
    site_address: parsed.site_address ?? null,
    space_type: parsed.space_type ?? null,
    material_interests: parsed.material_interests ?? [],
    external_ref: extRef,
  };

  let { data, error } = await getDb()
    .from("customers")
    .update(updatePayload as never)
    .eq("id", id)
    .select("*")
    .single();

  // Defensive resilience 1: Missing column in schema cache
  if (error && isMissingCustomerColumnError(error)) {
    console.warn(
      "[customers.api] Missing column fallback triggered on client update for company_name/contact_person:",
      error.message,
    );
    const stripped = stripMissingCustomerColumns(updatePayload);
    const retry = await getDb()
      .from("customers")
      .update(stripped as never)
      .eq("id", id)
      .select("*")
      .single();
    data = retry.data;
    error = retry.error;
  }

  // Defensive resilience 2: Missing enum value
  if (error && isMaterialInterestEnumError(error)) {
    const { filteredInterests, sanitizedNotes } = sanitizeForPendingDbEnum(
      (updatePayload.material_interests as MaterialInterest[]) ?? [],
      (updatePayload.notes as string) ?? null,
    );
    const stripped = stripMissingCustomerColumns({
      ...updatePayload,
      material_interests: filteredInterests,
      notes: sanitizedNotes,
    });
    const retry = await getDb()
      .from("customers")
      .update(stripped as never)
      .eq("id", id)
      .select("*")
      .single();
    data = retry.data;
    error = retry.error;
  }

  if (error) throw new AppError(mapDbError(error));
  if (!data) throw new AppError("Failed to update customer");
  return normalizeCustomerRow(data);
}

export async function deleteCustomer(id: string): Promise<void> {
  // 1. Primary path: Server function
  try {
    const { deleteCustomerServerFn } = await import("./customers.functions");
    await deleteCustomerServerFn({ data: { id } });
    return;
  } catch (serverErr) {
    console.warn(
      "[customers.api] Server function failed, falling back to client-side delete:",
      serverErr,
    );
  }

  // 2. Client fallback
  const { error } = await getDb().from("customers").delete().eq("id", id);
  if (error) throw new AppError(mapDbError(error));
}

export interface UpdateCustomerCrmStatusOptions {
  customerId: string;
  is_active?: boolean;
  response_status?: CustomerResponseStatus;
  call_note?: string;
  call_outcome?: string;
  next_call_at?: string;
  next_call_channel?: "call" | "whatsapp" | "email" | "meeting" | "site_visit";
  next_call_agenda?: string;
  complete_pending_followup_id?: string;
  payment_promised_date?: string | null;
  payment_promised_amount?: number | null;
  payment_reminder_flag_days?: number | null;
  payment_reminder_notes?: string | null;
  payment_reminder_completed?: boolean;
  status_whatsapp_sent?: boolean | null;
  status_whatsapp_sent_at?: string | null;
  status_whatsapp_status_key?: string | null;
}

export async function updateCustomerCrmStatus(
  input: UpdateCustomerCrmStatusOptions,
): Promise<CustomerRow> {
  // 1. Primary path: Server function (elevated permissions)
  try {
    const { updateCustomerCrmStatusServerFn } = await import("./customers.functions");
    const res = await updateCustomerCrmStatusServerFn({ data: input });
    if (res?.customer) return normalizeCustomerRow(res.customer as CustomerRow);
  } catch (serverErr) {
    console.warn(
      "[customers.api] Server function updateCustomerCrmStatus failed, falling back to client-side:",
      serverErr,
    );
  }

  // 2. Client fallback
  const db = getDb();
  const { data: existing, error: fetchErr } = await db
    .from("customers")
    .select("id, name, workflow_state, notes, is_active")
    .eq("id", input.customerId)
    .single();

  if (fetchErr || !existing)
    throw new AppError(fetchErr ? mapDbError(fetchErr) : "Customer not found");

  const currentWf = (existing.workflow_state as Record<string, unknown>) || {};
  const updatedWf: Record<string, unknown> = { ...currentWf };

  if (input.response_status) {
    updatedWf.response_status = input.response_status;
  }

  const nowIso = new Date().toISOString();

  // Track WhatsApp notification for CRM status update
  if (input.status_whatsapp_sent !== undefined) {
    if (input.status_whatsapp_sent) {
      updatedWf.status_whatsapp_sent = true;
      updatedWf.status_whatsapp_sent_at = input.status_whatsapp_sent_at || nowIso;
      updatedWf.status_whatsapp_status_key =
        input.status_whatsapp_status_key ||
        (updatedWf.response_status as string) ||
        input.response_status ||
        null;
    } else {
      updatedWf.status_whatsapp_sent = false;
      delete updatedWf.status_whatsapp_sent_at;
      delete updatedWf.status_whatsapp_status_key;
    }
  } else if (input.response_status && input.response_status !== currentWf.response_status) {
    // Reset notification flag when new status is set
    updatedWf.status_whatsapp_sent = false;
    delete updatedWf.status_whatsapp_sent_at;
    delete updatedWf.status_whatsapp_status_key;
    updatedWf.status_updated_at = nowIso;
  }

  if (input.call_note || input.call_outcome) {
    updatedWf.last_call_at = nowIso;
    if (input.call_note) updatedWf.last_call_notes = input.call_note;
    if (input.call_outcome) updatedWf.last_call_outcome = input.call_outcome;
    updatedWf.call_count = Number(currentWf.call_count ?? 0) + 1;
  }

  // Handle Payment Promise & Follow-up Reminders
  if (input.payment_promised_date !== undefined) {
    if (input.payment_promised_date) {
      updatedWf.payment_promised_date = input.payment_promised_date;
      updatedWf.payment_promised_amount =
        input.payment_promised_amount !== undefined ? input.payment_promised_amount : null;
      updatedWf.payment_reminder_flag_days =
        typeof input.payment_reminder_flag_days === "number" ? input.payment_reminder_flag_days : 2;
      updatedWf.payment_reminder_notes = input.payment_reminder_notes ?? null;
      delete updatedWf.payment_reminder_completed_at;
    } else {
      delete updatedWf.payment_promised_date;
      delete updatedWf.payment_promised_amount;
      delete updatedWf.payment_reminder_notes;
    }
  }

  if (input.payment_reminder_completed) {
    updatedWf.payment_reminder_completed_at = nowIso;
  }

  // Auto-calculate follow-up schedule if payment promised and no explicit next_call_at was provided
  let effectiveNextCallAt = input.next_call_at;
  let effectiveNextCallAgenda = input.next_call_agenda;

  if (input.payment_promised_date && !effectiveNextCallAt) {
    const pDate = new Date(input.payment_promised_date);
    if (!isNaN(pDate.getTime())) {
      const flagDays =
        typeof input.payment_reminder_flag_days === "number" ? input.payment_reminder_flag_days : 2;
      pDate.setDate(pDate.getDate() - flagDays);
      pDate.setHours(10, 0, 0, 0); // 10:00 AM on flag start date
      const autoIso = pDate.toISOString();
      effectiveNextCallAt = pDate.getTime() < Date.now() ? nowIso : autoIso;
      effectiveNextCallAgenda = `Payment Follow-up: Customer promised payment on ${new Date(
        input.payment_promised_date,
      ).toLocaleDateString("en-IN")}`;
    }
  }

  if (effectiveNextCallAt) {
    updatedWf.next_call_at = effectiveNextCallAt;
    if (effectiveNextCallAgenda) updatedWf.next_call_agenda = effectiveNextCallAgenda;
  }

  let targetIsActive = existing.is_active;
  if (input.is_active !== undefined) {
    targetIsActive = input.is_active;
  } else if (
    input.response_status === "inactive_no_response" ||
    input.response_status === "do_not_contact" ||
    input.response_status === "dormant" ||
    input.response_status === "order_cancelled_delay" ||
    input.response_status === "order_cancelled_change_of_plans"
  ) {
    targetIsActive = false;
    if (input.response_status === "dormant") {
      updatedWf.dormant_at = nowIso;
      if (input.call_note) updatedWf.dormant_reason = input.call_note;
    }
  } else if (
    input.response_status === "active_responsive" ||
    input.response_status === "payment_pending" ||
    input.response_status === "order_placed" ||
    input.response_status === "installation_team_working" ||
    input.response_status === "artwork_team_working" ||
    input.response_status === "order_completed" ||
    input.response_status === "regular_future_requirement" ||
    input.response_status === "followup_pending" ||
    input.response_status === "awaiting_reply"
  ) {
    targetIsActive = true;
  }

  let updatedNotes = existing.notes;
  if (input.call_note && input.call_note.trim()) {
    const timestamp = new Date().toLocaleString("en-IN", {
      day: "2-digit",
      month: "short",
      hour: "2-digit",
      minute: "2-digit",
    });
    const outcomeTag = input.call_outcome ? `[${input.call_outcome}] ` : "";
    const logLine = `\n[Call · ${timestamp}] ${outcomeTag}${input.call_note.trim()}`;
    updatedNotes = existing.notes ? `${existing.notes.trim()}${logLine}` : logLine.trim();
  }

  const { data: updated, error: updateErr } = await db
    .from("customers")
    .update({
      workflow_state: updatedWf as unknown as import("@/integrations/supabase/types").Json,
      is_active: targetIsActive,
      notes: updatedNotes,
    })
    .eq("id", input.customerId)
    .select("*")
    .single();

  if (updateErr) throw new AppError(mapDbError(updateErr));

  // If customer gave their order or order completed, automatically resolve any open pending followups
  if (
    input.response_status === "order_placed" ||
    input.response_status === "installation_team_working" ||
    input.response_status === "artwork_team_working" ||
    input.response_status === "order_completed"
  ) {
    await db
      .from("followups")
      .update({
        status: "done",
        completed_at: nowIso,
        outcome_notes:
          input.call_note ||
          input.call_outcome ||
          (input.response_status === "order_completed"
            ? "Order completed — sales follow-up closed"
            : input.response_status === "installation_team_working"
              ? "Installation team working — sales follow-up completed"
              : input.response_status === "artwork_team_working"
                ? "Artwork team working — sales follow-up completed"
                : "Order placed — sales follow-up completed"),
      })
      .eq("entity_type", "customer")
      .eq("entity_id", input.customerId)
      .eq("status", "pending");

    if (input.response_status === "order_completed") {
      try {
        const { data: openQuotes } = await db
          .from("quotes")
          .select("id, workflow_state")
          .eq("customer_id", input.customerId)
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
              await db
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

  if (input.complete_pending_followup_id) {
    await db
      .from("followups")
      .update({
        status: "done",
        completed_at: nowIso,
        outcome_notes: input.call_note || input.call_outcome || "Completed via call log",
      })
      .eq("id", input.complete_pending_followup_id);
  }

  if (effectiveNextCallAt) {
    const { data: latestEnq } = await db
      .from("enquiries")
      .select("id, project_id")
      .eq("customer_id", input.customerId)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    const scheduledIso = new Date(effectiveNextCallAt).toISOString();

    const { error: insErr } = await db.from("followups").insert({
      entity_type: "customer",
      entity_id: input.customerId,
      enquiry_id: latestEnq?.id ?? null,
      project_id: latestEnq?.project_id ?? null,
      scheduled_at: scheduledIso,
      channel: input.next_call_channel || "call",
      notes: effectiveNextCallAgenda || input.call_note || "Scheduled customer follow-up call",
      status: "pending",
    });

    if (insErr) {
      console.error("[customers/api] Error inserting fallback followup:", insErr);
      throw new AppError(mapDbError(insErr));
    }
  }

  return normalizeCustomerRow(updated as CustomerRow);
}

export async function updateCustomerSalesperson(input: {
  customerId: string;
  salesperson: CustomerSalespersonKey | null;
}): Promise<CustomerRow> {
  try {
    const { updateCustomerSalespersonServerFn } = await import("./customers.functions");
    const res = await updateCustomerSalespersonServerFn({
      data: {
        customerId: input.customerId,
        salesperson: input.salesperson,
      },
    });
    return res.customer;
  } catch (fnErr) {
    console.warn(
      "[customers/api] updateCustomerSalespersonServerFn failed, attempting fallback:",
      fnErr,
    );
    const db = getDb();
    const { data: existing, error: fetchErr } = await db
      .from("customers")
      .select("id, workflow_state")
      .eq("id", input.customerId)
      .single();
    if (fetchErr || !existing) throw new AppError(mapDbError(fetchErr));

    const currentWf = (existing.workflow_state as Record<string, unknown>) || {};
    const salespersonLabel =
      input.salesperson === "rishi"
        ? "Rishi Rai"
        : input.salesperson === "raman"
          ? "Raman Pupneja"
          : input.salesperson === "vijay"
            ? "Vijay Dave"
            : input.salesperson === "aarav"
              ? "Aarav Sharma"
              : input.salesperson === "kavita"
                ? "Kavita Singhania"
                : input.salesperson === "rohan"
                  ? "Rohan Mehta"
                  : null;

    const updatedWf = {
      ...currentWf,
      assigned_to: input.salesperson,
      assigned_salesperson: salespersonLabel,
      assigned_at: new Date().toISOString(),
    };

    const { data: updated, error: updateErr } = await db
      .from("customers")
      .update({
        workflow_state: updatedWf as unknown as import("@/integrations/supabase/types").Json,
      })
      .eq("id", input.customerId)
      .select("*")
      .single();

    if (updateErr) throw new AppError(mapDbError(updateErr));
    return normalizeCustomerRow(updated as CustomerRow);
  }
}

export type CustomerContactRow = DbTable<"customer_contacts">;

export async function getCustomerContacts(customerId: string): Promise<CustomerContactRow[]> {
  const { data, error } = await getDb()
    .from("customer_contacts")
    .select("*")
    .eq("customer_id", customerId)
    .order("is_primary", { ascending: false })
    .order("created_at", { ascending: true });
  if (error) throw new AppError(mapDbError(error));
  return (data ?? []) as CustomerContactRow[];
}

export async function addCustomerContact(
  customerId: string,
  contact: {
    name: string;
    phone?: string | null;
    designation?: string | null;
    email?: string | null;
    is_primary?: boolean;
  },
): Promise<CustomerContactRow> {
  try {
    const { addCustomerContactServerFn } = await import("./customers.functions");
    const res = await addCustomerContactServerFn({
      data: {
        customerId,
        name: contact.name,
        phone: contact.phone ?? null,
        designation: contact.designation ?? "other",
        email: contact.email ?? null,
        is_primary: contact.is_primary ?? false,
      },
    });
    if (res) return res as CustomerContactRow;
  } catch (serverErr) {
    console.warn(
      "[customers.api] addCustomerContactServerFn failed, trying direct db insert:",
      serverErr,
    );
  }

  const { data, error } = await getDb()
    .from("customer_contacts")
    .insert({
      customer_id: customerId,
      name: contact.name.trim(),
      phone: contact.phone ? normalizeMobile(contact.phone) || contact.phone.trim() : null,
      designation: contact.designation?.trim() || "other",
      email: contact.email?.trim() || null,
      is_primary: Boolean(contact.is_primary),
    } as never)
    .select("*")
    .single();
  if (error) throw new AppError(mapDbError(error));
  return data as CustomerContactRow;
}

export async function deleteCustomerContact(contactId: string): Promise<void> {
  try {
    const { deleteCustomerContactServerFn } = await import("./customers.functions");
    await deleteCustomerContactServerFn({ data: { contactId } });
    return;
  } catch (serverErr) {
    console.warn(
      "[customers.api] deleteCustomerContactServerFn failed, trying direct db delete:",
      serverErr,
    );
  }

  const { error } = await getDb().from("customer_contacts").delete().eq("id", contactId);
  if (error) throw new AppError(mapDbError(error));
}

export async function logCustomerContact(input: {
  customerId: string;
  channel: "whatsapp" | "call";
  notes?: string;
}): Promise<{
  success: boolean;
  customerId: string;
  followup_count: number;
  last_contacted_at: string;
  last_contacted_channel: "whatsapp" | "call";
  customer?: CustomerRow;
}> {
  try {
    const { logCustomerContactServerFn } = await import("./customers.functions");
    const res = await logCustomerContactServerFn({ data: input });
    if (res) {
      return res as {
        success: boolean;
        customerId: string;
        followup_count: number;
        last_contacted_at: string;
        last_contacted_channel: "whatsapp" | "call";
        customer?: CustomerRow;
      };
    }
  } catch (serverErr) {
    console.warn(
      "[customers.api] Server logCustomerContact failed, falling back to client:",
      serverErr,
    );
  }

  // Client fallback
  const db = getDb();
  const { data: customer } = await db
    .from("customers")
    .select("id, name, customer_code, workflow_state, notes")
    .eq("id", input.customerId)
    .single();

  const currentWf = (customer?.workflow_state as Record<string, unknown>) || {};
  const nowIso = new Date().toISOString();
  const isWa = input.channel === "whatsapp";

  const prevCallCount = Number(currentWf.call_count ?? 0);
  const prevWaCount = Number(currentWf.whatsapp_count ?? 0);
  const callCount = isWa ? prevCallCount : prevCallCount + 1;
  const whatsappCount = isWa ? prevWaCount + 1 : prevWaCount;
  const followupCount = callCount + whatsappCount;

  const updatedWf: Record<string, unknown> = {
    ...currentWf,
    last_contacted_at: nowIso,
    last_contacted_channel: input.channel,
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
  const logLine = `\n[${channelTag} · ${timestamp}] ${input.notes || (isWa ? "Follow-up message sent on WhatsApp" : "Follow-up call initiated")}`;
  const updatedNotes = customer?.notes ? `${customer.notes.trim()}${logLine}` : logLine.trim();

  await db
    .from("customers")
    .update({
      workflow_state: updatedWf as unknown as import("@/integrations/supabase/types").Json,
      notes: updatedNotes,
    })
    .eq("id", input.customerId);

  try {
    await db.from("followups").insert({
      entity_type: "customer",
      entity_id: input.customerId,
      channel: input.channel,
      status: "done",
      scheduled_at: nowIso,
      completed_at: nowIso,
      notes: input.notes || (isWa ? "Follow-up via WhatsApp" : "Follow-up phone call"),
      outcome_notes: isWa ? "Message sent to customer via WhatsApp" : "Customer called",
    });
  } catch (insertErr) {
    console.warn("[customers.api] followups insert skipped:", insertErr);
  }

  return {
    success: true,
    customerId: input.customerId,
    followup_count: followupCount,
    last_contacted_at: nowIso,
    last_contacted_channel: input.channel,
  };
}
