/**
 * Customer CRM Engagement & Response Status Types and Configurations.
 *
 * Enables sales teams to track whether a client is active, responsive,
 * awaiting reply, or inactive for follow-up responses, along with call logs.
 */

export type CustomerResponseStatus =
  | "active_responsive"
  | "payment_pending"
  | "order_placed"
  | "installation_team_working"
  | "artwork_team_working"
  | "order_completed"
  | "order_cancelled_delay"
  | "order_cancelled_change_of_plans"
  | "regular_future_requirement"
  | "followup_pending"
  | "awaiting_reply"
  | "inactive_no_response"
  | "do_not_contact"
  | "dormant";

export interface CustomerCrmWorkflowState {
  response_status?: CustomerResponseStatus;
  status_updated_at?: string | null;
  status_whatsapp_sent?: boolean | null;
  status_whatsapp_sent_at?: string | null;
  status_whatsapp_status_key?: string | null;
  assigned_to?: string | null;
  assigned_salesperson?: string | null;
  assigned_at?: string;
  last_call_at?: string;
  last_call_outcome?: string;
  last_call_notes?: string;
  next_call_at?: string;
  next_call_agenda?: string;
  call_count?: number;
  last_whatsapp_at?: string | null;
  whatsapp_count?: number;
  last_contacted_at?: string | null;
  last_contacted_channel?: "whatsapp" | "call" | null;
  followup_count?: number;
  dormant_at?: string | null;
  dormant_reason?: string | null;
  payment_promised_date?: string | null;
  payment_promised_amount?: number | null;
  payment_reminder_flag_days?: number | null;
  payment_reminder_notes?: string | null;
  payment_reminder_completed_at?: string | null;
  [key: string]: unknown;
}

export const CUSTOMER_RESPONSE_STATUS_CONFIG: Record<
  CustomerResponseStatus,
  {
    value: CustomerResponseStatus;
    label: string;
    shortLabel: string;
    tone: string;
    badgeTone: string;
    dotColor: string;
    description: string;
  }
> = {
  active_responsive: {
    value: "active_responsive",
    label: "Active · Responding",
    shortLabel: "Responding",
    tone: "bg-[#e0f1f5]/70 text-[#015474] border-[#006788]/20",
    badgeTone: "bg-[#e0f1f5] text-[#015474] border-[#006788]/30",
    dotColor: "bg-[#006788]",
    description: "Client is active, engaged, and responding to calls and messages.",
  },
  payment_pending: {
    value: "payment_pending",
    label: "Payment Due · Promised Date",
    shortLabel: "Payment Due",
    tone: "bg-[#e0f1f5]/80 text-[#015474] border-[#006788]/30",
    badgeTone: "bg-[#e0f1f5] text-[#015474] border-[#006788]/40 font-semibold",
    dotColor: "bg-[#015474]",
    description:
      "Customer requested / promised payment on a specific date; active reminder flagged.",
  },
  order_placed: {
    value: "order_placed",
    label: "Order Placed",
    shortLabel: "Order Placed",
    tone: "bg-[#e0f1f5] text-[#015474] border-[#006788]/30",
    badgeTone: "bg-[#e0f1f5] text-[#015474] border-[#006788]/40 font-semibold",
    dotColor: "bg-[#006788]",
    description:
      "Client has placed their order. Sales follow-up complete; moved to order fulfillment.",
  },
  installation_team_working: {
    value: "installation_team_working",
    label: "Installation Team Working",
    shortLabel: "Installation Team",
    tone: "bg-cyan-50 text-[#015474] border-cyan-200",
    badgeTone: "bg-cyan-100/90 text-[#015474] border-cyan-300 font-semibold",
    dotColor: "bg-[#00597b]",
    description:
      "Installation team is actively on site executing the fixing and installation work.",
  },
  artwork_team_working: {
    value: "artwork_team_working",
    label: "Artwork Team Working",
    shortLabel: "Artwork Team",
    tone: "bg-sky-50 text-[#00597b] border-sky-200",
    badgeTone: "bg-sky-100/90 text-[#00597b] border-sky-300 font-semibold",
    dotColor: "bg-[#006788]",
    description:
      "Artwork and stone mural fabrication team is actively carving, detailing, and producing.",
  },
  order_completed: {
    value: "order_completed",
    label: "Order Completed",
    shortLabel: "Completed",
    tone: "bg-[#006788]/10 text-[#015474] border-[#006788]/25",
    badgeTone: "bg-[#006788]/15 text-[#015474] border-[#006788]/35 font-semibold",
    dotColor: "bg-[#006788]",
    description: "Order has been successfully fulfilled, delivered, and completed.",
  },
  order_cancelled_delay: {
    value: "order_cancelled_delay",
    label: "Order Cancelled · Delay",
    shortLabel: "Cancelled · Delay",
    tone: "bg-rose-50 text-rose-800 border-rose-200",
    badgeTone: "bg-rose-100/90 text-rose-900 border-rose-300 font-semibold",
    dotColor: "bg-rose-500",
    description:
      "Order was cancelled due to unexpected delays (production, transport, or scheduling).",
  },
  order_cancelled_change_of_plans: {
    value: "order_cancelled_change_of_plans",
    label: "Order Cancelled · Change of Plans",
    shortLabel: "Cancelled · Plans",
    tone: "bg-rose-50 text-rose-900 border-rose-200",
    badgeTone: "bg-rose-100/90 text-rose-950 border-rose-300 font-semibold",
    dotColor: "bg-rose-500",
    description:
      "Order was cancelled due to client change of plans, revised design, or project scope.",
  },
  regular_future_requirement: {
    value: "regular_future_requirement",
    label: "Regular Requirement · Future Consideration",
    shortLabel: "Regular · Future",
    tone: "bg-slate-50 text-[#015474] border-slate-200",
    badgeTone: "bg-[#e0f1f5]/60 text-[#015474] border-[#006788]/25",
    dotColor: "bg-[#006788]",
    description:
      "Client visited with regular/ongoing stone requirements and will consider Stone Tech for future orders.",
  },
  followup_pending: {
    value: "followup_pending",
    label: "Follow-up Pending",
    shortLabel: "Follow-up Due",
    tone: "bg-[#e0f1f5]/70 text-[#015474] border-[#006788]/30",
    badgeTone: "bg-[#e0f1f5] text-[#015474] border-[#006788]/40 font-semibold",
    dotColor: "bg-[#006788]",
    description: "Follow-up call or action is queued and needs staff attention.",
  },
  awaiting_reply: {
    value: "awaiting_reply",
    label: "Awaiting Client Reply",
    shortLabel: "Awaiting Reply",
    tone: "bg-cyan-50 text-[#015474] border-cyan-200",
    badgeTone: "bg-cyan-100/80 text-[#015474] border-cyan-300 font-semibold",
    dotColor: "bg-[#006788]",
    description: "Quotation, proposal, or sample shared; awaiting client feedback.",
  },
  inactive_no_response: {
    value: "inactive_no_response",
    label: "Inactive · No Response",
    shortLabel: "No Response",
    tone: "bg-slate-100 text-slate-700 border-slate-200",
    badgeTone: "bg-slate-200 text-slate-800 border-slate-300",
    dotColor: "bg-slate-400",
    description: "Client did not answer recent calls or follow-up attempts.",
  },
  do_not_contact: {
    value: "do_not_contact",
    label: "Closed · Not Interested",
    shortLabel: "Closed / Lost",
    tone: "bg-slate-100 text-slate-700 border-slate-200",
    badgeTone: "bg-slate-200 text-slate-800 border-slate-300",
    dotColor: "bg-slate-500",
    description: "Client requested no further contact or requirement closed.",
  },
  dormant: {
    value: "dormant",
    label: "Dormant · Unresponsive",
    shortLabel: "Dormant",
    tone: "bg-rose-50 text-rose-800 border-rose-200",
    badgeTone: "bg-rose-100/90 text-rose-900 border-rose-300 font-semibold",
    dotColor: "bg-rose-500",
    description: "Client did not respond across multiple follow-ups; marked dormant/inactive.",
  },
};

