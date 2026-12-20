/**
 * Main Accounts Group — WhatsApp Chat Analyzer & Accounting Datasheet Parser
 *
 * Parses chronological WhatsApp group chat exports (iOS + Android formats),
 * matches attachments in sequence, extracts amounts (including Indian shortforms
 * like `50k`, `1.5L`, `1,25,000`, `5000/-`), detects payment direction, method,
 * and party names, and flags unknown parties as "Miscellaneous" for quick
 * registration as Vendor, Customer, or Installation Agency.
 */
import type { ReceiptMethod } from "@/lib/receipts/schema";
import type { VendorPaymentMethod } from "@/lib/vendor-payments/schema";
import type { ExtractedAttachment } from "./zip-extractor";
import { computeMessageFingerprint } from "./dedupe";

export type AccountEntryType =
  | "customer_receipt"
  | "vendor_payment"
  | "agency_payment"
  | "business_expense"
  | "customer_to_vendor"
  | "customer_to_agency"
  | "customer_to_misc";

export interface DirectoryEntity {
  id: string;
  name: string;
  code?: string | null;
  company?: string | null;
  phone?: string | null;
}

export interface ParsedAccountRow {
  id: string;
  fingerprint: string;
  seq: number;
  selected: boolean;
  isDuplicate?: boolean;
  entryDate: string; // YYYY-MM-DD
  rawTimestamp: string;
  sender: string;
  rawMessage: string;
  attachmentName?: string;
  attachmentMime?: string;
  attachmentUrl?: string;
  entryType: AccountEntryType;
  amount: number;
  method: ReceiptMethod;
  referenceNo: string;
  // Primary party (Customer for receipts/direct, Vendor/Agency for disbursals)
  customerId?: string;
  customerNameInput: string;
  // Recipient party (Vendor / Agency / Misc name for disbursals or Customer->Direct)
  vendorId?: string;
  agencyId?: string;
  recipientNameInput: string;
  isMiscellaneous: boolean;
  description: string;
  confidence: "high" | "medium" | "low";
  posted?: boolean;
  postError?: string;
  postedRef?: string;
}

const MONTH_NAMES: Record<string, string> = {
  jan: "01",
  feb: "02",
  mar: "03",
  apr: "04",
  may: "05",
  jun: "06",
  jul: "07",
  aug: "08",
  sep: "09",
  oct: "10",
  nov: "11",
  dec: "12",
};

/**
 * Normalizes WhatsApp export date (DD/MM/YY, DD/MM/YYYY, MM/DD/YY, etc.) to YYYY-MM-DD.
 * Indian WhatsApp exports predominantly use DD/MM/YY or DD/MM/YYYY.
 */
export function normalizeWhatsappDate(datePart: string): string {
  const clean = datePart.trim();
  const parts = clean.split(/[/.-]/);
  if (parts.length !== 3) return new Date().toISOString().slice(0, 10);

  const [p1, p2Raw, p3] = parts.map((s) => s.trim());
  let p2 = p2Raw;
  if (MONTH_NAMES[p2.toLowerCase().slice(0, 3)]) {
    p2 = MONTH_NAMES[p2.toLowerCase().slice(0, 3)];
  }
  let day = Number(p1);
  let month = Number(p2);
  let year = Number(p3);

  if (year < 100) year += 2000;
  // Swap if p2 > 12 (US MM/DD/YY export)
  if (month > 12 && day <= 12) {
    const tmp = day;
    day = month;
    month = tmp;
  }
  if (!Number.isFinite(day) || !Number.isFinite(month) || !Number.isFinite(year)) {
    return new Date().toISOString().slice(0, 10);
  }
  const mm = String(Math.max(1, Math.min(12, month))).padStart(2, "0");
  const dd = String(Math.max(1, Math.min(31, day))).padStart(2, "0");
  return `${year}-${mm}-${dd}`;
}

/**
 * Extracts monetary amount from Indian WhatsApp shorthand:
 * `1.5L`, `50k`, `₹1,25,000`, `Rs. 34500/-`, `34,500`, etc.
 */
