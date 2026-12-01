/**
 * Banking & Cash Accounts Module.
 *
 * Provides real bank and cash accounts tracking, live balances,
 * and automated UPI / SMS transaction ingestion.
 */
import { getDb } from "@/integrations/supabase/server-context";
import { AppError, mapDbError } from "@/lib/errors";
import { DEMO_COMPANY_NAME, isDemoModeClient } from "@/lib/demo/brand";

export interface BankAccountRow {
  id: string;
  name: string;
  bank_name: string | null;
  account_number: string | null;
  account_type: "current" | "savings" | "cash" | "clearing" | "upi";
  upi_id: string | null;
  opening_balance: number;
  current_balance: number;
  is_active: boolean;
  is_primary: boolean;
  sort_order: number;
  created_at: string;
  updated_at: string;
}

export interface BankTransactionInput {
  bank_account_id?: string | null;
  source: "paytm" | "gpay" | "phonepe" | "bank_sms" | "manual" | "statement";
  transaction_type: "credit" | "debit";
  amount: number;
  utr_number?: string | null;
  counterparty_name?: string | null;
  raw_message?: string | null;
  status?: "pending" | "reconciled";
  customer_id?: string | null;
  notes?: string | null;
  transaction_date?: string;
}

export interface BankTransactionRow extends BankTransactionInput {
  id: string;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

export const FALLBACK_ACCOUNTS: BankAccountRow[] = [
  {
    id: "default-current-ac",
    name: "Bank of Baroda Current A/c",
    bank_name: "Bank of Baroda",
    account_number: "53130200000136 (+91 7742090866)",
    account_type: "current",
    upi_id: "7742090866@barodampay",
    opening_balance: 0,
    current_balance: 0,
    is_active: true,
    is_primary: true,
    sort_order: 1,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  },
  {
    id: "default-gpay-upi",
    name: "Google Pay UPI (Stone Tech)",
    bank_name: "GPay / NPCI UPI",
    account_number: "Linked: Bank of Baroda 0136",
    account_type: "clearing",
    upi_id: "stonetech.ahmedabad@okicici",
    opening_balance: 0,
    current_balance: 0,
    is_active: true,
    is_primary: false,
    sort_order: 2,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  },
  {
    id: "default-cash-drawer",
    name: "Petty Cash & Site Float",
    bank_name: "Cash on Hand",
    account_number: "Cash Drawer",
    account_type: "cash",
    upi_id: null,
    opening_balance: 0,
    current_balance: 0,
    is_active: true,
    is_primary: false,
    sort_order: 3,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  },
];

export const DEMO_FALLBACK_ACCOUNTS: BankAccountRow[] = [
  {
    id: "demo-axis-current",
    name: "Axis Bank Current A/c (Monolith Stoneworks)",
    bank_name: "Axis Corporate Bank",
    account_number: "918020044112233",
    account_type: "current",
    upi_id: "monolith.demo@okaxis",
    opening_balance: 1250000,
    current_balance: 4243594,
    is_active: true,
    is_primary: true,
    sort_order: 1,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  },
  {
    id: "demo-axis-upi",
    name: `Merchant UPI (${DEMO_COMPANY_NAME})`,
    bank_name: "NPCI Corporate UPI",
    account_number: "Linked: Axis Current 2233",
    account_type: "clearing",
    upi_id: "monolith.demo@okaxis",
    opening_balance: 50000,
    current_balance: 185000,
    is_active: true,
    is_primary: false,
    sort_order: 2,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  },
  {
    id: "demo-cash-drawer",
    name: `${DEMO_COMPANY_NAME} Petty Cash & Site Float`,
    bank_name: "Cash on Hand",
    account_number: "Site & Showroom Drawer",
    account_type: "cash",
    upi_id: null,
    opening_balance: 25000,
    current_balance: 62500,
    is_active: true,
    is_primary: false,
    sort_order: 3,
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  },
];

export async function listBankAccounts(): Promise<BankAccountRow[]> {
  const isDemo = isDemoModeClient();
  const fallback = isDemo ? DEMO_FALLBACK_ACCOUNTS : FALLBACK_ACCOUNTS;
  try {
    const { data, error } = await getDb()
      .from("bank_accounts" as never)
      .select("*")
      .eq("is_active" as never, true as never)
      .order("sort_order", { ascending: true })
      .order("name", { ascending: true });

    if (error) {
      console.warn("[banking] Failed to fetch bank_accounts, using defaults:", error.message);
      return fallback;
    }

    if (!data || data.length === 0) {
      return fallback;
    }

    const mapped = (data as unknown as BankAccountRow[]).map((acc) => ({
      ...acc,
      opening_balance: Number(acc.opening_balance || 0),
      current_balance: Number(acc.current_balance || 0),
    }));

    // In Demo Mode, never expose live Stone Tech accounts if RLS migration is still pending
    if (isDemo) {
      const hasLiveLeak = mapped.some(
        (a) =>
          a.name.toLowerCase().includes("stone tech") ||
          a.account_number?.includes("7742090866") ||
          a.account_number?.includes("53130200000136"),
      );
      if (hasLiveLeak) return DEMO_FALLBACK_ACCOUNTS;
    }

    return mapped;
  } catch (err) {
    console.warn("[banking] Error loading bank accounts:", err);
    return fallback;
  }
}

export async function updateBankAccountBalance(id: string, newBalance: number): Promise<void> {
  const { error } = await getDb()
    .from("bank_accounts" as never)
    .update({
      current_balance: newBalance,
      updated_at: new Date().toISOString(),
    } as never)
    .eq("id" as never, id as never);

  if (error) throw new AppError(mapDbError(error));
}

export async function recordBankTransaction(
  input: BankTransactionInput,
): Promise<BankTransactionRow> {
  const { data, error } = await getDb()
    .from("bank_transactions" as never)
    .insert({
      bank_account_id: input.bank_account_id ?? null,
      source: input.source,
      transaction_type: input.transaction_type,
      amount: input.amount,
      utr_number: input.utr_number ?? null,
      counterparty_name: input.counterparty_name ?? null,
      raw_message: input.raw_message ?? null,
      status: input.status ?? "reconciled",
      customer_id: input.customer_id ?? null,
      notes: input.notes ?? null,
      transaction_date: input.transaction_date || new Date().toISOString().slice(0, 10),
    } as never)
    .select("*")
    .single();

  if (error) throw new AppError(mapDbError(error));

  // If bank_account_id is provided, automatically adjust balance
  if (input.bank_account_id) {
    try {
      const accounts = await listBankAccounts();
      const target = accounts.find((a) => a.id === input.bank_account_id);
      if (target) {
        const delta = input.transaction_type === "credit" ? input.amount : -input.amount;
        await updateBankAccountBalance(target.id, target.current_balance + delta);
      }
    } catch (balanceErr) {
      console.warn("[banking] Could not update account balance automatically:", balanceErr);
    }
  }

  return data as unknown as BankTransactionRow;
}
