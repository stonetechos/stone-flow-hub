/**
 * Stone Tech OS (STOS) — Quotation Terms & Conditions Engine
 *
 * Implements standard, polished terms & conditions for:
 * 1. Supply Only (7 terms)
 * 2. Supply + Installation (9 terms)
 *
 * Dynamic Business Rules:
 * - Delivery Timeline: Dynamic input via Number of Days OR "On or Before Date".
 * - Payment Terms:
 *   - If Total Amount < ₹50,000: 100% Advance Payment.
 *   - If Total Amount >= ₹50,000 and Supply Only: 80% Advance Token + 20% on Delivery/Prior to Dispatch.
 *   - If Total Amount >= ₹50,000 and Supply + Installation: 50% Advance Token + 30% on Delivery + 20% upon Installation Completion.
 * - Natural Stone Characteristics & Material Evolution clauses.
 * - Non-returnable goods clause.
 * - Local transportation conveyance clause.
 * - Scaffolding & Wall Surface Undulations clauses (for Supply + Installation).
 * - Exclusive Ahmedabad Jurisdiction.
 */

export type DealScope = "supply_only" | "supply_and_installation";
export type DeliveryTimelineMode = "days" | "date";

export const ADVANCE_PAYMENT_THRESHOLD_INR = 50000;
export const EARLY_PAYMENT_DISCOUNT_DISCLAIMER =
  "✨ Special Website Prepayment Privilege Offer: Pre-make 100% advance payment upon quotation approval to avail a 5% instant discount, plus receive a Complimentary Certified Sacred 3D Shree Yantra (Worth ₹14,999) on natural stone product orders of ₹1 Lakh or above (excludes site installation and chemicals/adhesives).*";
export const CASH_DEAL_GST_TERMS_CLAUSE =
  "Taxes: GST will be applicable once the invoice is processed.";

export interface MuralPaymentScheduleOptions {
  advancePct?: number;
  milestonePct?: number;
  milestoneDays?: number | null;
  completionPct?: number;
}

export interface QuoteTermsOptions {
  dealScope?: DealScope;
  totalAmount?: number;
  timelineMode?: DeliveryTimelineMode;
  timelineDays?: number | string;
  deliveryDate?: string;
  customTimelineText?: string;
  clientProvidedSlab?: boolean;
  includePrepaymentOffer?: boolean;
  isCashDeal?: boolean;
  isWallMural?: boolean;
  muralPaymentSchedule?: MuralPaymentScheduleOptions;
}

/** Formats a date string (YYYY-MM-DD or readable) into Indian standard "DD MMM YYYY". */
export function formatTimelineDate(dateStr: string): string {
  if (!dateStr || !dateStr.trim()) return "";
  const trimmed = dateStr.trim();
  // If in YYYY-MM-DD format
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(trimmed);
  if (match) {
    const [, year, month, day] = match;
    const months = [
      "Jan",
      "Feb",
      "Mar",
      "Apr",
      "May",
      "Jun",
      "Jul",
      "Aug",
      "Sep",
      "Oct",
      "Nov",
      "Dec",
    ];
    const monthName = months[parseInt(month, 10) - 1] || month;
    return `${parseInt(day, 10)} ${monthName} ${year}`;
  }
  return trimmed;
}

/** Builds the delivery timeline term text. */
export function buildDeliveryTimelineTerm(
  mode: DeliveryTimelineMode = "days",
  options: {
    timelineDays?: number | string;
    deliveryDate?: string;
    customTimelineText?: string;
  } = {},
): string {
  if (options.customTimelineText && options.customTimelineText.trim()) {
    const text = options.customTimelineText.trim();
    if (/days|date|before|timeline/i.test(text)) {
      return `The time duration to deliver and dispatch the product is ${text}.`;
    }
    return `The time duration to deliver and dispatch the product is ${text} days.`;
  }

  if (mode === "date" && options.deliveryDate && options.deliveryDate.trim()) {
    const formatted = formatTimelineDate(options.deliveryDate);
    return `The product delivery and dispatch will be completed on or before ${formatted}, subject to site readiness and advance payment clearance.`;
  }

  const rawDays = options.timelineDays !== undefined ? String(options.timelineDays).trim() : "";
  if (rawDays) {
    // If the user already wrote "15 days" or "10-15 working days"
    const daysStr = rawDays.toLowerCase().includes("day") ? rawDays : `${rawDays} days`;
    return `The time duration to deliver and dispatch the product is ${daysStr} from the date of design confirmation and advance payment clearance.`;
  }

  return `The estimated delivery and dispatch timeline will be communicated upon order confirmation and advance payment clearance.`;
}