export const CALL_OUTCOMES = [
  { value: "positive_proceeding", label: "Positive · Ready to proceed" },
  { value: "payment_promised", label: "Payment Promised · Request for Payment" },
  { value: "order_placed", label: "Order Placed / Confirmed · Won" },
  { value: "installation_team_working", label: "Installation Team Working · On Site" },
  { value: "artwork_team_working", label: "Artwork Team Working · Production Active" },
  { value: "order_completed", label: "Order Completed · Delivered & Closed" },
  { value: "order_cancelled_delay", label: "Order Cancelled · Unexpected Delay" },
  { value: "order_cancelled_change_of_plans", label: "Order Cancelled · Change of Plans" },
  {
    value: "regular_future_requirement",
    label: "Regular requirement · Will consider for future orders",
  },
  { value: "samples_required_site", label: "Samples required at site" },
  { value: "asked_for_catalog", label: "Asked for product catalog/s" },
  { value: "quote_revision_requested", label: "Quote revision requested" },
  { value: "site_visit_requested", label: "Site visit / Measurement requested" },
  { value: "reviewing_with_architect", label: "Reviewing with architect / family" },
  { value: "busy_call_back", label: "Busy · Asked to call back later" },
  { value: "no_answer", label: "Ringing · Did not answer" },
  { value: "price_negotiation", label: "Negotiating on pricing / budget" },
  { value: "not_interested", label: "Not interested / Budget mismatch" },
] as const;

export type CustomerSalespersonKey = "rishi" | "raman" | "vijay" | "aarav" | "kavita" | "rohan";

export interface CustomerSalespersonConfig {
  key: CustomerSalespersonKey;
  label: string;
  shortName: string;
  email: string;
  badgeTone: string;
  avatarTone: string;
}