export function extractAmountFromText(text: string): number {
  // Remove phone numbers (10+ contiguous digits) and dates before parsing amounts
  const scrubbed = text
    .replace(/\+?\d[\d\s-]{8,}\d/g, " ")
    .replace(/\b\d{1,2}[/.-]\d{1,2}[/.-]\d{2,4}\b/g, " ");

  // 1. Check lakh/lac notation: e.g. 1.5L, 2 lac, 1.25 lakh
  const lakhMatch = scrubbed.match(/\b(\d+(?:\.\d+)?)\s*(?:l|lac|lacs|lakh|lakhs)\b/i);
  if (lakhMatch) {
    return Math.round(Number(lakhMatch[1]) * 100_000);
  }

  // 2. Check thousand notation: e.g. 50k, 12.5k
  const kMatch = scrubbed.match(/\b(\d+(?:\.\d+)?)\s*k\b/i);
  if (kMatch) {
    return Math.round(Number(kMatch[1]) * 1_000);
  }

  // 3. Check explicit currency / number markers: ₹50,000 | Rs 5000 | 5000/- | 50,000
  const explicitMatches = Array.from(
    scrubbed.matchAll(/(?:₹|rs\.?|inr)?\s*(\d{1,3}(?:,\d{2,3})+|\d{3,8})(?:\.\d{1,2})?(?:\/-)?/gi),
  );
  let best = 0;
  for (const m of explicitMatches) {
    const rawNum = m[1].replace(/,/g, "");
    const val = Number(rawNum);
    if (Number.isFinite(val) && val >= 10 && val < 100_000_000) {
      if (val > best) best = val;
    }
  }
  return best;
}

/** Detects payment method from WhatsApp shorthand */
export function detectPaymentMethod(text: string): ReceiptMethod {
  const lower = text.toLowerCase();
  if (/\b(cash|roka|rokda|in\s*hand|by\s*hand)\b/.test(lower)) return "cash";
  if (
    /\b(raman|ramanbhai)\b/.test(lower) &&
    /\b(upi|gpay|paytm|phonepe|qr|personal)\b/.test(lower)
  ) {
    return "upi_raman";
  }
  if (
    /\b(rishi|rishibhai)\b/.test(lower) &&
    /\b(upi|gpay|paytm|phonepe|qr|personal)\b/.test(lower)
  ) {
    return "upi_rishi";
  }
  if (/\b(bob|current|bank\s*of\s*baroda)\b/.test(lower)) return "current_bob";
  if (/\b(neft)\b/.test(lower)) return "neft";
  if (/\b(rtgs)\b/.test(lower)) return "rtgs";
  if (/\b(imps)\b/.test(lower)) return "imps";
  if (/\b(chq|cheque|check)\b/.test(lower)) return "cheque";
  if (/\b(gpay|google\s*pay|phonepe|paytm|upi|qr|scanner)\b/.test(lower)) return "upi_stone_tech";
  if (/\b(bank|transfer|ac|a\/c)\b/.test(lower)) return "bank_transfer";
  return "cash";
}

export function toVendorMethod(method: ReceiptMethod): VendorPaymentMethod {
  if (method === "cash") return "cash";
  if (method === "cheque") return "cheque";
  if (method === "neft") return "neft";
  if (method === "rtgs") return "rtgs";
  if (method === "imps") return "imps";
  if (method === "bank_transfer" || method === "current_bob") return "bank_transfer";
  if (method.startsWith("upi")) return "upi_manual";
  return "other";
}