/**
 * Calculates half of the total timeline (rounded-off to nearest whole day).
 * Supports single numbers ("15", 21) or ranges ("15-20 working days" -> avg 17.5 -> half 9).
 */
export function calculateHalfTimelineDays(timelineDays?: number | string): number | null {
  if (timelineDays === undefined || timelineDays === null) return null;
  const raw = String(timelineDays).trim();
  if (!raw) return null;
  const matches = raw.match(/\d+(?:\.\d+)?/g);
  if (!matches || matches.length === 0) return null;
  const nums = matches.map(Number).filter((n) => isFinite(n) && n > 0);
  if (nums.length === 0) return null;
  const totalDays = nums.length >= 2 ? (nums[0] + nums[1]) / 2 : nums[0];
  return Math.max(1, Math.round(totalDays / 2));
}

/** Builds the wall mural payment terms text (default 40% advance, 30% mid-timeline, 30% on completion). */
export function buildWallMuralPaymentTermsTerm(
  options: {
    timelineDays?: number | string;
    advancePct?: number;
    milestonePct?: number;
    milestoneDays?: number | null;
    completionPct?: number;
    includePrepaymentOffer?: boolean;
  } = {},
): string {
  const adv = options.advancePct ?? 40;
  const mid = options.milestonePct ?? 30;
  const comp = options.completionPct ?? 30;
  const halfDays =
    options.milestoneDays !== undefined &&
    options.milestoneDays !== null &&
    isFinite(options.milestoneDays) &&
    options.milestoneDays > 0
      ? Math.round(options.milestoneDays)
      : calculateHalfTimelineDays(options.timelineDays);
  const daysPhrase = halfDays ? `${halfDays} days` : "half of the total timeline days";
  const offerClause =
    options.includePrepaymentOffer !== false ? `\n   • ${EARLY_PAYMENT_DISCOUNT_DISCLAIMER}` : "";

  return `The payment terms are ${adv}% as advance, ${mid}% in the next ${daysPhrase}, and the remaining ${comp}% on completion of work.${offerClause}`;
}

/** Builds the payment terms term text based on total amount and deal scope. */
export function buildPaymentTermsTerm(
  dealScope: DealScope = "supply_only",
  totalAmount: number = 0,
  includePrepaymentOffer: boolean = true,
  muralOptions?: {
    isWallMural?: boolean;
    timelineDays?: number | string;
    advancePct?: number;
    milestonePct?: number;
    milestoneDays?: number | null;
    completionPct?: number;
  },
): string {
  if (muralOptions?.isWallMural) {
    return buildWallMuralPaymentTermsTerm({
      timelineDays: muralOptions.timelineDays,
      advancePct: muralOptions.advancePct,
      milestonePct: muralOptions.milestonePct,
      milestoneDays: muralOptions.milestoneDays,
      completionPct: muralOptions.completionPct,
      includePrepaymentOffer,
    });
  }

  const isUnderFiftyThousand = totalAmount > 0 && totalAmount < ADVANCE_PAYMENT_THRESHOLD_INR;
  const offerClause = includePrepaymentOffer ? `\n   • ${EARLY_PAYMENT_DISCOUNT_DISCLAIMER}` : "";

  if (isUnderFiftyThousand) {
    return `The payment terms are: 100% payment is mandatory for placing the order prior to material procurement and dispatch (applicable for complete order value under ₹50,000).${offerClause}`;
  }

  if (dealScope === "supply_and_installation") {
    return `The payment terms are 50% advance token upon order booking, 30% on delivery of the material at site, and the remaining 20% balance payment to be provided upon completion of installation.${offerClause}`;
  }

  // Supply only
  return `The payment terms are 80% advance token upon order booking, and the remaining 20% balance payment has to be provided once the material gets delivered / prior to dispatch.${offerClause}`;
}