export const CUSTOMER_SALESPEOPLE: Record<CustomerSalespersonKey, CustomerSalespersonConfig> = {
  aarav: {
    key: "aarav",
    label: "Aarav Sharma",
    shortName: "Aarav",
    email: "aarav.sharma@monolithstoneworks.example",
    badgeTone: "bg-sky-50 text-sky-900 border-sky-300 hover:bg-sky-100",
    avatarTone: "bg-sky-600 text-white",
  },
  kavita: {
    key: "kavita",
    label: "Kavita Singhania",
    shortName: "Kavita",
    email: "kavita.singhania@monolithstoneworks.example",
    badgeTone: "bg-emerald-50 text-emerald-900 border-emerald-300 hover:bg-emerald-100",
    avatarTone: "bg-emerald-600 text-white",
  },
  rohan: {
    key: "rohan",
    label: "Rohan Mehta",
    shortName: "Rohan",
    email: "rohan.mehta@monolithstoneworks.example",
    badgeTone: "bg-violet-50 text-violet-900 border-violet-300 hover:bg-violet-100",
    avatarTone: "bg-violet-600 text-white",
  },
  rishi: {
    key: "rishi",
    label: "Rishi Rai",
    shortName: "Rishi",
    email: "rishirai@gmail.com",
    badgeTone: "bg-indigo-50 text-indigo-900 border-indigo-300 hover:bg-indigo-100",
    avatarTone: "bg-indigo-600 text-white",
  },
  raman: {
    key: "raman",
    label: "Raman Pupneja",
    shortName: "Raman",
    email: "raman.pupneja@gmail.com",
    badgeTone: "bg-amber-50 text-amber-900 border-amber-300 hover:bg-amber-100",
    avatarTone: "bg-amber-600 text-white",
  },
  vijay: {
    key: "vijay",
    label: "Vijay Dave",
    shortName: "Vijay",
    email: "vijaydave3476@gmail.com",
    badgeTone: "bg-teal-50 text-teal-900 border-teal-300 hover:bg-teal-100",
    avatarTone: "bg-teal-600 text-white",
  },
};

export const LIVE_SALESPERSON_KEYS: readonly CustomerSalespersonKey[] = ["rishi", "raman"];
export const DEMO_SALESPERSON_KEYS: readonly CustomerSalespersonKey[] = [
  "aarav",
  "kavita",
  "rohan",
];

/** Returns the profile-appropriate salesperson keys (Rishi & Raman for Stone Tech Live; Aarav, Kavita & Rohan for Demo). */
export function getVisibleSalespersonKeys(isDemo: boolean): readonly CustomerSalespersonKey[] {
  return isDemo ? DEMO_SALESPERSON_KEYS : LIVE_SALESPERSON_KEYS;
}

export function getCustomerSalesperson(
  customer?: {
    workflow_state?: unknown;
    external_ref?: unknown;
  } | null,
): CustomerSalespersonKey | null {
  if (!customer) return null;
  const crm = getCustomerCrmState(customer);
  const ext = (customer.external_ref as Record<string, unknown> | null) ?? {};

  const raw = String(
    crm.assigned_salesperson ||
      crm.assigned_to ||
      crm.salesperson ||
      ext.assigned_salesperson ||
      ext.assigned_to ||
      "",
  ).toLowerCase();

  if (raw.includes("aarav")) return "aarav";
  if (raw.includes("kavita")) return "kavita";
  if (raw.includes("rohan")) return "rohan";
  if (raw.includes("raman")) return "raman";
  if (raw.includes("rishi")) return "rishi";
  if (raw.includes("vijay")) return "vijay";
  return null;
}

/** Extract CRM state safely from customer row */
export function getCustomerCrmState(customer: {
  workflow_state?: unknown;
  external_ref?: unknown;
}): CustomerCrmWorkflowState {
  if (
    customer.workflow_state &&
    typeof customer.workflow_state === "object" &&
    !Array.isArray(customer.workflow_state)
  ) {
    return customer.workflow_state as CustomerCrmWorkflowState;
  }
  if (
    customer.external_ref &&
    typeof customer.external_ref === "object" &&
    !Array.isArray(customer.external_ref)
  ) {
    return customer.external_ref as CustomerCrmWorkflowState;
  }
  return {};
}

/** Determine the active response status of a customer */
export function getCustomerResponseStatus(customer: {
  is_active?: boolean;
  workflow_state?: unknown;
  external_ref?: unknown;
}): CustomerResponseStatus {
  const crm = getCustomerCrmState(customer);
  if (crm.response_status && crm.response_status in CUSTOMER_RESPONSE_STATUS_CONFIG) {
    return crm.response_status;
  }
  // Default based on is_active
  if (customer.is_active === false) {
    return "inactive_no_response";
  }
  return "active_responsive";
}

export interface BuildCustomerFollowupWhatsappOptions {
  customerName?: string | null;
  contactPerson?: string | null;
  companyName?: string | null;
  salesperson?: CustomerSalespersonKey | string | null;
  orderNo?: string | null;
  status?: CustomerResponseStatus | null;
  balanceDue?: number | null;
  customerType?: string | null;
}

/**
 * Builds the WhatsApp follow-up message for a customer aligned with their current CRM status.
 *
 * When a CRM status is supplied (e.g. `order_completed`, `installation_team_working`,
 * `artwork_team_working`, `order_placed`, `payment_pending`), the follow-up message
 * continues naturally on the same lines as that status rather than defaulting to a
 * pre-order quotation confirmation prompt.
 */