function normalizeNameForMatch(s: string): string {
  return s
    .toLowerCase()
    .replace(
      /\b(mr|mrs|ms|shri|bhai|ji|sir|madam|pvt|ltd|llp|enterprise|enterprises|traders|stone|stones|agency|contractor)\b/g,
      " ",
    )
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function fuzzyFindEntity(
  query: string,
  list: DirectoryEntity[],
): DirectoryEntity | undefined {
  const qNorm = normalizeNameForMatch(query);
  if (!qNorm || qNorm.length < 2) return undefined;

  const qTokens = qNorm.split(" ").filter((t) => t.length >= 2);
  let bestEntity: DirectoryEntity | undefined;
  let bestScore = 0;

  for (const item of list) {
    const candidates = [item.name, item.company ?? ""].filter(Boolean);
    for (const cand of candidates) {
      const cNorm = normalizeNameForMatch(cand);
      if (!cNorm) continue;
      if (cNorm === qNorm) return item;
      if (cNorm.includes(qNorm) || qNorm.includes(cNorm)) {
        const score =
          Math.min(qNorm.length, cNorm.length) / Math.max(qNorm.length, cNorm.length) + 0.35;
        if (score > bestScore) {
          bestScore = score;
          bestEntity = item;
        }
        continue;
      }
      if (qTokens.length > 0) {
        const cTokens = cNorm.split(" ");
        let hits = 0;
        for (const qt of qTokens) {
          if (cTokens.some((ct) => ct.includes(qt) || qt.includes(ct))) hits += 1;
        }
        const score = hits / Math.max(qTokens.length, cTokens.length);
        if (score >= 0.5 && score > bestScore) {
          bestScore = score;
          bestEntity = item;
        }
      }
    }
  }

  return bestScore >= 0.55 ? bestEntity : undefined;
}

function extractAttachmentFilename(body: string): string | undefined {
  const attachedMatch = body.match(/<attached:\s*([^>]+)>/i);
  if (attachedMatch) return attachedMatch[1].trim();
  const androidMatch = body.match(
    /([^\s<>]+\.(?:jpe?g|png|webp|pdf|mp4|opus|ogg|m4a))\s*\(file attached\)/i,
  );
  if (androidMatch) return androidMatch[1].trim();
  const standaloneMatch = body.match(
    /\b((?:IMG|VID|DOC|PTT|AUD|PHOTO)[-_][^\s<>]+\.(?:jpe?g|png|webp|pdf|mp4|opus|ogg|m4a))\b/i,
  );
  if (standaloneMatch) return standaloneMatch[1].trim();
  return undefined;
}

function extractReferenceNo(text: string): string {
  const utrMatch = text.match(/\b(?:utr|ref|txn|rrn|chq|cheque)[:\s#-]*([a-z0-9-]{4,24})/i);
  if (utrMatch) return utrMatch[1].trim();
  return "";
}

function cleanPartyFragment(raw: string): string {
  return raw
    .replace(
      /\b(rs\.?|inr|via|by|through|gpay|upi|cash|neft|rtgs|imps|bank|bob|transfer|cheque|chq|payment|paid|rcvd|recvd|received|recd|amount|amt|advance|adv|on|behalf|of|our|directly|direct)\b/gi,
      " ",
    )
    .replace(/₹\s*[\d,]+(?:\.\d+)?/g, " ")
    .replace(/\b\d+(?:\.\d+)?\s*(?:k|l|lac|lakh)\b/gi, " ")
    .replace(/\b\d{3,}\b/g, " ")
    .replace(/[^\w\s.&-]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Parses a WhatsApp group chat export text into editable Main Accounts datasheet rows,
 * matching attachments in chronological sequence and linking existing Customers, Vendors & Agencies.
 */
export function parseMainAccountsWhatsappChat(params: {
  rawText: string;
  attachments?: Map<string, ExtractedAttachment>;
  customers: DirectoryEntity[];
  vendors: DirectoryEntity[];
  agencies: DirectoryEntity[];
}): ParsedAccountRow[] {
  const { rawText, attachments, customers, vendors, agencies } = params;
  const lines = rawText.split(/\r?\n/);

  const iOSRegex =
    /^\[(\d{1,2}[/.-]\d{1,2}[/.-]\d{2,4}),?\s+(\d{1,2}:\d{2}(?::\d{2})?(?:\s*[AaPp][Mm])?)\]\s+([^:]+):\s+(.*)$/;
  const androidRegex =
    /^(\d{1,2}[/.-]\d{1,2}[/.-]\d{2,4}),?\s+(\d{1,2}:\d{2}(?::\d{2})?(?:\s*[AaPp][Mm])?)\s+-\s+([^:]+):\s+(.*)$/;

  const rawEntries: Array<{
    datePart: string;
    timePart: string;
    sender: string;
    textLines: string[];
  }> = [];

  for (const line of lines) {
    if (!line.trim()) continue;
    if (
      line.includes("Messages and calls are end-to-end encrypted") ||
      line.includes("changed the group") ||
      line.includes("created group") ||
      line.includes("added ") ||
      line.includes("left")
    ) {
      continue;
    }
    const m = line.match(iOSRegex) || line.match(androidRegex);
    if (m) {
      rawEntries.push({
        datePart: m[1],
        timePart: m[2],
        sender: m[3].trim(),
        textLines: [m[4]],
      });
    } else if (rawEntries.length > 0) {
      rawEntries[rawEntries.length - 1].textLines.push(line);
    }
  }

  const rows: ParsedAccountRow[] = [];

  for (let i = 0; i < rawEntries.length; i++) {
    const entry = rawEntries[i];
    const body = entry.textLines.join("\n").trim();
    if (!body) continue;

    const attachmentName = extractAttachmentFilename(body);
    const cleanedBody = body
      .replace(/<attached:\s*[^>]+>/gi, "")
      .replace(/[^\s<>]+\.(?:jpe?g|png|webp|pdf|mp4|opus|ogg|m4a)\s*\(file attached\)/gi, "")
      .replace(/<Media omitted>/gi, "")
      .trim();

    // If a message is purely an attachment with no text, merge it onto the immediately preceding or next row
    const amount = extractAmountFromText(cleanedBody);
    const hasPaymentIntent =
      amount > 0 ||
      /\b(rcvd|recvd|received|recd|paid|given|sent|aaya|diya|jama|gpay|upi|cash|neft|rtgs|expense|tea|petrol|carting|tempo|labour)\b/i.test(
        cleanedBody,
      );

    const attObj =
      attachmentName && attachments ? attachments.get(attachmentName.toLowerCase()) : undefined;

    if (
      !cleanedBody &&
      attachmentName &&
      rows.length > 0 &&
      !rows[rows.length - 1].attachmentName &&
      rows[rows.length - 1].entryDate === normalizeWhatsappDate(entry.datePart) &&
      rows[rows.length - 1].sender === entry.sender
    ) {
      rows[rows.length - 1].attachmentName = attachmentName;
      rows[rows.length - 1].attachmentMime = attObj?.mimeType;
      rows[rows.length - 1].attachmentUrl = attObj?.blobUrl;
      rows[rows.length - 1].fingerprint = computeMessageFingerprint({
        entryDate: rows[rows.length - 1].entryDate,
        rawTimestamp: rows[rows.length - 1].rawTimestamp,
        sender: rows[rows.length - 1].sender,
        rawMessage: rows[rows.length - 1].rawMessage,
        attachmentName,
      });
      continue;
    }

    if (!hasPaymentIntent && !attachmentName) {
      continue;
    }

    const lower = cleanedBody.toLowerCase();
    const method = detectPaymentMethod(cleanedBody);
    const referenceNo = extractReferenceNo(cleanedBody);
    const entryDate = normalizeWhatsappDate(entry.datePart);

    // Detect "X paid to Y" (Customer -> Vendor / Agency / Misc direct payment)
    const directMatch = cleanedBody.match(
      /^(.+?)\s+(?:paid|sent|gave|gpay(?:ed)?|transferred)\s+(?:directly\s+)?(?:to\s+)?(.+?)(?:\s+(?:₹|rs\.?|inr|\d).*|$)/i,
    );

    let entryType: AccountEntryType = "customer_receipt";
    let customerId: string | undefined;
    let customerNameInput = "";
    let vendorId: string | undefined;
    let agencyId: string | undefined;
    let recipientNameInput = "";
    let isMiscellaneous = false;
    let confidence: "high" | "medium" | "low" = amount > 0 ? "medium" : "low";

    const isExpense =
      /\b(tea|chai|coffee|petrol|diesel|fuel|stationary|stationery|maid|cleaning|donation|snacks|food|lunch|courier|xerox|office\s*exp|misc\s*exp|expense|carting|tempo|rikshaw|auto|loading|unloading)\b/i.test(
        lower,
      );
    const isReceiving =
      /\b(rcvd|recvd|received|recd|aaya|came|credit|jama|adv|advance)\b/i.test(lower) ||
      /\bfrom\s+[a-z]/i.test(lower);
    const isDisbursal =
      /\b(paid|given|sent|diya|debited|transfer(?:red)?\s+to)\b/i.test(lower) ||
      /\bto\s+[a-z]/i.test(lower);

    if (directMatch && !/\b(we|our|stone\s*tech|self|office)\b/i.test(directMatch[1])) {
      // Customer paid directly to Vendor / Agency / Misc
      const payerRaw = cleanPartyFragment(directMatch[1]);
      const recRaw = cleanPartyFragment(
        cleanedBody.replace(directMatch[1], "").replace(/.*?\bto\b/i, ""),
      );
      customerNameInput = payerRaw;
      recipientNameInput = recRaw;

      const matchedCust = fuzzyFindEntity(payerRaw, customers);
      if (matchedCust) customerId = matchedCust.id;

      const matchedVendor = fuzzyFindEntity(recRaw, vendors);
      const matchedAgency = fuzzyFindEntity(recRaw, agencies);
      if (matchedVendor) {
        vendorId = matchedVendor.id;
        entryType = "customer_to_vendor";
        confidence = amount > 0 && customerId ? "high" : "medium";
      } else if (matchedAgency) {
        agencyId = matchedAgency.id;
        entryType = "customer_to_agency";
        confidence = amount > 0 && customerId ? "high" : "medium";
      } else {
        entryType = "customer_to_misc";
        isMiscellaneous = true;
        confidence = "medium";
      }
    } else if (isExpense && !isReceiving) {
      entryType = "business_expense";
      confidence = amount > 0 ? "high" : "low";
    } else if (isReceiving && !isDisbursal) {
      entryType = "customer_receipt";
      const fromMatch = cleanedBody.match(/\b(?:from|by)\s+([a-z0-9\s.&-]{2,40})/i);
      const candidate = cleanPartyFragment(fromMatch ? fromMatch[1] : cleanedBody);
      customerNameInput = candidate;
      const matchedCust = fuzzyFindEntity(candidate, customers);
      if (matchedCust) {
        customerId = matchedCust.id;
        confidence = amount > 0 ? "high" : "medium";
      } else {
        isMiscellaneous = true;
      }
    } else if (isDisbursal) {
      const toMatch = cleanedBody.match(/\b(?:to)\s+([a-z0-9\s.&-]{2,40})/i);
      const candidate = cleanPartyFragment(toMatch ? toMatch[1] : cleanedBody);
      recipientNameInput = candidate;

      const matchedVendor = fuzzyFindEntity(candidate, vendors);
      const matchedAgency = fuzzyFindEntity(candidate, agencies);
      if (matchedVendor) {
        vendorId = matchedVendor.id;
        entryType = "vendor_payment";
        confidence = amount > 0 ? "high" : "medium";
      } else if (matchedAgency) {
        agencyId = matchedAgency.id;
        entryType = "agency_payment";
        confidence = amount > 0 ? "high" : "medium";
      } else {
        // Default disbursal to vendor_payment flagged as Miscellaneous so user can register as Vendor/Agency
        entryType = "vendor_payment";
        isMiscellaneous = true;
        confidence = "low";
      }
    } else {
      // Fallback: check if any known customer, vendor, or agency name appears anywhere in the text
      const matchedCust = fuzzyFindEntity(cleanedBody, customers);
      const matchedVendor = fuzzyFindEntity(cleanedBody, vendors);
      const matchedAgency = fuzzyFindEntity(cleanedBody, agencies);
      if (matchedCust) {
        entryType = "customer_receipt";
        customerId = matchedCust.id;
        customerNameInput = matchedCust.name;
        confidence = amount > 0 ? "medium" : "low";
      } else if (matchedVendor) {
        entryType = "vendor_payment";
        vendorId = matchedVendor.id;
        recipientNameInput = matchedVendor.name;
        confidence = amount > 0 ? "medium" : "low";
      } else if (matchedAgency) {
        entryType = "agency_payment";
        agencyId = matchedAgency.id;
        recipientNameInput = matchedAgency.name;
        confidence = amount > 0 ? "medium" : "low";
      } else {
        isMiscellaneous = true;
        recipientNameInput = cleanPartyFragment(cleanedBody).slice(0, 40);
      }
    }

    const fingerprint = computeMessageFingerprint({
      entryDate,
      rawTimestamp: `${entry.datePart}, ${entry.timePart}`,
      sender: entry.sender,
      rawMessage: body,
      attachmentName,
    });

    rows.push({
      id: `ma-${i + 1}-${fingerprint.slice(0, 6)}`,
      fingerprint,
      seq: rows.length + 1,
      selected: amount > 0 || Boolean(attachmentName),
      entryDate,
      rawTimestamp: `${entry.datePart}, ${entry.timePart}`,
      sender: entry.sender,
      rawMessage: body,
      attachmentName,
      attachmentMime: attObj?.mimeType,
      attachmentUrl: attObj?.blobUrl,
      entryType,
      amount,
      method,
      referenceNo,
      customerId,
      customerNameInput,
      vendorId,
      agencyId,
      recipientNameInput,
      isMiscellaneous,
      description:
        cleanedBody.slice(0, 200) || (attachmentName ? `Attachment: ${attachmentName}` : ""),
      confidence,
    });
  }

  return rows;
}