/** Builds the priority breakage liability disclaimer term when stone slab is provided by the client. */
export function buildClientProvidedSlabBreakageTerm(): string {
  return `Priority Condition — Client-Supplied Stone / Slab Breakage Disclaimer: As the base stone slab / material is provided directly by the client, Stone Tech undertakes CNC job work, carving, handling, and transportation strictly at the client's own risk. Stone Tech holds no responsibility or financial liability for any damage, cracking, fracturing, or breakage of the slab during CNC job work, carving, handling, fabrication, or transit if the natural stone exhibits inherent brittleness, internal fissures, structural weakness, or easily crackable characteristics.`;
}

/** Generates the complete list of polished terms and conditions as individual strings. */
export function getQuoteTermsList(options: QuoteTermsOptions = {}): string[] {
  const scope: DealScope = options.dealScope || "supply_only";
  const total = Number(options.totalAmount) || 0;
  const mode: DeliveryTimelineMode =
    options.timelineMode || (options.deliveryDate ? "date" : "days");

  const deliveryTerm = buildDeliveryTimelineTerm(mode, {
    timelineDays: options.timelineDays,
    deliveryDate: options.deliveryDate,
    customTimelineText: options.customTimelineText,
  });

  const paymentTerm = buildPaymentTermsTerm(scope, total, options.includePrepaymentOffer ?? true, {
    isWallMural: options.isWallMural,
    timelineDays: options.timelineDays,
    ...options.muralPaymentSchedule,
  });

  const rawTerms: string[] = [];

  // Priority condition #1 when client provides stone slab
  if (options.clientProvidedSlab) {
    rawTerms.push(buildClientProvidedSlabBreakageTerm());
  }

  rawTerms.push(
    `Delivery Timeline: ${deliveryTerm}`,
    `Payment Terms: ${paymentTerm}`,
    `Natural Variation: This is a natural stone product; variation in color, veining, tonal shade, and surface texture is an inherent characteristic and consistency cannot be guaranteed.`,
    `Material Evolution: Natural stone has the intrinsic tendency to show its geological character, oxidation, or natural tonal patina after days or months post-installation, which cannot be predicted despite technical expertise.`,
    `Non-Returnable: Material once sold, custom fabricated, cut, or dispatched will not be taken back, exchanged, or cancelled under any circumstances.`,
    `Transportation & Freight: Local transportation, freight, and unloading, if not explicitly itemized in this quotation, will be charged extra at actuals and conveyed during dispatch.`,
  );

  if (options.isCashDeal) {
    rawTerms.push(CASH_DEAL_GST_TERMS_CLAUSE);
  }

  if (scope === "supply_and_installation") {
    rawTerms.push(
      `Scaffolding & Site Facilities: Necessary scaffolding, H-frames, electricity, water, and secure material storage at the site must be provided by the client.`,
      `Site & Surface Readiness: The workable surface must be verified by the client prior to initiation of installation; Stone Tech will not be held responsible for substrate defects, wall undulations, or existing structural alignment flaws on the workable wall.`,
      `Jurisdiction: Any dispute arising out of or related to this quotation is strictly subject to Ahmedabad Jurisdiction.`,
    );
  } else {
    rawTerms.push(
      `Jurisdiction: Any dispute arising out of or related to this quotation is strictly subject to Ahmedabad Jurisdiction.`,
    );
  }

  return rawTerms.map((term, idx) => `${idx + 1}. ${term}`);
}

/** Generates the full formatted Terms & Conditions string for storing in `quotes.terms` or appending to PDF/WhatsApp. */
export function generateQuoteTerms(options: QuoteTermsOptions = {}): string {
  return getQuoteTermsList(options).join("\n\n");
}

/** Helper to detect deal scope from line items. */
export function detectDealScopeFromItems(
  items: Array<{ fulfilment?: string | null; description?: string }>,
): DealScope {
  const hasInstall = items.some((it) => {
    if (it.fulfilment === "supply_and_installation") return true;
    const desc = (it.description || "").toLowerCase();
    return (
      desc.includes("installation") ||
      desc.includes("fixing") ||
      desc.includes("labour") ||
      desc.includes("fitting")
    );
  });
  return hasInstall ? "supply_and_installation" : "supply_only";
}