export function buildCustomerFollowupWhatsappMessage(
  options: BuildCustomerFollowupWhatsappOptions,
): string {
  const greetingName = options.contactPerson?.trim() || options.customerName?.trim() || "";
  const greeting = greetingName ? `Hi ${greetingName},` : "Hello,";

  const orderTag = options.orderNo ? ` (Order/Quote #${options.orderNo})` : "";
  const contextLine = options.orderNo
    ? `Following up regarding your natural stone requirement (Order/Quote #${options.orderNo}) with Stone Tech.`
    : `Following up regarding your natural stone requirement with Stone Tech.`;

  const hasExactBalance = typeof options.balanceDue === "number" && options.balanceDue > 0;
  const remainingAmountPhrase = hasExactBalance
    ? `remaining payment of ₹${options.balanceDue!.toLocaleString("en-IN")}`
    : "any remaining payment";
  const pendingAmountPhrase = hasExactBalance
    ? `pending payment of ₹${options.balanceDue!.toLocaleString("en-IN")}`
    : "pending payment";

  const isPreOrderFieldSales =
    options.customerType === "field_sales" &&
    !options.orderNo &&
    (!options.status ||
      options.status === "followup_pending" ||
      options.status === "awaiting_reply" ||
      options.status === "active_responsive" ||
      options.status === "regular_future_requirement");

  let bodyParagraphs: string[];
  if (isPreOrderFieldSales) {
    bodyParagraphs = [
      "Hope you are doing well.",
      "We visited your site recently and are involved in stone work. We had a conversation at your site and shared our Stone Tech catalogue with you.",
      "Kindly update us if you have any requirement or would like samples, pricing, or a detailed estimate for your project.",
      "Looking forward to hearing from you.",
    ];
  } else {
    switch (options.status) {
      case "order_completed":
        bodyParagraphs = [
          `Hope you are enjoying your completed stone work${orderTag} by Stone Tech!`,
          "Following up to hear your valuable feedback on our craftsmanship, finishing, and overall installation experience.",
          `Also, this is a gentle reminder to kindly arrange the settlement of ${remainingAmountPhrase} at your convenience. Please let us know if you need our bank account details or UPI QR code.`,
          "Thank you once again for choosing Stone Tech!",
        ];
        break;
      case "installation_team_working":
        bodyParagraphs = [
          "Hope you are doing well.",
          `Following up regarding the ongoing site installation work${orderTag} by our Stone Tech team. Kindly share how the work is progressing on site or let us know if any coordination is needed from our end.`,
          "Looking forward to hearing from you.",
        ];
        break;
      case "artwork_team_working":
        bodyParagraphs = [
          "Hope you are doing well.",
          `Following up regarding your stone artwork and fabrication work${orderTag}, which is currently underway with our Stone Tech workshop team. Please let us know if you would like a progress update or have any inputs to share.`,
          "Looking forward to hearing from you.",
        ];
        break;
      case "order_placed":
        bodyParagraphs = [
          "Hope you are doing well.",
          `Thank you once again for confirming your order${orderTag} with Stone Tech. We are following up regarding production/dispatch coordination and site readiness — please let us know if there are any schedule updates.`,
          "Looking forward to hearing from you.",
        ];
        break;
      case "payment_pending":
        bodyParagraphs = [
          "Hope you are doing well.",
          `Following up gently regarding the ${pendingAmountPhrase}${orderTag} with Stone Tech as discussed. Kindly arrange the transfer or share confirmation once processed.`,
          "Please let us know if you need our bank account details or UPI QR code again.",
        ];
        break;
      case "order_cancelled_delay":
        bodyParagraphs = [
          "Hope you are doing well.",
          `Checking in regarding your stone project${orderTag} which was paused due to delays. Whenever your site schedule is ready to resume, please let us know and our team will be glad to assist.`,
          "Looking forward to hearing from you.",
        ];
        break;
      case "order_cancelled_change_of_plans":
        bodyParagraphs = [
          "Hope you are doing well.",
          "Just checking in from Stone Tech — whenever your stone requirements or project plans realign for current or upcoming spaces, we would be happy to assist.",
          "Looking forward to staying connected.",
        ];
        break;
      case "regular_future_requirement":
        bodyParagraphs = [
          "Hope you are doing well.",
          "Checking in from Stone Tech to see if you have any upcoming natural stone, cladding, or architectural carving requirements we can assist you with.",
          "Looking forward to collaborating with you.",
        ];
        break;
      case "inactive_no_response":
      case "dormant":
        bodyParagraphs = [
          "Hope you are doing well.",
          `Checking back in regarding your natural stone requirement${orderTag} with Stone Tech. Whenever convenient, please let us know if you would like us to revisit or assist with anything.`,
          "Looking forward to hearing from you.",
        ];
        break;
      case "awaiting_reply":
      case "followup_pending":
      case "active_responsive":
      case "do_not_contact":
      default:
        bodyParagraphs = [
          "Hope you are doing well.",
          `${contextLine} Kindly update us on the status, or please let us know if you need any assistance or are unable to finalise so we can assist you.`,
          "Looking forward to hearing from you.",
        ];
        break;
    }
  }

  const salespersonKey =
    options.salesperson === "raman" || options.salesperson === "rishi"
      ? (options.salesperson as CustomerSalespersonKey)
      : null;
  const salespersonConfig = salespersonKey ? CUSTOMER_SALESPEOPLE[salespersonKey] : null;
  const signatureName =
    salespersonConfig?.label ||
    (typeof options.salesperson === "string" && options.salesperson.trim()
      ? options.salesperson.trim()
      : null);

  const signature = signatureName
    ? `Regards,\n${signatureName}\nStone Tech`
    : `Regards,\nStone Tech`;

  const lines: string[] = [greeting];
  for (const para of bodyParagraphs) {
    lines.push("", para);
  }
  lines.push("", signature);
  return lines.join("\n");
}

