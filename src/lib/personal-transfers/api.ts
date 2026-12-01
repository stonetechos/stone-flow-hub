import { getDb } from "@/integrations/supabase/server-context";
import { AppError, mapDbError } from "@/lib/errors";
import { isDemoModeClient } from "@/lib/demo/brand";
import {
  personalTransferInputSchema,
  type PersonalTransferInput,
  type PersonalTransferRow,
} from "./schema";

function getFallbackAppSettingsKey(): string {
  return isDemoModeClient() ? "finance.personal_transfers.demo" : "finance.personal_transfers";
}

function getLocalStorageKey(): string {
  return isDemoModeClient()
    ? "stos_personal_transfers_demo_cache"
    : "stos_personal_transfers_cache";
}

export function isMissingTableError(error: unknown): boolean {
  if (!error) return false;
  let msg = "";
  let code = "";
  if (typeof error === "string") {
    msg = error.toLowerCase();
  } else if (typeof error === "object") {
    const e = error as Record<string, unknown>;
    code = String(e.code ?? "");
    msg =
      `${String(e.message ?? "")} ${String(e.details ?? "")} ${String(e.hint ?? "")} ${String(e.name ?? "")}`.toLowerCase();
    if (e.cause && typeof e.cause === "object") {
      const c = e.cause as Record<string, unknown>;
      msg += ` ${String(c.message ?? "")} ${String(c.details ?? "")}`;
    }
  }
  return (
    code === "PGRST205" ||
    code === "PGRST200" ||
    code === "42P01" ||
    msg.includes("schema cache") ||
    msg.includes("does not exist") ||
    msg.includes("personal_transfers") ||
    msg.includes("could not find the table") ||
    msg.includes("relation")
  );
}

function getDemoTransfersFallback(): PersonalTransferRow[] {
  const daysAgo = (n: number) => new Date(Date.now() - n * 86400000).toISOString().slice(0, 10);
  const nowIso = new Date().toISOString();
  return [
    {
      id: "demo-pt-01",
      transfer_date: daysAgo(12),
      from_account: "rishi_bank",
      to_account: "stone_tech_current",
      amount: 500000,
      category: "capital_infusion",
      reference_no: "NEFT-CAP-901",
      remarks:
        "Working capital infusion by Vikram Joshi into Monolith Stoneworks Axis Current A/c (+₹5,00,000 Company inflow)",
      created_at: nowIso,
      updated_at: nowIso,
    },
    {
      id: "demo-pt-02",
      transfer_date: daysAgo(9),
      from_account: "other",
      from_account_custom: "Zenith Living Spaces Site UPI",
      to_account: "raman_upi",
      amount: 125000,
      category: "customer_receipt_diversion",
      reference_no: "UPI-ZN-4412",
      remarks: "Urgent site unload advance received into Ananya Deshmukh UPI (+₹1,25,000 Director)",
      created_at: nowIso,
      updated_at: nowIso,
    },
    {
      id: "demo-pt-03",
      transfer_date: daysAgo(8),
      from_account: "raman_upi",
      to_account: "stone_tech_current",
      amount: 125000,
      category: "capital_infusion",
      reference_no: "IMPS-REC-4413",
      remarks:
        "Settled Zenith site advance into Monolith Axis Current A/c (Ananya net = ₹0, Company +₹1,25,000)",
      created_at: nowIso,
      updated_at: nowIso,
    },
    {
      id: "demo-pt-04",
      transfer_date: daysAgo(5),
      from_account: "stone_tech_current",
      to_account: "rishi_upi",
      amount: 180000,
      category: "drawings",
      reference_no: "IMPS-DRW-712",
      remarks: "Director monthly drawings from Monolith Axis Current (-₹1,80,000 Company outflow)",
      created_at: nowIso,
      updated_at: nowIso,
    },
    {
      id: "demo-pt-05",
      transfer_date: daysAgo(3),
      from_account: "stone_tech_current",
      to_account: "petty_cash",
      amount: 50000,
      category: "self_transfer",
      reference_no: "CHQ-CONTRA-05",
      remarks:
        "Internal contra transfer to showroom cash drawer (₹0 net effect on Company scoped ledger)",
      created_at: nowIso,
      updated_at: nowIso,
    },
    {
      id: "demo-pt-06",
      transfer_date: daysAgo(1),
      from_account: "rishi_bank",
      to_account: "raman_upi",
      amount: 60000,
      category: "partner_settlement",
      reference_no: "UPI-DIR-809",
      remarks:
        "Director inter-settlement: Vikram Bank → Ananya UPI (+₹60,000 Ananya / -₹60,000 Vikram)",
      created_at: nowIso,
      updated_at: nowIso,
    },
  ];
}