/** Helper to detect if a quotation involves client-provided stone / slab from items, worksheet metadata, or terms. */
export function detectClientProvidedSlabFromItems(
  items?: Array<{
    description?: string | null;
    notes?: string | null;
    unit_price?: number | string | null;
  }>,
  worksheet?: unknown,
  terms?: string | null,
): boolean {
  // Check worksheet metadata if available
  if (worksheet && typeof worksheet === "object") {
    const ws = worksheet as Record<string, unknown>;
    const slab = ws.slab as Record<string, unknown> | undefined;
    if (slab && typeof slab === "object" && slab.sourcing === "client_provided") return true;
    if (ws.baseStoneSourcing === "client_provided") return true;
    if (ws.clientProvidedSlab === true || ws.client_provided_slab === true) return true;
    const overlay = ws.overlay as Record<string, unknown> | undefined;
    if (overlay && typeof overlay === "object" && overlay.sourcing === "client_provided")
      return true;
  }

  // Check terms breakage disclaimer clause (set when Client-Provided Slab toggle is active)
  if (terms && hasClientBreakageDisclaimer(terms)) {
    return true;
  }

  // Check line items descriptions & notes
  if (Array.isArray(items)) {
    return items.some((it) => {
      const desc = `${it.description || ""} ${it.notes || ""}`.toLowerCase();
      const isClientProvided =
        desc.includes("provided by client") ||
        desc.includes("client-provided") ||
        desc.includes("client provided") ||
        desc.includes("client scope") ||
        desc.includes("supplied by client") ||
        desc.includes("client-supplied") ||
        desc.includes("client supplied") ||
        desc.includes("client slab") ||
        desc.includes("client's slab") ||
        desc.includes("customer slab") ||
        desc.includes("customer provided") ||
        desc.includes("party slab") ||
        desc.includes("material by client") ||
        desc.includes("stone by client");

      if (isClientProvided) return true;

      // In case description has "base stone" or "slab" and mentions client at ₹0 rate
      if (
        (desc.includes("base stone") || desc.includes("slab")) &&
        (Number(it.unit_price) === 0 || it.unit_price === "0") &&
        desc.includes("client")
      ) {
        return true;
      }
      return false;
    });
  }

  return false;
}

/** Detects whether a saved quotation record represents a Quote for Jobwork (client-supplied slabs). */
export function isJobworkQuoteRecord(
  quote?: {
    workflow_state?: unknown;
    wall_estimate?: unknown;
    terms?: string | null;
  } | null,
  items?: Array<{
    description?: string | null;
    notes?: string | null;
    unit_price?: number | string | null;
  }>,
): boolean {
  const wf = (quote?.workflow_state as Record<string, unknown> | null) ?? {};
  if (Boolean(wf.client_provided_slab) || Boolean(wf.is_jobwork)) return true;
  return detectClientProvidedSlabFromItems(items, quote?.wall_estimate, quote?.terms);
}

/** Checks whether a terms text already contains the client breakage disclaimer clause. */
export function hasClientBreakageDisclaimer(termsText?: string | null): boolean {
  if (!termsText) return false;
  const lower = termsText.toLowerCase();
  return (
    lower.includes("client-supplied stone") ||
    lower.includes("slab breakage disclaimer") ||
    lower.includes("breakage of the slab") ||
    lower.includes("brittle and easily crackable")
  );
}

/** Checks whether a terms text already contains the early payment discount disclaimer clause. */
export function hasEarlyPaymentDiscountDisclaimer(termsText?: string | null): boolean {
  if (!termsText) return false;
  const lower = termsText.toLowerCase();
  return (
    (lower.includes("100% payment") || lower.includes("100% advance")) &&
    (lower.includes("5% discount") ||
      lower.includes("5% instant discount") ||
      lower.includes("avail 5%"))
  );
}

/** Checks whether a terms text already contains the 100% mandatory payment clause for orders under ₹50,000. */
export function hasUnderFiftyThousandMandatoryPayment(termsText?: string | null): boolean {
  if (!termsText) return false;
  const lower = termsText.toLowerCase();
  return (
    lower.includes("100% payment is mandatory") ||
    lower.includes("100% payment is mendatory") ||
    lower.includes("100% advance payment is mandatory") ||
    lower.includes("100% advance payment required")
  );
}

/**
 * Replaces or inserts the Payment Terms clause in an existing terms string.
 */