export interface CustomerPaymentReminderInfo {
  hasReminder: boolean;
  promisedDate: string | null;
  promisedAmount: number | null;
  flagDays: number;
  isFlaggedActive: boolean;
  isOverdue: boolean;
  daysRemaining: number;
  urgency: "upcoming" | "flagged_2days" | "due_today" | "overdue";
  badgeLabel: string;
  notes?: string | null;
}

const EMPTY_PAYMENT_REMINDER: CustomerPaymentReminderInfo = {
  hasReminder: false,
  promisedDate: null,
  promisedAmount: null,
  flagDays: 2,
  isFlaggedActive: false,
  isOverdue: false,
  daysRemaining: 0,
  urgency: "upcoming",
  badgeLabel: "",
  notes: null,
};

/**
 * Calculates payment reminder flag state for a customer.
 *
 * Business rule:
 * Customer agreed/promised to pay on a given date.
 * The software flags the staff to ask for payment starting 2 days prior to the payment date,
 * on the payment date itself, and alerts if overdue.
 */
export function getCustomerPaymentReminderInfo(
  customer?: {
    workflow_state?: unknown;
    external_ref?: unknown;
  } | null,
): CustomerPaymentReminderInfo {
  if (!customer) return EMPTY_PAYMENT_REMINDER;
  const crm = getCustomerCrmState(customer);
  if (!crm.payment_promised_date || crm.payment_reminder_completed_at) {
    return EMPTY_PAYMENT_REMINDER;
  }

  const promisedDateStr = crm.payment_promised_date;
  const targetDateOnly = new Date(promisedDateStr);
  if (isNaN(targetDateOnly.getTime())) return EMPTY_PAYMENT_REMINDER;

  targetDateOnly.setHours(0, 0, 0, 0);

  const flagDays =
    typeof crm.payment_reminder_flag_days === "number" && crm.payment_reminder_flag_days >= 0
      ? crm.payment_reminder_flag_days
      : 2;

  const now = new Date();
  const nowDateOnly = new Date(now.getFullYear(), now.getMonth(), now.getDate());

  const diffMs = targetDateOnly.getTime() - nowDateOnly.getTime();
  const diffDays = Math.round(diffMs / (1000 * 60 * 60 * 24));

  const isOverdue = diffDays < 0;
  // Flagged active if within flagDays (e.g. 2 days before payment date) or overdue
  const isFlaggedActive = diffDays <= flagDays;

  let urgency: CustomerPaymentReminderInfo["urgency"] = "upcoming";
  let badgeLabel = `Pay in ${diffDays}d`;

  if (isOverdue) {
    urgency = "overdue";
    badgeLabel = `Pay Overdue ${Math.abs(diffDays)}d`;
  } else if (diffDays === 0) {
    urgency = "due_today";
    badgeLabel = "Pay Due Today";
  } else if (isFlaggedActive) {
    urgency = "flagged_2days";
    badgeLabel = `Pay Due in ${diffDays}d`;
  }

  return {
    hasReminder: true,
    promisedDate: promisedDateStr,
    promisedAmount:
      typeof crm.payment_promised_amount === "number" ? crm.payment_promised_amount : null,
    flagDays,
    isFlaggedActive,
    isOverdue,
    daysRemaining: diffDays,
    urgency,
    badgeLabel,
    notes: crm.payment_reminder_notes || null,
  };
}

export interface BuildCustomerPaymentReminderWhatsappOptions {
  customerName?: string | null;
  contactPerson?: string | null;
  companyName?: string | null;
  salesperson?: CustomerSalespersonKey | string | null;
  orderNo?: string | null;
  amount?: number | null;
  promisedAmount?: number | null;
  promisedDate?: string | null;
}

/**
 * Builds a polite, professional payment reminder message for WhatsApp.
 */
export function buildCustomerPaymentReminderWhatsappMessage(
  options: BuildCustomerPaymentReminderWhatsappOptions,
): string {
  const greetingName = options.contactPerson?.trim() || options.customerName?.trim() || "";
  const greeting = greetingName ? `Hi ${greetingName},` : "Hello,";

  const dateFormatted = options.promisedDate
    ? new Date(options.promisedDate).toLocaleDateString("en-IN", {
        weekday: "short",
        day: "numeric",
        month: "short",
      })
    : "today";

  const effAmount = options.promisedAmount ?? options.amount ?? null;
  const amountStr =
    effAmount && effAmount > 0
      ? `gentle reminder regarding the payment of ₹${effAmount.toLocaleString("en-IN")}`
      : `gentle reminder regarding your pending payment`;

  const orderLine = options.orderNo ? ` for Order #${options.orderNo}` : "";

  const salespersonKey =
    options.salesperson === "raman" || options.salesperson === "rishi"
      ? (options.salesperson as CustomerSalespersonKey)
      : null;
  const salespersonConfig = salespersonKey ? CUSTOMER_SALESPEOPLE[salespersonKey] : null;
  const signatureName =
    salespersonConfig?.label ||
    (typeof options.salesperson === "string" && options.salesperson.trim()
      ? options.salesperson.trim()
      : null);

  const signature = signatureName
    ? `Warm regards,\n${signatureName}\nStone Tech`
    : `Warm regards,\nAccounts & Sales Team\nStone Tech`;

  return [
    greeting,
    "",
    "Hope you are doing well!",
    "",
    `This is a ${amountStr}${orderLine} with Stone Tech, as discussed for ${dateFormatted}.`,
    "",
    "Kindly arrange the transfer or let us know once initiated so our accounts team can confirm the receipt.",
    "",
    "If you need our bank account details or UPI QR code again, please let us know.",
    "",
    signature,
  ].join("\n");
}