// In-memory / local storage fallback cache
function getLocalFallback(): PersonalTransferRow[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(getLocalStorageKey());
    if (!raw) return [];
    return JSON.parse(raw) as PersonalTransferRow[];
  } catch {
    return [];
  }
}

function saveLocalFallback(items: PersonalTransferRow[]): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(getLocalStorageKey(), JSON.stringify(items));
  } catch {
    // ignore
  }
}

/**
 * List all personal and internal transfers.
 */
export async function listPersonalTransfers(options?: {
  fromDate?: string;
  toDate?: string;
}): Promise<PersonalTransferRow[]> {
  const isDemo = isDemoModeClient();
  try {
    let query = getDb()
      .from("personal_transfers" as never)
      .select("*")
      .order("transfer_date", { ascending: false })
      .order("created_at", { ascending: false });

    if (options?.fromDate) {
      query = query.gte("transfer_date", options.fromDate);
    }
    if (options?.toDate) {
      query = query.lte("transfer_date", options.toDate);
    }

    const { data, error } = await query;

    if (error) {
      if (isMissingTableError(error)) {
        console.warn(
          "[personal-transfers.api] Table personal_transfers not yet created, using app_settings / local cache.",
        );
        return await listFromFallbackStorage(options);
      }
      throw new AppError(mapDbError(error));
    }

    const rows = (data as unknown as PersonalTransferRow[]) || [];
    if (isDemo) {
      const hasLiveLeak = rows.some((r) =>
        /stone tech|rishi|raman/i.test(`${r.remarks ?? ""} ${r.reference_no ?? ""}`),
      );
      if (hasLiveLeak || rows.length === 0) {
        return await listFromFallbackStorage(options);
      }
    }
    // Sync to local fallback for seamless offline reading
    saveLocalFallback(rows);
    return rows;
  } catch (err) {
    if (isMissingTableError(err)) {
      return await listFromFallbackStorage(options);
    }
    console.warn("[personal-transfers.api] Error reading transfers, using fallback:", err);
    return await listFromFallbackStorage(options);
  }
}

async function listFromFallbackStorage(options?: {
  fromDate?: string;
  toDate?: string;
}): Promise<PersonalTransferRow[]> {
  // 1. Try reading from app_settings
  try {
    const { data } = await getDb()
      .from("app_settings" as never)
      .select("value")
      .eq("key" as never, getFallbackAppSettingsKey() as never)
      .maybeSingle();

    if (data && (data as { value?: unknown }).value) {
      const items = (data as { value: unknown }).value as PersonalTransferRow[];
      if (Array.isArray(items) && items.length > 0) {
        let filtered = items;
        if (options?.fromDate) {
          filtered = filtered.filter((r) => r.transfer_date >= options.fromDate!);
        }
        if (options?.toDate) {
          filtered = filtered.filter((r) => r.transfer_date <= options.toDate!);
        }
        saveLocalFallback(items);
        return filtered.sort((a, b) => b.transfer_date.localeCompare(a.transfer_date));
      }
    }
  } catch {
    // Continue to local storage
  }

  // 2. Read from local storage (or Demo seed defaults when in Demo Mode)
  const localItems = getLocalFallback();
  const resolvedItems =
    localItems.length > 0 ? localItems : isDemoModeClient() ? getDemoTransfersFallback() : [];
  let filtered = resolvedItems;
  if (options?.fromDate) {
    filtered = filtered.filter((r) => r.transfer_date >= options.fromDate!);
  }
  if (options?.toDate) {
    filtered = filtered.filter((r) => r.transfer_date <= options.toDate!);
  }
  return filtered.sort((a, b) => b.transfer_date.localeCompare(a.transfer_date));
}

/**
 * Record a new personal or internal transfer.
 */
export async function createPersonalTransfer(
  rawInput: PersonalTransferInput,
): Promise<PersonalTransferRow> {
  const parsed = personalTransferInputSchema.parse(rawInput);

  try {
    const { data, error } = await getDb()
      .from("personal_transfers" as never)
      .insert({
        transfer_date: parsed.transfer_date,
        from_account: parsed.from_account,
        from_account_custom: parsed.from_account_custom || null,
        to_account: parsed.to_account,
        to_account_custom: parsed.to_account_custom || null,
        amount: parsed.amount,
        category: parsed.category,
        reference_no: parsed.reference_no || "",
        remarks: parsed.remarks,
        receipt_url: parsed.receipt_url || null,
      } as never)
      .select("*")
      .single();

    if (error) {
      if (isMissingTableError(error)) {
        return await createInFallbackStorage(parsed);
      }
      throw new AppError(mapDbError(error));
    }

    const created = data as unknown as PersonalTransferRow;
    const currentLocal = getLocalFallback();
    saveLocalFallback([created, ...currentLocal]);
    return created;
  } catch (err) {
    if (isMissingTableError(err)) {
      return await createInFallbackStorage(parsed);
    }
    throw err;
  }
}