export function updatePaymentTermInTerms(termsText: string, newPaymentTerm: string): string {
  if (!termsText || !termsText.trim()) return `Payment Terms: ${newPaymentTerm}`;
  const lines = termsText.split("\n\n");
  let replaced = false;

  const newLines = lines.map((line) => {
    const match = line.match(/^(\d+[.)]\s*)?Payment Terms:\s*/i);
    if (match) {
      replaced = true;
      const prefix = match[1] || "";
      return `${prefix}Payment Terms: ${newPaymentTerm}`;
    }
    return line;
  });

  if (!replaced) {
    // Insert after delivery timeline (usually pos 1 or 2)
    newLines.splice(1, 0, `Payment Terms: ${newPaymentTerm}`);
  }

  return newLines.join("\n\n");
}

/**
 * Ensures that existing quotation terms incorporate the special website prepayment privilege offer.
 * If terms are missing the offer, it is seamlessly appended under the Payment Terms clause.
 */
export function ensureTermsHaveEarlyPaymentOffer(termsText?: string | null): string {
  if (!termsText || !termsText.trim()) return "";
  if (hasEarlyPaymentDiscountDisclaimer(termsText)) return termsText;

  const lines = termsText.split("\n\n");
  let replaced = false;
  const newLines = lines.map((line) => {
    if (line.toLowerCase().includes("payment terms:") && !hasEarlyPaymentDiscountDisclaimer(line)) {
      replaced = true;
      return `${line}\n   • ${EARLY_PAYMENT_DISCOUNT_DISCLAIMER}`;
    }
    return line;
  });
  if (!replaced) {
    newLines.push(`• ${EARLY_PAYMENT_DISCOUNT_DISCLAIMER}`);
  }
  return newLines.join("\n\n");
}

/**
 * Strips the special website prepayment privilege offer from existing quotation terms.
 * Useful when users give custom discounts and wish to suppress further prepayment discounting.
 */
export function stripEarlyPaymentOffer(termsText?: string | null): string {
  if (!termsText || !termsText.trim()) return "";
  const lines = termsText.split("\n");
  const filtered = lines.filter((line) => {
    const lower = line.toLowerCase();
    if (
      lower.includes("shree yantra") &&
      (lower.includes("5%") ||
        lower.includes("pre-make") ||
        lower.includes("prepayment") ||
        lower.includes("discount"))
    ) {
      return false;
    }
    if (lower.includes("special website prepayment privilege offer")) {
      return false;
    }
    return true;
  });
  return filtered
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/** Checks whether a terms text already contains the cash deal GST clause. */
export function hasCashDealGstClause(termsText?: string | null): boolean {
  if (!termsText) return false;
  const lower = termsText.toLowerCase();
  return (
    lower.includes("gst will be applicable once the invoice is processed") ||
    lower.includes("gst will be applicable once invoice is processed") ||
    lower.includes("gst will be applicable once the tax invoice is processed") ||
    lower.includes("gst will be applicable upon invoice")
  );
}

/**
 * Ensures that quotation terms for a cash deal mention that GST will be applicable once invoice is processed.
 */
export function ensureTermsHaveCashDealGstClause(termsText?: string | null): string {
  if (!termsText || !termsText.trim()) {
    return `1. ${CASH_DEAL_GST_TERMS_CLAUSE}`;
  }
  if (hasCashDealGstClause(termsText)) return termsText;

  const trimmed = termsText.trim();
  const lines = trimmed.split(/\n\s*\n/);
  const count = lines.length;
  const lastMatch = lines[count - 1]?.match(/^(\d+)\.\s*/);
  if (lastMatch) {
    const nextNum = parseInt(lastMatch[1], 10) + 1;
    return `${trimmed}\n\n${nextNum}. ${CASH_DEAL_GST_TERMS_CLAUSE}`;
  }
  return `${trimmed}\n\n• ${CASH_DEAL_GST_TERMS_CLAUSE}`;
}

/**
 * Strips the cash deal GST clause from terms text (e.g. when switched to tax invoiced mode).
 */
export function stripCashDealGstClause(termsText?: string | null): string {
  if (!termsText || !termsText.trim()) return "";
  const lines = termsText.split(/\n\s*\n/);
  const filtered = lines.filter((line) => !hasCashDealGstClause(line));
  let num = 1;
  const renumbered = filtered.map((line) => {
    if (/^\d+\.\s*/.test(line)) {
      const updated = line.replace(/^\d+\.\s*/, `${num}. `);
      num++;
      return updated;
    }
    return line;
  });
  return renumbered.join("\n\n").trim();
}