export interface BuildCustomerStatusWhatsappOptions {
  customerName?: string | null;
  contactPerson?: string | null;
  status: CustomerResponseStatus;
  salesperson?: CustomerSalespersonKey | string | null;
  companyName?: string | null;
  customNotes?: string | null;
  balanceDue?: number | null;
}

/**
 * Builds a tailored, polite, and professional WhatsApp status update message for a customer.
 */
export function buildCustomerStatusWhatsappMessage(
  options: BuildCustomerStatusWhatsappOptions,
): string {
  const greetingName = options.contactPerson?.trim() || options.customerName?.trim() || "";
  const greeting = greetingName ? `Hi ${greetingName},` : "Hello,";

  const statusConfig = CUSTOMER_RESPONSE_STATUS_CONFIG[options.status];
  const statusLabel = statusConfig?.label || "Status Updated";
  const hasExactBalance = typeof options.balanceDue === "number" && options.balanceDue > 0;
  const remainingPaymentNote = hasExactBalance
    ? `Additionally, kindly arrange the settlement of your remaining balance payment of ₹${options.balanceDue!.toLocaleString("en-IN")} at your convenience (please let us know if you need our bank details or UPI QR code).`
    : "Additionally, kindly arrange the settlement of any remaining balance payment at your convenience (please let us know if you need our bank details or UPI QR code).";
  const pendingPaymentNote = hasExactBalance
    ? `This is a gentle update regarding the pending payment of ₹${options.balanceDue!.toLocaleString("en-IN")} for your natural stone order with Stone Tech as discussed. Kindly arrange the transfer or share the confirmation once processed.`
    : "This is a gentle update regarding the pending payment for your natural stone order with Stone Tech as discussed. Kindly arrange the transfer or share the confirmation once processed.";

  let statusDetails = "";
  switch (options.status) {
    case "installation_team_working":
      statusDetails =
        "Our Installation Team is actively working on site for your project. Please feel free to reach out to us for any site coordination or queries.";
      break;
    case "artwork_team_working":
      statusDetails =
        "Our Artwork & Stone Fabrication Team is actively carving, detailing, and producing your stone requirement. Our master artisans are ensuring every detail meets high architectural standards.";
      break;
    case "order_placed":
      statusDetails =
        "Thank you for confirming your order with Stone Tech! Your order has been placed and handed over to our operations and production team. We will keep you updated as work proceeds.";
      break;
    case "order_completed":
      statusDetails =
        "We are delighted to share that your stone work/order has been successfully completed! Thank you for choosing Stone Tech — it has been a pleasure working on your project.\n\n" +
        "We would truly appreciate your valuable feedback on our craftsmanship, finishing, and overall work experience.\n\n" +
        remainingPaymentNote;
      break;
    case "payment_pending":
      statusDetails = pendingPaymentNote;
      break;
    case "active_responsive":
      statusDetails =
        "We are actively coordinating your natural stone requirements. Please let us know if you need any assistance, design revisions, or material specifications.";
      break;
    case "awaiting_reply":
      statusDetails =
        "We have shared the proposal/quotation for your natural stone requirements. Kindly review at your convenience and let us know your valuable thoughts or if you need any adjustments.";
      break;
    case "followup_pending":
      statusDetails =
        "We wanted to follow up on your natural stone requirements with Stone Tech. Please let us know how we can best assist you with samples, sizes, or estimates.";
      break;
    case "regular_future_requirement":
      statusDetails =
        "Thank you for connecting with Stone Tech. We have documented your requirements and look forward to collaborating with you on your upcoming projects.";
      break;
    case "order_cancelled_delay":
      statusDetails =
        "We note the current status regarding unexpected project delays. Please let us know whenever you are ready to resume work, and our team will be glad to assist.";
      break;
    case "order_cancelled_change_of_plans":
      statusDetails =
        "We note the change in your project plans. Please feel free to reach back out whenever your stone requirements realign.";
      break;
    case "inactive_no_response":
      statusDetails =
        "We tried reaching out regarding your stone requirement. Whenever you are free, please feel free to drop us a reply or call back so we can assist you.";
      break;
    case "do_not_contact":
      statusDetails =
        "Thank you for your time with Stone Tech. We have updated our records accordingly.";
      break;
    default:
      statusDetails =
        "We wanted to share an update regarding the progress of your natural stone requirement with Stone Tech.";
  }

  const salespersonKey =
    options.salesperson === "raman" || options.salesperson === "rishi"
      ? (options.salesperson as CustomerSalespersonKey)
      : null;
  const salespersonConfig = salespersonKey ? CUSTOMER_SALESPEOPLE[salespersonKey] : null;
  const signatureName =
    salespersonConfig?.label ||
    (typeof options.salesperson === "string" && options.salesperson.trim()
      ? options.salesperson.trim()
      : null);

  const signature = signatureName
    ? `Warm regards,\n${signatureName}\nStone Tech · Architectural Stone Atelier`
    : `Warm regards,\nStone Tech · Architectural Stone Atelier`;

  const lines = [
    greeting,
    "",
    "Greetings from Stone Tech!",
    "",
    `*Order / Project Status Update:* ${statusLabel}`,
    "",
    statusDetails,
  ];

  if (options.customNotes && options.customNotes.trim()) {
    lines.push("", `Note: ${options.customNotes.trim()}`);
  }

  lines.push("", signature);

  return lines.join("\n");
}

