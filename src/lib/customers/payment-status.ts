/**
 * Customer Financial & Payment Status Tracking.
 *
 * Tracks customer payment status (Full Payment Received, Part Payment Received,
 * Payment Received, Payment Pending) across directory listings, order pipeline,
 * and financial summaries.
 */
import { getDb } from "@/integrations/supabase/server-context";
import { AppError, mapDbError } from "@/lib/errors";
import type { CustomerLedgerOverviewItem } from "@/lib/customer-ledger/api";
import { getCustomerResponseStatus } from "./crm-status";
import { normalizeCustomerRow } from "./normalize";
import type { CustomerRow } from "./api";

export type CustomerPaymentStatus =
  | "no_dues"
  | "payment_pending"
  | "part_payment_received"
  | "full_payment_received"
  | "payment_received";

export interface CustomerPaymentStatusConfig {
  value: CustomerPaymentStatus;
  label: string;
  shortLabel: string;
  tone: string;
  badgeTone: string;
  dotColor: string;
  description: string;
}

export const CUSTOMER_PAYMENT_STATUS_CONFIG: Record<
  CustomerPaymentStatus,
  CustomerPaymentStatusConfig
> = {
  no_dues: {
    value: "no_dues",
    label: "No Dues / Clean",
    shortLabel: "No Dues",
    tone: "bg-slate-50 text-slate-700 border-slate-200",
    badgeTone: "bg-slate-100 text-slate-700 border-slate-200 font-medium",
    dotColor: "bg-slate-400",
    description: "No pending payment on account; zero dues.",
  },
  full_payment_received: {
    value: "full_payment_received",
    label: "Full Payment Received",
    shortLabel: "Fully Paid",
    tone: "bg-[#006788]/10 text-[#015474] border-[#006788]/25",
    badgeTone: "bg-[#006788]/15 text-[#015474] border-[#006788]/35 font-semibold",
    dotColor: "bg-[#006788]",
    description: "100% payment received; balance cleared.",
  },
  part_payment_received: {
    value: "part_payment_received",
    label: "Part Payment Received",
    shortLabel: "Part Paid",
    tone: "bg-[#e0f1f5]/70 text-[#015474] border-[#006788]/30",
    badgeTone: "bg-[#e0f1f5] text-[#015474] border-[#006788]/40 font-semibold",
    dotColor: "bg-[#006788]",
    description: "Partial or token payment received; balance remaining.",
  },
  payment_received: {
    value: "payment_received",
    label: "Payment Received",
    shortLabel: "Payment Rcvd",
    tone: "bg-[#e0f1f5]/50 text-[#00597b] border-[#006788]/20",
    badgeTone: "bg-[#e0f1f5]/80 text-[#00597b] border-[#006788]/30 font-semibold",
    dotColor: "bg-[#00597b]",
    description: "Advance or unallocated payment received on account.",
  },
  payment_pending: {
    value: "payment_pending",
    label: "Payment Pending",
    shortLabel: "Pending",
    tone: "bg-rose-50 text-rose-800 border-rose-200",
    badgeTone: "bg-rose-100/90 text-rose-900 border-rose-300 font-semibold",
    dotColor: "bg-rose-500",
    description: "Pending payment on account; awaiting remittance.",
  },
};

const PAYMENT_STATUS_LOCALIZED: Record<
  CustomerPaymentStatus,
  { hi: string; gu: string; hiShort: string; guShort: string }
> = {
  no_dues: {
    hi: "कोई बकाया नहीं",
    gu: "કોઈ બાકી નથી",
    hiShort: "कोई बकाया नहीं",
    guShort: "કોઈ બાકી નથી",
  },
  full_payment_received: {
    hi: "पूर्ण भुगतान प्राप्त",
    gu: "સંપૂર્ણ ચુકવણી પ્રાપ્ત",
    hiShort: "पूर्ण भुगतान",
    guShort: "સંપૂર્ણ ચુકવણી",
  },
  part_payment_received: {
    hi: "आंशिक भुगतान प्राप्त",
    gu: "આંશિક ચુકવણી પ્રાપ્ત",
    hiShort: "आंशिक भुगतान",
    guShort: "આંશિક ચુકવણી",
  },
  payment_received: {
    hi: "अग्रिम / प्राप्त",
    gu: "એડવાન્સ / પ્રાપ્ત",
    hiShort: "अग्रिम",
    guShort: "એડવાન્સ",
  },
  payment_pending: {
    hi: "भुगतान लंबित",
    gu: "ચુકવણી બાકી",
    hiShort: "लंबित",
    guShort: "બાકી",
  },
};