async function createInFallbackStorage(
  parsed: PersonalTransferInput,
): Promise<PersonalTransferRow> {
  const newRow: PersonalTransferRow = {
    id:
      typeof crypto !== "undefined" && crypto.randomUUID ? crypto.randomUUID() : `pt_${Date.now()}`,
    transfer_date: parsed.transfer_date,
    from_account: parsed.from_account,
    from_account_custom: parsed.from_account_custom || null,
    to_account: parsed.to_account,
    to_account_custom: parsed.to_account_custom || null,
    amount: parsed.amount,
    category: parsed.category,
    reference_no: parsed.reference_no || "",
    remarks: parsed.remarks,
    receipt_url: parsed.receipt_url || null,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  };

  const existing = await listFromFallbackStorage();
  const updatedList = [newRow, ...existing];
  saveLocalFallback(updatedList);

  try {
    await getDb()
      .from("app_settings" as never)
      .upsert({
        key: getFallbackAppSettingsKey(),
        value: updatedList,
        updated_at: new Date().toISOString(),
      } as never);
  } catch {
    // ignore
  }

  return newRow;
}

/**
 * Update an existing personal transfer.
 */
export async function updatePersonalTransfer(
  id: string,
  rawInput: PersonalTransferInput,
): Promise<PersonalTransferRow> {
  const parsed = personalTransferInputSchema.parse(rawInput);

  try {
    const { data, error } = await getDb()
      .from("personal_transfers" as never)
      .update({
        transfer_date: parsed.transfer_date,
        from_account: parsed.from_account,
        from_account_custom: parsed.from_account_custom || null,
        to_account: parsed.to_account,
        to_account_custom: parsed.to_account_custom || null,
        amount: parsed.amount,
        category: parsed.category,
        reference_no: parsed.reference_no || "",
        remarks: parsed.remarks,
        receipt_url: parsed.receipt_url || null,
        updated_at: new Date().toISOString(),
      } as never)
      .eq("id" as never, id as never)
      .select("*")
      .single();

    if (error) {
      if (isMissingTableError(error)) {
        return await updateInFallbackStorage(id, parsed);
      }
      throw new AppError(mapDbError(error));
    }

    const updated = data as unknown as PersonalTransferRow;
    const currentLocal = getLocalFallback();
    saveLocalFallback(currentLocal.map((r) => (r.id === id ? updated : r)));
    return updated;
  } catch (err) {
    if (isMissingTableError(err)) {
      return await updateInFallbackStorage(id, parsed);
    }
    throw err;
  }
}

async function updateInFallbackStorage(
  id: string,
  parsed: PersonalTransferInput,
): Promise<PersonalTransferRow> {
  const existing = await listFromFallbackStorage();
  const found = existing.find((r) => r.id === id);
  const updatedRow: PersonalTransferRow = {
    ...(found || {
      id,
      created_at: new Date().toISOString(),
    }),
    transfer_date: parsed.transfer_date,
    from_account: parsed.from_account,
    from_account_custom: parsed.from_account_custom || null,
    to_account: parsed.to_account,
    to_account_custom: parsed.to_account_custom || null,
    amount: parsed.amount,
    category: parsed.category,
    reference_no: parsed.reference_no || "",
    remarks: parsed.remarks,
    receipt_url: parsed.receipt_url || null,
    updated_at: new Date().toISOString(),
  };

  const updatedList = existing.map((r) => (r.id === id ? updatedRow : r));
  saveLocalFallback(updatedList);

  try {
    await getDb()
      .from("app_settings" as never)
      .upsert({
        key: getFallbackAppSettingsKey(),
        value: updatedList,
        updated_at: new Date().toISOString(),
      } as never);
  } catch {
    // ignore
  }

  return updatedRow;
}

/**
 * Delete a personal transfer entry.
 */
export async function deletePersonalTransfer(id: string): Promise<void> {
  try {
    const { error } = await getDb()
      .from("personal_transfers" as never)
      .delete()
      .eq("id" as never, id as never);

    if (error && !isMissingTableError(error)) {
      throw new AppError(mapDbError(error));
    }
  } catch (err) {
    if (!isMissingTableError(err)) {
      console.warn("[personal-transfers.api] Could not delete from DB table:", err);
    }
  }

  // Update fallback stores
  const existing = await listFromFallbackStorage();
  const updatedList = existing.filter((r) => r.id !== id);
  saveLocalFallback(updatedList);

  try {
    await getDb()
      .from("app_settings" as never)
      .upsert({
        key: getFallbackAppSettingsKey(),
        value: updatedList,
        updated_at: new Date().toISOString(),
      } as never);
  } catch {
    // ignore
  }
}