export interface CustomerStatusNotificationInfo {
  isNotified: boolean;
  needsNotification: boolean;
  status: CustomerResponseStatus;
  statusLabel: string;
  sentAt: string | null;
  sentStatusKey: string | null;
  statusUpdatedAt: string | null;
  message: string;
}

/**
 * Determines whether the customer is updated with the current CRM status via WhatsApp.
 *
 * If a status has been set or updated, but a WhatsApp notification has not been sent
 * for this specific status, it informs staff that "the customer is not updated with the current status".
 */
export function getCustomerStatusNotificationInfo(
  customer?: {
    is_active?: boolean;
    workflow_state?: unknown;
    external_ref?: unknown;
  } | null,
): CustomerStatusNotificationInfo {
  if (!customer) {
    return {
      isNotified: true,
      needsNotification: false,
      status: "active_responsive",
      statusLabel: "Active · Responding",
      sentAt: null,
      sentStatusKey: null,
      statusUpdatedAt: null,
      message: "Customer status is current.",
    };
  }

  const crm = getCustomerCrmState(customer);
  const currentStatus = getCustomerResponseStatus(customer);
  const config = CUSTOMER_RESPONSE_STATUS_CONFIG[currentStatus];
  const statusLabel = config?.label || currentStatus;

  // A customer has been notified if status_whatsapp_sent is true
  // and status_whatsapp_status_key matches currentStatus.
  const isSent =
    crm.status_whatsapp_sent === true && crm.status_whatsapp_status_key === currentStatus;

  // Only active in-flight operational milestones (where production, carving, or site work is actively underway)
  // trigger an active "customer not updated" warning prompt.
  // Completed orders/supplies (order_completed), dormant/unresponsive clients, cancelled orders,
  // payment-pending reminders, and general responsive accounts NEVER require a notification warning or nag.
  const isOperationalMilestone =
    currentStatus === "installation_team_working" ||
    currentStatus === "artwork_team_working" ||
    currentStatus === "order_placed";

  const needsNotification = isOperationalMilestone && !isSent;

  return {
    isNotified: isSent,
    needsNotification,
    status: currentStatus,
    statusLabel,
    sentAt:
      isSent && typeof crm.status_whatsapp_sent_at === "string"
        ? crm.status_whatsapp_sent_at
        : null,
    sentStatusKey:
      isSent && typeof crm.status_whatsapp_status_key === "string"
        ? crm.status_whatsapp_status_key
        : null,
    statusUpdatedAt: typeof crm.status_updated_at === "string" ? crm.status_updated_at : null,
    message: needsNotification
      ? "The customer is not updated with the current status"
      : isSent
        ? `Customer notified via WhatsApp on ${new Date(
            crm.status_whatsapp_sent_at as string,
          ).toLocaleDateString("en-IN")}`
        : "Customer status is active",
  };
}

const CRM_STATUS_LOCALIZED: Record<
  CustomerResponseStatus,
  { hi: string; gu: string; hiShort: string; guShort: string }