export function getCustomerPaymentStatusLabel(
  status: CustomerPaymentStatus,
  lang: string = "en",
  short = false,
): string {
  const cfg = CUSTOMER_PAYMENT_STATUS_CONFIG[status];
  const base = short ? cfg?.shortLabel || cfg?.label || status : cfg?.label || status;
  if (lang.startsWith("en")) return base;

  const loc = PAYMENT_STATUS_LOCALIZED[status];
  if (!loc) return base;
  if (lang.startsWith("hi")) return short ? loc.hiShort : loc.hi;
  if (lang.startsWith("gu")) return short ? loc.guShort : loc.gu;
  return base;
}

/**
 * Extracts numeric serial number from customer code (e.g. "CUS-000035" -> 35, "CUS-000024" -> 24).
 */
export function extractCustomerSerialNumber(code?: string | null): number | null {
  if (!code) return null;
  const match = code.trim().match(/(\d+)(?!.*\d)/);
  if (match) {
    const num = parseInt(match[1], 10);
    if (!isNaN(num)) return num;
  }
  return null;
}

export interface CustomerRankingContext {
  orderInfo?: {
    activeOrderCount?: number;
    completedOrderCount?: number;
    hasCompletedOrder?: boolean;
    health?: string | null;
  } | null;
  ledgerSummary?: CustomerLedgerOverviewItem | null;
}

/**
 * Customer Directory Ranking:
 * Tier 1: Customers with active pending orders / in-progress work (order placed, artwork/installation working, or active order in pipeline)
 * Tier 2: Customers with active/in-progress work where payment is pending / part payment
 * Tier 3: Newly entered customers, active leads, walk-ins, discussions, quotes in progress (strictly ABOVE all completed work customers)
 * Tier 4: Completed work customers whose payment is still pending / part payment
 * Tier 10: Customers whose delivery or work is completed AND amount is fully paid / no dues (put in their place according to customer serial number)
 * Tier 99: CRM Response Status = "do_not_contact" ("Closed · Not Interested"), "dormant" ("Dormant · Unresponsive"), and cleanly cancelled orders pushed to the very bottom / last of the list
 */
export function getCustomerDirectoryRank(
  customer:
    | {
        workflow_state?: unknown;
        external_ref?: unknown;
        is_active?: boolean;
      }
    | null
    | undefined,
  context?: CustomerRankingContext | null,
): number {
  if (!customer) return 3;

  const crmStatus = getCustomerResponseStatus(customer);
  const isCancelled =
    crmStatus === "order_cancelled_delay" || crmStatus === "order_cancelled_change_of_plans";

  // Determine order completion
  const isOrderCompleted =
    crmStatus === "order_completed" ||
    (!isCancelled &&
      (context?.orderInfo?.health === "completed" ||
        context?.orderInfo?.hasCompletedOrder === true) &&
      (context?.orderInfo?.activeOrderCount ?? 0) === 0);

  // Determine payment status
  const payStatus = getCustomerPaymentStatus(customer, context?.ledgerSummary);
  const isExplicitlyPaidOrNoDues = payStatus === "full_payment_received" || payStatus === "no_dues";

  const isPaymentPending =
    !isExplicitlyPaidOrNoDues &&
    (payStatus === "payment_pending" ||
      payStatus === "part_payment_received" ||
      (context?.ledgerSummary ? context.ledgerSummary.balance > 0 : false));

  const isFullyPaid =
    isExplicitlyPaidOrNoDues ||
    payStatus === "payment_received" ||
    (!isPaymentPending && (context?.ledgerSummary ? context.ledgerSummary.balance <= 0 : false));

  // Tier 10: Customers whose delivery or work is completed AND the amount is also fully paid / no dues.
  // Placed in the list according to their serial number, outside the priority table of customers.
  if (isOrderCompleted && isFullyPaid && !isPaymentPending) {
    return 10;
  }

  // Push "Closed · Not Interested", "Dormant · Unresponsive", and cleanly cancelled orders (with zero pending payments) to the very end of the directory
  if (
    crmStatus === "do_not_contact" ||
    crmStatus === "dormant" ||
    (isCancelled && !isPaymentPending)
  ) {
    return 99;
  }

  // Tier 1: Customers with active pending orders / in-progress work
  const hasActiveOrder =
    !isCancelled &&
    !isOrderCompleted &&
    (crmStatus === "order_placed" ||
      crmStatus === "installation_team_working" ||
      crmStatus === "artwork_team_working" ||
      (context?.orderInfo?.activeOrderCount ?? 0) > 0);
  if (hasActiveOrder) return 1;

  // Tier 2: Active/in-progress customers who still need to pay
  if (isPaymentPending && !isOrderCompleted) {
    return 2;
  }

  // Tier 3: Newly entered customers, active leads, walk-ins, discussions, quotes in progress
  // (Always placed ABOVE completed work customers)
  if (!isOrderCompleted) {
    return 3;
  }

  // Tier 4: Completed work customers with payment still pending / part payment
  return 4;
}