> = {
  active_responsive: {
    hi: "सक्रिय · उत्तरदायी",
    gu: "સક્રિય · પ્રતિસાદી",
    hiShort: "उत्तरदायी",
    guShort: "પ્રતિસાદી",
  },
  payment_pending: {
    hi: "भुगतान देय · प्रतिश्रुत तिथि",
    gu: "ચુકવણી બાકી · વચનબદ્ધ તારીખ",
    hiShort: "भुगतान देय",
    guShort: "ચુકવણી બાકી",
  },
  order_placed: {
    hi: "ऑर्डर दर्ज",
    gu: "ઓર્ડર નોંધાયો",
    hiShort: "ऑर्डर दर्ज",
    guShort: "ઓર્ડર નોંધાયો",
  },
  installation_team_working: {
    hi: "इंस्टॉलेशन टीम कार्यरत",
    gu: "ઇન્સ્ટોલેશન ટીમ કાર્યરત",
    hiShort: "इंस्टॉलेशन टीम",
    guShort: "ઇન્સ્ટોલેશન ટીમ",
  },
  artwork_team_working: {
    hi: "आर्टवर्क टीम कार्यरत",
    gu: "આર્ટવર્ક ટીમ કાર્યરત",
    hiShort: "आर्टवर्क टीम",
    guShort: "આર્ટવર્ક ટીમ",
  },
  order_completed: {
    hi: "ऑर्डर पूर्ण",
    gu: "ઓર્ડર પૂર્ણ",
    hiShort: "पूर्ण",
    guShort: "પૂર્ણ",
  },
  order_cancelled_delay: {
    hi: "रद्द (देरी)",
    gu: "રદ (વિલંબ)",
    hiShort: "रद्द (देरी)",
    guShort: "રદ (વિલંબ)",
  },
  order_cancelled_change_of_plans: {
    hi: "रद्द (योजना परिवर्तन)",
    gu: "રદ (પ્લાન ફેરફાર)",
    hiShort: "रद्द - योजना",
    guShort: "રદ - પ્લાન",
  },
  regular_future_requirement: {
    hi: "नियमित भविष्य की आवश्यकता",
    gu: "નિયમિત ભવિષ્યની જરૂરિયાત",
    hiShort: "भविष्य मांग",
    guShort: "ભવિષ્ય જરૂરિયાત",
  },
  followup_pending: {
    hi: "फॉलो-अप लंबित",
    gu: "ફોલો-અપ બાકી",
    hiShort: "फॉलो-अप",
    guShort: "ફોલો-અપ",
  },
  awaiting_reply: {
    hi: "ग्राहक उत्तर की प्रतीक्षा",
    gu: "ગ્રાહક પ્રતિસાદની રાહ",
    hiShort: "उत्तर की प्रतीक्षा",
    guShort: "પ્રતિસાદની રાહ",
  },
  inactive_no_response: {
    hi: "निष्क्रिय · कोई उत्तर नहीं",
    gu: "નિષ્ક્રિય · કોઈ પ્રતિસાદ નથી",
    hiShort: "कोई उत्तर नहीं",
    guShort: "કોઈ પ્રતિસાદ નથી",
  },
  do_not_contact: {
    hi: "बंद · कोई संपर्क नहीं",
    gu: "બંધ · કોઈ સંપર્ક નહીં",
    hiShort: "बंद",
    guShort: "બંધ",
  },
  dormant: {
    hi: "डॉर्मेंट · अनुत्तरदायी",
    gu: "ડોર્મન્ટ · બિનપ્રતિસાદી",
    hiShort: "डॉर्मेंट",
    guShort: "ડોર્મન્ટ",
  },
};

export function getCustomerResponseStatusLabel(
  status: CustomerResponseStatus,
  lang: string = "en",
  short = false,
): string {
  const cfg = CUSTOMER_RESPONSE_STATUS_CONFIG[status];
  const base = short ? cfg?.shortLabel || cfg?.label || status : cfg?.label || status;
  if (lang.startsWith("en")) return base;

  const loc = CRM_STATUS_LOCALIZED[status];
  if (!loc) return base;
  if (lang.startsWith("hi")) return short ? loc.hiShort : loc.hi;
  if (lang.startsWith("gu")) return short ? loc.guShort : loc.gu;
  return base;
}

/** Extract full follow-up tally, channels, and responsive status */
export function getCustomerFollowupStats(customer: {
  workflow_state?: unknown;
  external_ref?: unknown;
}): {
  callCount: number;
  whatsappCount: number;
  totalFollowups: number;
  lastContactedAt: string | null;
  lastChannel: "whatsapp" | "call" | null;
  isUnresponsive: boolean;
} {
  const crm = getCustomerCrmState(customer);
  const callCount = Number(crm.call_count ?? 0);
  const whatsappCount = Number(crm.whatsapp_count ?? 0);
  const totalFollowups = Math.max(Number(crm.followup_count ?? 0), callCount + whatsappCount);
  const lastContactedAt =
    (crm.last_contacted_at as string) ||
    (crm.last_whatsapp_at as string) ||
    (crm.last_call_at as string) ||
    null;
  const lastChannel =
    (crm.last_contacted_channel as "whatsapp" | "call" | null) ||
    (crm.last_whatsapp_at && (!crm.last_call_at || crm.last_whatsapp_at >= crm.last_call_at)
      ? "whatsapp"
      : crm.last_call_at
        ? "call"
        : null);

  const status = crm.response_status;
  const isConverted =
    status === "order_placed" ||
    status === "order_completed" ||
    status === "installation_team_working" ||
    status === "artwork_team_working";
  const isUnresponsive = totalFollowups >= 2 && !isConverted && status !== "dormant";

  return {
    callCount,
    whatsappCount,
    totalFollowups,
    lastContactedAt,
    lastChannel,
    isUnresponsive,
  };
}

/** Formats a timestamp into human relative string ("Just now", "5m ago", "Today 4:12 PM", "Yesterday", "3d ago") */
export function formatRelativeContactTime(isoDate?: string | null, _lang: string = "en"): string {
  if (!isoDate) return "";
  const d = new Date(isoDate);
  const now = Date.now();
  const diffMs = now - d.getTime();
  if (diffMs < 0 || diffMs < 60_000) return "Just now";
  const diffMins = Math.floor(diffMs / 60_000);
  if (diffMins < 60) return `${diffMins}m ago`;
  const diffHours = Math.floor(diffMins / 60);
  if (diffHours < 24 && d.getDate() === new Date().getDate()) {
    return d.toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit", hour12: true });
  }
  if (diffHours < 48) return "Yesterday";
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays < 7) return `${diffDays}d ago`;
  return d.toLocaleDateString("en-IN", { day: "numeric", month: "short" });
}