export function compareCustomersForDirectory(
  a: CustomerRow,
  b: CustomerRow,
  contextMap?: {
    getOrderInfo?: (customerId: string) => CustomerRankingContext["orderInfo"];
    getLedgerSummary?: (customerId: string) => CustomerRankingContext["ledgerSummary"];
  },
): number {
  const rankA = getCustomerDirectoryRank(a, {
    orderInfo: contextMap?.getOrderInfo?.(a.id),
    ledgerSummary: contextMap?.getLedgerSummary?.(a.id),
  });
  const rankB = getCustomerDirectoryRank(b, {
    orderInfo: contextMap?.getOrderInfo?.(b.id),
    ledgerSummary: contextMap?.getLedgerSummary?.(b.id),
  });

  if (rankA !== rankB) return rankA - rankB;

  // Within each tier: sort by allotted serial number descending (OG numbers: 41, 40, 39...)
  const serialA = extractCustomerSerialNumber(a.customer_code);
  const serialB = extractCustomerSerialNumber(b.customer_code);

  if (serialA !== null && serialB !== null && serialA !== serialB) {
    return serialB - serialA;
  }
  if (serialA !== null && serialB === null) return -1;
  if (serialA === null && serialB !== null) return 1;

  // Fallback: newest creation time, then customer code
  const timeA = a.created_at ? new Date(a.created_at).getTime() : 0;
  const timeB = b.created_at ? new Date(b.created_at).getTime() : 0;
  if (timeB !== timeA) return timeB - timeA;
  return (b.customer_code ?? "").localeCompare(a.customer_code ?? "");
}

/**
 * Determines a customer's payment status, checking manual assignment in workflow_state / external_ref
 * first, and falling back to live ledger transactions when available.
 */
export function getCustomerPaymentStatus(
  customer:
    | {
        workflow_state?: unknown;
        external_ref?: unknown;
      }
    | null
    | undefined,
  ledgerSummary?: CustomerLedgerOverviewItem | null,
): CustomerPaymentStatus {
  if (!customer) return "no_dues";

  const wf = (customer.workflow_state as Record<string, unknown> | null) ?? {};
  const ext = (customer.external_ref as Record<string, unknown> | null) ?? {};

  const explicitStatus = (wf.payment_status || ext.payment_status) as
    | CustomerPaymentStatus
    | undefined;

  if (explicitStatus && CUSTOMER_PAYMENT_STATUS_CONFIG[explicitStatus]) {
    return explicitStatus;
  }

  // Derive from ledger transactions if available
  if (ledgerSummary) {
    const { totalDebit, totalCredit, balance } = ledgerSummary;
    if (totalDebit > 0 && balance <= 0 && totalCredit > 0) {
      return "full_payment_received";
    }
    if (totalCredit > 0 && balance > 0) {
      return "part_payment_received";
    }
    if (totalCredit > 0 && totalDebit === 0) {
      return "payment_received";
    }
    if (totalDebit > 0 && totalCredit === 0) {
      return "payment_pending";
    }
    if (totalDebit === 0 && totalCredit === 0) {
      return "no_dues";
    }
  }

  return "no_dues";
}

export interface UpdateCustomerPaymentStatusOptions {
  customerId: string;
  payment_status: CustomerPaymentStatus;
  notes?: string;
}

export async function updateCustomerPaymentStatus(
  input: UpdateCustomerPaymentStatusOptions,
): Promise<CustomerRow> {
  const db = getDb();
  const { data: existing, error: fetchErr } = await db
    .from("customers")
    .select("id, workflow_state, external_ref, notes")
    .eq("id", input.customerId)
    .single();

  if (fetchErr || !existing) {
    throw new AppError(fetchErr ? mapDbError(fetchErr) : "Customer not found");
  }

  const wf = (existing.workflow_state as Record<string, unknown> | null) ?? {};
  const ext = (existing.external_ref as Record<string, unknown> | null) ?? {};

  const updatedWf = {
    ...wf,
    payment_status: input.payment_status,
    payment_status_updated_at: new Date().toISOString(),
  };

  const updatedExt = {
    ...ext,
    payment_status: input.payment_status,
  };

  let updatedNotes = existing.notes;
  if (input.notes && input.notes.trim()) {
    const timestamp = new Date().toLocaleString("en-IN", {
      day: "2-digit",
      month: "short",
      hour: "2-digit",
      minute: "2-digit",
    });
    const log = `\n[Payment Status · ${timestamp}] Marked as ${CUSTOMER_PAYMENT_STATUS_CONFIG[input.payment_status].label}: ${input.notes.trim()}`;
    updatedNotes = existing.notes ? `${existing.notes.trim()}${log}` : log.trim();
  }

  const { data: updated, error: updateErr } = await db
    .from("customers")
    .update({
      workflow_state: updatedWf as never,
      external_ref: updatedExt as never,
      notes: updatedNotes,
    })
    .eq("id", input.customerId)
    .select("*")
    .single();

  if (updateErr) throw new AppError(mapDbError(updateErr));
  return normalizeCustomerRow(updated);
}
