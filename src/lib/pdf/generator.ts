/**
 * Branded PDF/print renderer.
 *
 * Renders any ERP document into a single professional HTML/PDF layout,
 * reading company identity (name, logo, address, phone, email, website,
 * GSTIN, PAN, bank details, authorized signatory, signature/stamp images,
 * colours) from `BrandingConfig` via `loadBranding()`, which in turn reads
 * the Company Profile module (Settings > Company). Consumers never
 * hard-code branding.
 *
 * Actions:
 *  - `renderDocHtml(doc, brand)` → pure HTML string (used for email body,
 *    hosted preview, and browser print-to-PDF).
 *  - `previewPdf(doc)`  → open in new tab (no auto-print).
 *  - `printPdf(doc)`    → open in new tab and trigger the print dialog.
 *  - `downloadPdf(doc)` → same as `printPdf`; the OS print dialog exposes
 *    "Save as PDF". A true binary PDF generator can slot in later behind
 *    the same signature without touching call sites.
 */
import { loadBranding, DEFAULT_BRANDING, type BrandingConfig } from "@/lib/branding";
import { DEMO_COMPANY_NAME } from "@/lib/demo/brand";
import {
  STONE_TECH_CIRCULAR_LOGO_DATA_URL,
  STONE_TECH_SIGNATURE_DATA_URL,
} from "@/lib/branding/logo-signature-assets";
import { STONE_TECH_UPI_ID, STONE_TECH_UPI_QR_DATA_URL } from "@/lib/branding/upi-qr-asset";
import { amountToIndianWords } from "@/lib/format/words";
import {
  hasEarlyPaymentDiscountDisclaimer,
  ensureTermsHaveCashDealGstClause,
  stripEarlyPaymentOffer,
} from "@/lib/quotes/terms";

export type DocKind =
  | "quotation"
  | "estimate"
  | "sales_order"
  | "purchase_order"
  | "production_order"
  | "delivery_challan"
  | "dispatch_note"
  | "invoice"
  | "receipt"
  | "packing_list"
  | "qc_report";

export type PdfLine = {
  label: string;
  notes?: string;
  qty?: number | string;
  unit?: string;
  rate?: number | string;
  amount?: number | string;
  hsn?: string;
  image?: string | null;
  images?: string[];
};
export type PdfMeta = { label: string; value: string | number | null | undefined };

export type PdfParty = {
  name: string;
  address?: string;
  gstin?: string;
  email?: string;
  phone?: string;
  website?: string;
};

export type PdfDoc = {
  kind: DocKind;
  title: string;
  number: string;
  date: string;
  /** Sender party. If omitted, filled from BrandingConfig. */
  from?: PdfParty;
  to: PdfParty;
  meta?: PdfMeta[];
  lines?: PdfLine[];
  totals?: PdfMeta[];
  balanceDue?: number;
  notes?: string;
  terms?: string;
  footer?: string;
  isCashDeal?: boolean;
  saleMode?: "invoiced" | "cash" | "hybrid";
  visualSpecs?: Array<{ url: string; label: string; caption?: string }>;
  includePrepaymentOffer?: boolean;
};

export function isCashDealDoc(doc: PdfDoc): boolean {
  if (doc.isCashDeal === true) return true;
  if (doc.saleMode === "cash") return true;
  if (doc.kind === "delivery_challan") return true;
  const n = (doc.notes || "").toLowerCase();
  if (doc.notes?.includes("[CASH_SALE]") || n.includes("cash deal") || n.includes("cash sale")) {
    return true;
  }
  const t = (doc.title || "").toLowerCase();
  if (t.includes("cash")) return true;
  return false;
}

function esc(s: unknown): string {
  return String(s ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function brandParty(brand: BrandingConfig): PdfParty {
  return {
    name: brand.company_name,
    address: brand.address,
    gstin: brand.gstin,
    email: brand.email,
    phone: brand.phone,
    website: brand.website,
  };
}

export function resolveInvoicePaymentTerm(
  rawTerms?: string | null,
  docDate?: string | null,
  dueDate?: string | null,
): string {
  if (rawTerms) {
    const trimmed = rawTerms.trim();
    // Payment term in the header bar must be a concise phrase (<= 30 chars, single line, no quote clauses)
    const isQuotationOrContractBlock =
      trimmed.includes("\n") ||
      trimmed.length > 30 ||
      /timeline|quotation|shree yantra|advance taken|booking|variation|evolution|returnable/i.test(
        trimmed,
      );
    if (!isQuotationOrContractBlock) {
      return trimmed;
    }
  }

  if (docDate && dueDate && docDate !== dueDate) {
    try {
      const d1 = new Date(docDate);
      const d2 = new Date(dueDate);
      const diffDays = Math.round((d2.getTime() - d1.getTime()) / (1000 * 60 * 60 * 24));
      if (diffDays > 0) {
        return `Net ${diffDays} Days`;
      }
    } catch {
      // fallback
    }
  }
  return "Due on Receipt";
}

function formatDocDate(d: string): string {
  if (!d) return "";
  const parts = d.split("T")[0].split("-");
  if (parts.length === 3) {
    const [yyyy, mm, dd] = parts;
    const yy = yyyy.length === 4 ? yyyy.slice(2) : yyyy;
    return `${dd}/${mm}/${yy}`;
  }
  return d;
}

function formatPerUnit(unit: string): string {
  const u = unit.trim().toLowerCase();
  if (!u) return "";
  if (["sqft", "sq ft", "sq.ft", "sq. ft", "sq.ft.", "sf", "sft"].includes(u)) return "per sq ft";
  if (["pcs", "pc", "piece", "pieces", "nos", "no", "no."].includes(u)) return "per piece";
  if (["sqm", "sq m", "sq.m", "sq. m", "m2"].includes(u)) return "per sq m";
  if (["rft", "r.ft", "r. ft", "ft"].includes(u)) return "per rft";
  if (["rmt", "r.mt", "mtr", "m"].includes(u)) return "per rmt";
  if (["bag", "bags"].includes(u)) return "per bag";
  if (["box", "boxes"].includes(u)) return "per box";
  if (["bottle", "bottles", "btl", "btls"].includes(u)) return "per bottle";
  if (["ltr", "l", "liter", "litre", "litres"].includes(u)) return "per litre";
  if (["kg", "kgs"].includes(u)) return "per kg";
  if (["ton", "tons", "mt"].includes(u)) return "per ton";
  if (["unit", "units"].includes(u)) return "per unit";
  if (["set", "sets"].includes(u)) return "per set";
  if (["ls", "lump", "lumpsum", "lump sum", "job"].includes(u)) return "lumpsum";
  if (u.startsWith("per ")) return u;
  return `per ${unit.trim()}`;
}

export function renderDocHtml(doc: PdfDoc, brand: BrandingConfig = DEFAULT_BRANDING): string {
  const from = doc.from ?? brandParty(brand);
  const deepTurquoise = "#083b43"; // Stone Tech OS signature deep turquoise
  const ink = "#0F172A";
  const muted = "#64748B";
  const border = "#E5E7EB";

  const isCash = isCashDealDoc(doc);
  const isQuote = doc.kind === "quotation" || doc.kind === "estimate";
  const isInvoice =
    doc.kind === "invoice" ||
    /invoice/i.test(doc.title || "") ||
    /invoice/i.test(doc.number || "") ||
    /inv[-_\d]/i.test(doc.number || "");
  const isChallan =
    doc.kind === "delivery_challan" ||
    /challan/i.test(doc.title || "") ||
    /dsp[-_\d]/i.test(doc.number || "");
  const isWorkCompletion =
    /completion/i.test(doc.title || "") ||
    /handover/i.test(doc.title || "") ||
    /work.*finished/i.test(doc.notes || "") ||
    /work.*completed/i.test(doc.notes || "");

  const isJobworkQuote = isQuote && /job\s*work/i.test(doc.title || "");
  const titleText = isWorkCompletion
    ? "WORK COMPLETION CHALLAN"
    : isJobworkQuote
      ? "QUOTE FOR JOBWORK"
      : isQuote
        ? "QUOTE"
        : isInvoice
          ? "GST INVOICE"
          : (doc.title || doc.kind || "DOCUMENT").toUpperCase();

  const numberLabel = isQuote ? "# :" : isInvoice ? "Invoice#" : "# :";
  const dateLabel = isQuote ? "Quote Date" : "Date";

  const isDemoBrand = brand.company_name === DEMO_COMPANY_NAME;

  const logoUrl = isDemoBrand
    ? brand.logo_url || ""
    : !brand.logo_url ||
        brand.logo_url === "/branding/stone-tech-logo.jpg" ||
        brand.logo_url === "/branding/stone-tech-logo.png" ||
        brand.logo_url.includes("stone-tech-logo")
      ? STONE_TECH_CIRCULAR_LOGO_DATA_URL
      : brand.logo_url;

  const logo = logoUrl
    ? `<img src="${esc(logoUrl)}" alt="${esc(brand.company_name)}" style="width:76px;height:76px;object-fit:contain;aspect-ratio:1/1;border-radius:50%;display:block;margin-bottom:8px;" />`
    : `<div style="font-size:20px;font-weight:800;color:${deepTurquoise};letter-spacing:-.01em;margin-bottom:4px;">${esc(brand.company_name)}</div>`;

  const posMeta = doc.meta?.find((m) => m.label.toLowerCase().includes("place of supply"));
  const placeOfSupply =
    posMeta?.value != null && String(posMeta.value).trim() !== ""
      ? String(posMeta.value)
      : (doc.to?.address || "").toLowerCase().includes("gujarat")
        ? "Gujarat (24)"
        : "Maharashtra (27)";

  const dueMeta = doc.meta?.find((m) => m.label.toLowerCase().includes("due date"));
  const dueDate = dueMeta ? String(dueMeta.value) : doc.date;
  const termsText = isInvoice
    ? resolveInvoicePaymentTerm(doc.terms, doc.date, dueDate)
    : doc.terms || "Due on Receipt";

  const showHsn = !isCash && (doc.lines ?? []).some((l) => Boolean(l.hsn));
  const showPhoto = (doc.lines ?? []).some((l) =>
    Boolean(l.image || (l.images && l.images.length > 0)),
  );

  const rows = (doc.lines ?? [])
    .map(
      (
        l,
        i,
      ) => `<tr class="avoid-break" style="border-bottom:1px solid ${border};font-size:9.5px;background:${i % 2 === 1 ? "#fafbfc" : "#ffffff"};">
        <td style="padding:8px 4px;color:${muted};text-align:center;vertical-align:middle !important;width:36px;font-weight:600;font-size:10px;">${i + 1}</td>
        ${
          showPhoto
            ? `<td style="padding:6px 4px;text-align:center;vertical-align:middle !important;width:100px;">
                ${
                  l.image || (l.images && l.images.length > 0)
                    ? `<div style="text-align:center;margin:0 auto;width:92px;">
                        <table style="width:92px;height:72px;border-collapse:collapse;margin:0 auto;background:#f8fafc;border-radius:4px;border:1px solid ${border};box-shadow:0 1px 3px rgba(0,0,0,0.06);overflow:hidden;table-layout:fixed;">
                          <tr>
                            <td style="width:92px;height:72px;text-align:center;vertical-align:middle;padding:2px;background:#f8fafc;">
                              <img src="${esc(l.image || l.images?.[0])}" alt="${esc(l.label)}" style="max-width:88px;max-height:68px;width:auto;height:auto;object-fit:contain;display:inline-block;vertical-align:middle;border-radius:3px;margin:0 auto;" />
                            </td>
                          </tr>
                        </table>
                        ${
                          l.images && l.images.length > 1
                            ? `<div style="text-align:center;margin-top:3px;white-space:nowrap;">
                                ${l.images
                                  .slice(1, 4)
                                  .map(
                                    (sub) =>
                                      `<table style="display:inline-table;width:26px;height:20px;border-collapse:collapse;margin:0 1.5px;background:#f8fafc;border:1px solid ${border};border-radius:2px;overflow:hidden;table-layout:fixed;vertical-align:middle;">
                                        <tr>
                                          <td style="width:26px;height:20px;text-align:center;vertical-align:middle;padding:1px;">
                                            <img src="${esc(sub)}" alt="Angle" style="max-width:24px;max-height:18px;width:auto;height:auto;object-fit:contain;display:inline-block;vertical-align:middle;" />
                                          </td>
                                        </tr>
                                      </table>`,
                                  )
                                  .join("")}
                              </div>`
                            : ""
                        }
                      </div>`
                    : `<span style="color:${muted}">—</span>`
                }
              </td>`
            : ""
        }
        <td style="padding:8px 12px;text-align:left;vertical-align:middle !important;">
          <div style="font-weight:700;color:${ink};font-size:10.5px;line-height:1.35;">${esc(l.label)}</div>
          ${l.notes ? `<div style="font-size:8px;color:${muted};margin-top:2.5px;white-space:pre-wrap;line-height:1.3;">${esc(l.notes)}</div>` : ""}
        </td>
        ${showHsn ? `<td style="padding:8px 4px;font-family:monospace;font-size:9.5px;color:#334155;text-align:center;vertical-align:middle !important;width:70px;font-weight:500;">${esc(l.hsn ?? "—")}</td>` : ""}
        <td style="padding:8px 6px;text-align:center;white-space:nowrap;vertical-align:middle !important;width:64px;">
          <div style="font-weight:700;font-size:10.5px;color:${ink};">${esc(l.qty ?? "")}</div>
          ${l.unit ? `<div style="font-size:8px;color:${muted};font-weight:500;margin-top:1px;">${esc(l.unit)}</div>` : ""}
        </td>
        <td style="padding:8px 8px;text-align:right;white-space:nowrap;vertical-align:middle !important;width:82px;">
          <div style="font-size:10px;color:#1e293b;font-weight:600;">${esc(l.rate ?? "")}</div>
          ${l.rate && l.unit ? `<div style="font-size:7.5px;color:${muted};font-weight:500;margin-top:1px;">${esc(formatPerUnit(l.unit))}</div>` : ""}
        </td>
        <td style="padding:8px 10px;text-align:right;font-weight:800;white-space:nowrap;vertical-align:middle !important;width:90px;font-size:10.5px;color:${ink};">${esc(l.amount ?? "")}</td>
      </tr>`,
    )
    .join("");

  // Total in Words computation - strictly remove any balance or payment lines from invoices
  let totalsToRender = (doc.totals ?? []).filter((t) => {
    const lbl = (t.label || "").toLowerCase().trim();
    // Balance due belongs strictly in customer statements, never in an invoice PDF
    if (lbl.includes("balance")) return false;
    if (isInvoice && (lbl.includes("amount paid") || lbl.includes("paid"))) {
      return false;
    }
    const isTax =
      lbl.includes("tax") ||
      lbl.includes("gst") ||
      lbl.includes("cgst") ||
      lbl.includes("sgst") ||
      lbl.includes("igst") ||
      lbl.includes("vat");
    if (isTax) {
      if (isCash) return false;
      const num = parseFloat(String(t.value ?? "").replace(/[^0-9.-]/g, ""));
      if (isNaN(num) || num <= 0) return false;
    }
    return true;
  });

  // In cash mode, if subtotal matches total (no discounts or other adjustments), omit redundant subtotal
  if (isCash && totalsToRender.length === 2) {
    const first = totalsToRender[0];
    const second = totalsToRender[1];
    const firstLbl = (first.label || "").toLowerCase();
    const secondLbl = (second.label || "").toLowerCase();
    if (
      firstLbl.includes("subtotal") &&
      secondLbl.includes("total") &&
      first.value === second.value
    ) {
      totalsToRender = [second];
    }
  }

  const totalMeta =
    totalsToRender.find((t) => {
      const l = t.label.toLowerCase().trim();
      return (
        l === "total" ||
        l === "grand total" ||
        l === "total amount" ||
        l === "net total" ||
        l === "invoice total"
      );
    }) ||
    totalsToRender.find((t) => t.label.toLowerCase().includes("total")) ||
    (totalsToRender.length > 0 ? totalsToRender[totalsToRender.length - 1] : undefined);
  let totalInWords = "";
  if (totalMeta && totalMeta.value != null) {
    const rawNum = parseFloat(String(totalMeta.value).replace(/[^0-9.-]/g, ""));
    if (!isNaN(rawNum) && rawNum > 0) {
      totalInWords = amountToIndianWords(rawNum);
    }
  }

  const totalsHtml = totalsToRender
    .map((t, i, arr) => {
      const isTotal = t.label.toLowerCase() === "total" || (arr.length > 0 && i === arr.length - 1);
      const isDiscount = t.label.toLowerCase().includes("discount");
      return `<div style="display:flex;justify-content:space-between;align-items:center;padding:3.5px 0;${
        isTotal
          ? `border-top:1.5px solid ${deepTurquoise};border-bottom:1.5px solid ${deepTurquoise};margin:4px 0;padding:6px 0;font-weight:800;font-size:12px;color:${deepTurquoise};`
          : isDiscount
            ? "color:#059669;font-size:9.5px;font-weight:700;"
            : "color:#475569;font-size:9.5px;"
      }">
        <span style="${isTotal ? "font-weight:800;" : isDiscount ? "font-weight:700;" : ""}">${esc(t.label)}</span>
        <span style="white-space:nowrap;${isTotal ? "font-weight:800;" : isDiscount ? "font-weight:700;" : ""}">${esc(t.value ?? "")}</span>
      </div>`;
    })
    .join("");

  // Payment Details box
  const upiId = isDemoBrand
    ? brand.upi_id || "monolith.demo@okaxis"
    : brand.upi_id || STONE_TECH_UPI_ID;
  const qrImgSrc = isDemoBrand
    ? brand.upi_qr_url || ""
    : brand.upi_qr_url && brand.upi_qr_url.startsWith("data:")
      ? brand.upi_qr_url
      : STONE_TECH_UPI_QR_DATA_URL;
  const bankName = brand.bank_name || (isDemoBrand ? "Axis Corporate Bank" : "Bank of Baroda");
  const branchName =
    brand.bank_branch || (isDemoBrand ? "SG Highway, Ahmedabad" : "Chandlodiya, Ahmedabad");
  const acNumber =
    brand.bank_account_number || (isDemoBrand ? "918020044112233" : "53130200000136");
  const ifscCode = brand.bank_ifsc || (isDemoBrand ? "UTIB0000456" : "BARB0CHAAHM");

  // Authorized Signatory
  const signatureUrl = isDemoBrand
    ? brand.signature_url || ""
    : !brand.signature_url ||
        brand.signature_url === "/signature.jpg" ||
        brand.signature_url === "/signature.png" ||
        brand.signature_url.includes("signature")
      ? STONE_TECH_SIGNATURE_DATA_URL
      : brand.signature_url;

  const isDefaultSignature =
    !brand.signature_url ||
    brand.signature_url === "/signature.jpg" ||
    brand.signature_url === "/signature.png" ||
    brand.signature_url === STONE_TECH_SIGNATURE_DATA_URL ||
    brand.signature_url.includes("signature");

  const bankAndSignatoryBlock = isCash
    ? `<div class="bank-signatory-block avoid-break" style="margin-top:12px;padding:8px 10px;display:flex;justify-content:space-between;align-items:flex-end;min-height:65px;">
        <div style="font-size:8px;color:#64748b;font-style:italic;line-height:1.4;">
          ${
            isWorkCompletion
              ? `<strong style="font-weight:700;color:#0f172a;font-style:normal;">Customer Verification &amp; Sign-off:</strong><br/>
                 Work verified &amp; accepted in good order · Feedback / Signature`
              : isChallan
                ? "Goods Received in Good Order &amp; Condition"
                : ""
          }
        </div>
        <div style="text-align:right;min-width:180px;min-height:60px;">
          <!-- Blank unprinted space reserved for physical rubber stamp and signature -->
        </div>
      </div>`
    : `<div class="bank-signatory-block avoid-break" style="margin-top:8px;padding:6px 10px;background:#f8fafc;border:1px solid #e2e8f0;border-radius:4px;font-size:8px;">
      <div style="display:flex;justify-content:space-between;align-items:center;gap:12px;">
        <!-- Left: Bank Account Details -->
        <div style="flex:1;min-width:0;line-height:1.4;">
          <div style="font-weight:700;color:${deepTurquoise};font-size:8.5px;letter-spacing:0.02em;margin-bottom:2px;">ACCOUNT NAME: ${esc(brand.company_name.toUpperCase())}</div>
          <div style="color:#475569;">Bank: <span style="color:#1e293b;font-weight:600;">${esc(bankName)}</span> <span style="color:#cbd5e1;margin:0 3px;">·</span> Branch: <span style="color:#1e293b;font-weight:600;">${esc(branchName)}</span></div>
          <div style="color:#475569;">A/C: <span style="color:#1e293b;font-weight:700;font-family:monospace;font-size:8.5px;">${esc(acNumber)}</span> <span style="color:#cbd5e1;margin:0 3px;">·</span> IFSC: <span style="color:#1e293b;font-weight:700;font-family:monospace;font-size:8.5px;">${esc(ifscCode)}</span></div>
          ${upiId ? `<div style="color:${deepTurquoise};font-weight:700;margin-top:1.5px;">UPI ID: <span style="font-family:monospace;font-size:8px;">${esc(upiId)}</span></div>` : ""}
        </div>

        <!-- Center: UPI QR Code -->
        ${
          qrImgSrc
            ? `<div style="text-align:center;display:flex;flex-direction:column;align-items:center;padding:0 10px;border-left:1px solid #e2e8f0;border-right:1px solid #e2e8f0;">
          <img src="${qrImgSrc}" alt="UPI QR Code" crossorigin="anonymous" style="width:48px;height:48px;object-fit:contain;border:1px solid #cbd5e1;border-radius:3px;padding:1.5px;background:#fff;display:block;" />
          <div style="font-size:7px;color:${muted};font-weight:600;margin-top:2px;white-space:nowrap;">Scan to pay via UPI / GPay</div>
        </div>`
            : ""
        }

        <!-- Right: Authorized Signatory -->
        <div style="text-align:right;min-width:180px;line-height:1.2;">
          ${
            signatureUrl
              ? `
          <div style="margin:2px 0 3px;display:flex;justify-content:flex-end;">
            <img src="${signatureUrl}" alt="Authorized Signature" style="height:70px;max-width:190px;object-fit:contain;display:block;" />
          </div>`
              : `
          <div style="font-size:7.5px;font-weight:700;color:${deepTurquoise};text-transform:uppercase;letter-spacing:0.02em;">FOR: ${esc(brand.company_name.toUpperCase())}</div>
          <div style="height:48px;"></div>
          <div style="font-size:7px;font-weight:700;color:#1e293b;">PROPRIETOR</div>`
          }
          <div style="font-size:7px;color:${muted};">Authorized Signatory</div>
        </div>
      </div>
    </div>`;

  // Terms & Conditions: Compact 2-column grid when multi-item (quotes only, never invoices)
  let rawTerms = (
    isCash && !isInvoice ? ensureTermsHaveCashDealGstClause(doc.terms) : doc.terms || ""
  ).trim();
  // Delivery challans, work completion challans, and invoices must NEVER carry promotional/prepayment offer terms
  if (isChallan || isInvoice) {
    rawTerms = stripEarlyPaymentOffer(rawTerms);
  }
  let termsHtml = "";
  if (rawTerms && !isInvoice) {
    const termLines = rawTerms
      .split(/\n+/)
      .map((l) => l.trim())
      .filter(Boolean);
    const isMultiTerm = termLines.length >= 4;

    const renderedTermItems = termLines
      .map((line) => {
        const match = line.match(/^(\d+[.)]\s*[^:]+:)(.*)$/);
        if (match) {
          return `<div style="font-size:7.5px;line-height:1.32;color:#475569;margin-bottom:2px;">
            <b style="color:#0f172a;font-weight:700;">${esc(match[1])}</b>${esc(match[2])}
          </div>`;
        }
        return `<div style="font-size:7.5px;line-height:1.32;color:#475569;margin-bottom:2px;">${esc(line)}</div>`;
      })
      .join("");

    termsHtml = `
      <div class="terms avoid-break" style="margin-top:7px;padding-top:5px;border-top:1px solid #e2e8f0;">
        <div style="font-weight:700;color:#334155;font-size:8px;text-transform:uppercase;letter-spacing:0.04em;margin-bottom:3px;">Terms &amp; Conditions</div>
        <div style="${
          isMultiTerm
            ? "display:grid;grid-template-columns:1fr 1fr;gap:2px 14px;"
            : "display:block;"
        }">
          ${renderedTermItems}
        </div>
      </div>`;
  }

  // Collect all unique photos across visualSpecs and line items
  const allVisualSpecs: { url: string; label: string; caption?: string }[] = [];
  const seenVisualUrls = new Set<string>();

  for (const spec of doc.visualSpecs ?? []) {
    if (spec.url && !seenVisualUrls.has(spec.url)) {
      seenVisualUrls.add(spec.url);
      allVisualSpecs.push(spec);
    }
  }

  for (const l of doc.lines ?? []) {
    const list = [l.image, ...(l.images ?? [])].filter((img): img is string => Boolean(img));
    for (const url of list) {
      if (!seenVisualUrls.has(url)) {
        seenVisualUrls.add(url);
        allVisualSpecs.push({ url, label: l.label, caption: "Product Specification" });
      }
    }
  }

  const specCount = allVisualSpecs.length;
  // Adaptive sizing for architectural reference specs:
  // - 1 visual spec: full width plate (up to 710px wide, 340px tall) so architectural elevation drawings and wall breakdowns are fully legible and crisp on zoom
  // - 2 visual specs: 50% width split (~350px wide, 240px tall)
  // - 3-4 visual specs: 50% 2x2 grid (~350px wide, 200px tall)
  // - 5+ visual specs: 33.3% 3-column grid (~230px wide, 165px tall)
  let cardWidth = "166px";
  let tableHeight = "118px";
  let imgMaxHeight = "112px";
  let titleFontSize = "8.5px";

  if (specCount === 1) {
    cardWidth = "100%";
    tableHeight = "340px";
    imgMaxHeight = "330px";
    titleFontSize = "10px";
  } else if (specCount === 2) {
    cardWidth = "calc(50% - 6px)";
    tableHeight = "240px";
    imgMaxHeight = "232px";
    titleFontSize = "9.5px";
  } else if (specCount <= 4) {
    cardWidth = "calc(50% - 6px)";
    tableHeight = "200px";
    imgMaxHeight = "192px";
    titleFontSize = "9px";
  } else {
    cardWidth = "calc(33.333% - 7px)";
    tableHeight = "165px";
    imgMaxHeight = "157px";
    titleFontSize = "8.5px";
  }

  const galleryBlock =
    specCount > 0
      ? `<div class="avoid-break" style="margin-top:14px;padding:10px 12px;border:1px solid ${border};border-radius:6px;background:#f8fafc;">
          <div style="display:flex;align-items:center;justify-content:space-between;margin-bottom:8px;padding-bottom:5px;border-bottom:1px solid #e2e8f0;">
            <div style="font-size:9px;text-transform:uppercase;letter-spacing:.05em;color:${deepTurquoise};font-weight:800;">
              Site &amp; Architectural Reference Visuals / Product Specifications
            </div>
            <div style="font-size:8px;color:${muted};font-family:sans-serif;">
              Reference Photos · Quarry Selection · Texture &amp; Relief Specs
            </div>
          </div>
          <div style="display:flex;flex-wrap:wrap;gap:10px;">
            ${allVisualSpecs
              .map(
                (spec) =>
                  `<div style="border:1px solid #cbd5e1;border-radius:6px;overflow:hidden;background:#fff;padding:6px;box-shadow:0 1px 3px rgba(0,0,0,0.06);width:${cardWidth};box-sizing:border-box;display:inline-block;vertical-align:top;">
                    <table style="width:100%;height:${tableHeight};border-collapse:collapse;table-layout:fixed;background:#f8fafc;border-radius:4px;overflow:hidden;">
                      <tr>
                        <td style="width:100%;height:${tableHeight};text-align:center;vertical-align:middle;padding:4px;background:#f8fafc;">
                          <img src="${esc(spec.url)}" alt="${esc(spec.label)}" style="max-width:100%;max-height:${imgMaxHeight};width:auto;height:auto;object-fit:contain;display:inline-block;vertical-align:middle;border-radius:3px;image-rendering:-webkit-optimize-contrast;image-rendering:high-quality;" />
                        </td>
                      </tr>
                    </table>
                    <div style="font-size:${titleFontSize};font-weight:700;color:${ink};margin-top:6px;line-height:1.35;word-break:break-word;padding:0 2px;" title="${esc(spec.label)}">
                      ${esc(spec.label)}
                    </div>
                    ${spec.caption ? `<div style="font-size:7.5px;color:${muted};line-height:1.3;margin-top:2px;padding:0 2px;">${esc(spec.caption)}</div>` : ""}
                  </div>`,
              )
              .join("")}
          </div>
        </div>`
      : "";

  return `<!doctype html><html><head><meta charset="utf-8" />
<base href="${typeof window !== "undefined" && window.location ? window.location.origin : ""}/">
<title>${esc(doc.title)} · ${esc(doc.number)}</title>
<style>
  @page { size: A4 portrait; margin: 8mm 10mm; }
  @media print {
    .no-print { display:none !important; }
    body { background:#fff; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    .sheet { max-width: 100% !important; padding: 0 !important; margin: 0 !important; }
    tr { page-break-inside: avoid !important; break-inside: avoid !important; }
    .avoid-break { page-break-inside: avoid !important; break-inside: avoid !important; }
  }
  * { box-sizing: border-box; letter-spacing: normal !important; word-spacing: normal !important; }
  body {
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif;
    color: ${ink};
    margin: 0;
    padding: 0;
    background: #fff;
    -webkit-print-color-adjust: exact;
    print-color-adjust: exact;
    -webkit-font-smoothing: antialiased;
    -moz-osx-font-smoothing: grayscale;
    text-rendering: geometricPrecision;
  }
  img {
    image-rendering: -webkit-optimize-contrast;
    image-rendering: high-quality;
  }
  .sheet { max-width: 750px; margin: 0 auto; padding: 14px 18px; }
  .toolbar { position: sticky; top:0; background:#f8fafc; border-bottom:1px solid ${border}; padding:6px 20px; display:flex; gap:8px; justify-content:flex-end; }
  .toolbar button { font-family: inherit; font-size:12px; font-weight:500; padding:5px 10px; border-radius:5px; border:1px solid ${border}; background:#fff; cursor:pointer; }
  header { display:flex; justify-content:space-between; align-items:flex-start; gap:16px; padding-bottom:8px; }
  table { width:100%; border-collapse:collapse; margin-top:6px; font-size:10px; }
  thead tr {
    background:${deepTurquoise};
  }
  thead th {
    background:${deepTurquoise};
    color:#fff;
    font-size:8.5px;
    text-transform:uppercase;
    letter-spacing:.04em;
    font-weight:700;
    line-height:1.2;
    vertical-align:middle !important;
    padding:7px 8px;
    border:none;
    box-sizing:border-box;
  }
  .notes { margin-top:6px; font-size:8px; color:#475569; }
  .terms { margin-top:8px; font-size:8px; color:#64748b; line-height:1.35; }
  .footer { margin-top:10px; padding-top:6px; border-top:1px solid ${border}; font-size:8px; color:${muted}; text-align:center; }
  .footer a { color:${deepTurquoise}; text-decoration:none; font-weight:600; }
</style>
</head><body>
  <div class="toolbar no-print">
    <button onclick="window.print()">Print / Save as PDF</button>
    <button onclick="window.close()">Close</button>
  </div>
  <div class="sheet">
    <header>
      <div>
        ${logo}
        <div style="font-size:12px;font-weight:800;color:${deepTurquoise};text-transform:uppercase;letter-spacing:0.02em;">${esc(from.name || brand.company_name)}</div>
        <div style="font-size:8.5px;color:#475569;line-height:1.35;margin-top:2px;white-space:pre-line;">${esc(from.address || brand.address)}</div>
        ${!isCash && (brand.gstin || from.gstin) ? `<div style="font-size:8.5px;font-weight:700;color:#111827;margin-top:2px;">GSTIN ${esc(brand.gstin || from.gstin)}</div>` : ""}
      </div>
      <div style="text-align:right">
        <div style="font-size:22px;font-weight:800;color:${deepTurquoise};letter-spacing:0.03em;text-transform:uppercase;line-height:1.1;">${titleText}</div>
        <div style="font-size:10.5px;color:#4b5563;margin-top:4px;font-weight:700;">${numberLabel} ${esc(doc.number)}</div>
        ${!isInvoice ? `<div style="font-size:8.5px;color:#4b5563;margin-top:2px;">${dateLabel} : ${formatDocDate(doc.date)}</div>` : ""}
        ${!isInvoice && !isCash ? `<div style="font-size:8.5px;color:#4b5563;margin-top:2px;">Place Of Supply : ${esc(placeOfSupply)}</div>` : ""}
      </div>
    </header>

    ${
      isQuote
        ? `<table class="avoid-break" style="width:100%;border-collapse:separate;border-spacing:0;border:1px solid #cbd5e1;border-radius:6px;overflow:hidden;margin:8px 0 12px;font-size:9px;">
            <thead>
              <tr style="background:#f8fafc;">
                <th style="width:50%;text-align:center;background:#f8fafc;border-right:1px solid #cbd5e1;border-bottom:1px solid #cbd5e1;padding:7px 14px;font-weight:700;color:#475569;text-transform:uppercase;font-size:8px;letter-spacing:0.05em;vertical-align:middle !important;">BILL TO</th>
                <th style="width:50%;text-align:center;background:#f8fafc;border-bottom:1px solid #cbd5e1;padding:7px 14px;font-weight:700;color:#475569;text-transform:uppercase;font-size:8px;letter-spacing:0.05em;vertical-align:middle !important;">SHIP TO</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td style="width:50%;vertical-align:top !important;padding:10px 14px 12px;border-right:1px solid #cbd5e1;text-align:center;">
                  <div style="font-weight:700;font-size:10.5px;color:#0f172a;line-height:1.4;">${esc(doc.to.name)}</div>
                  ${doc.to.address ? `<div style="color:#475569;margin-top:3px;white-space:pre-line;line-height:1.45;">${esc(doc.to.address)}</div>` : ""}
                  ${!isCash && doc.to.gstin ? `<div style="margin-top:5px;font-weight:600;color:#1e293b;line-height:1.3;">GSTIN ${esc(doc.to.gstin)}</div>` : ""}
                </td>
                <td style="width:50%;vertical-align:top !important;padding:10px 14px 12px;text-align:center;">
                  <div style="font-weight:700;font-size:10.5px;color:#0f172a;line-height:1.4;">${esc(doc.to.name)}</div>
                  ${doc.to.address ? `<div style="color:#475569;margin-top:3px;white-space:pre-line;line-height:1.45;">${esc(doc.to.address)}</div>` : ""}
                  ${!isCash && doc.to.gstin ? `<div style="margin-top:5px;font-weight:600;color:#1e293b;line-height:1.3;">GSTIN ${esc(doc.to.gstin)}</div>` : ""}
                </td>
              </tr>
            </tbody>
          </table>`
        : `<table class="avoid-break" style="width:100%;border-collapse:separate;border-spacing:0;border:1px solid #cbd5e1;border-radius:6px;overflow:hidden;margin:8px 0 12px;font-size:9px;">
            <thead>
              <tr style="background:#f8fafc;">
                <th style="width:50%;text-align:center;background:#f8fafc;border-right:1px solid #cbd5e1;border-bottom:1px solid #cbd5e1;padding:7px 14px;font-weight:700;color:#475569;text-transform:uppercase;font-size:8px;letter-spacing:0.05em;vertical-align:middle !important;">BILL TO</th>
                <th style="width:50%;text-align:center;background:#f8fafc;border-bottom:1px solid #cbd5e1;padding:7px 14px;font-weight:700;color:#475569;text-transform:uppercase;font-size:8px;letter-spacing:0.05em;vertical-align:middle !important;">SHIP TO</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td style="width:50%;vertical-align:top !important;padding:10px 14px 12px;border-right:1px solid #cbd5e1;text-align:center;">
                  <div style="font-weight:700;font-size:10.5px;color:#0f172a;line-height:1.4;">${esc(doc.to.name)}</div>
                  ${doc.to.address ? `<div style="color:#475569;margin-top:3px;white-space:pre-line;line-height:1.45;">${esc(doc.to.address)}</div>` : ""}
                  ${!isCash && doc.to.gstin ? `<div style="margin-top:5px;font-weight:600;color:#1e293b;line-height:1.3;">GSTIN ${esc(doc.to.gstin)}</div>` : ""}
                </td>
                <td style="width:50%;vertical-align:top !important;padding:10px 14px 12px;text-align:center;">
                  <div style="font-weight:700;font-size:10.5px;color:#0f172a;line-height:1.4;">${esc(doc.to.name)}</div>
                  ${doc.to.address ? `<div style="color:#475569;margin-top:3px;white-space:pre-line;line-height:1.45;">${esc(doc.to.address)}</div>` : ""}
                  ${!isCash && doc.to.gstin ? `<div style="margin-top:5px;font-weight:600;color:#1e293b;line-height:1.3;">GSTIN ${esc(doc.to.gstin)}</div>` : ""}
                </td>
              </tr>
            </tbody>
          </table>
          ${!isCash ? `<div style="font-size:8.5px;color:#374151;font-weight:600;margin:4px 0 6px;">Place Of Supply: ${esc(placeOfSupply)}</div>` : ""}`
    }

    ${
      isInvoice
        ? `<div class="avoid-break" style="background:${deepTurquoise};color:#ffffff;border-radius:2px 2px 0 0;display:grid;grid-template-columns:1fr 1fr 1fr;align-items:center;min-height:26px;height:26px;padding:0 12px;box-sizing:border-box;font-size:8.5px;font-weight:700;letter-spacing:0.04em;text-transform:uppercase;line-height:1;">
            <div style="text-align:center;">Invoice Date</div>
            <div style="text-align:center;">Terms</div>
            <div style="text-align:center;">Due Date</div>
          </div>
          <div class="avoid-break" style="background:#ffffff;border:1px solid #cbd5e1;border-top:none;border-radius:0 0 2px 2px;display:grid;grid-template-columns:1fr 1fr 1fr;align-items:center;padding:5px 12px;box-sizing:border-box;font-size:9.5px;color:#0f172a;margin-bottom:8px;line-height:14px;">
            <div style="text-align:center;font-weight:500;">${formatDocDate(doc.date)}</div>
            <div style="text-align:center;font-weight:600;color:${deepTurquoise};">${esc(termsText)}</div>
            <div style="text-align:center;font-weight:500;">${formatDocDate(dueDate)}</div>
          </div>`
        : ""
    }

    ${
      rows
        ? `<table style="width:100%;border-collapse:collapse;margin-top:6px;font-size:9.5px;table-layout:fixed;">
            <thead><tr style="background:${deepTurquoise};height:32px;">
              <th style="width:36px;text-align:center;padding:8px 4px;vertical-align:middle !important;line-height:1.2;">#</th>
              ${
                showPhoto
                  ? `<th style="width:96px;text-align:center;padding:8px 4px;vertical-align:middle !important;line-height:1.2;">Photo</th>`
                  : ""
              }
              <th style="text-align:left;padding:8px 12px;vertical-align:middle !important;line-height:1.2;">Item &amp; Description</th>
              ${
                showHsn
                  ? `<th style="width:70px;text-align:center;padding:8px 4px;vertical-align:middle !important;line-height:1.2;">HSN/SAC</th>`
                  : ""
              }
              <th style="width:64px;text-align:center;padding:8px 6px;vertical-align:middle !important;line-height:1.2;">Qty</th>
              <th style="width:75px;text-align:right;padding:8px 8px;vertical-align:middle !important;line-height:1.2;">Rate</th>
              <th style="width:90px;text-align:right;padding:8px 10px;vertical-align:middle !important;line-height:1.2;">Amount</th>
            </tr></thead>
            <tbody>${rows}</tbody>
          </table>`
        : ""
    }

    <!-- Financial Totals Row -->
    <div class="avoid-break" style="display:flex;justify-content:space-between;align-items:center;margin-top:10px;gap:14px;">
      <div style="flex:1;max-width:440px;">
        ${
          totalInWords
            ? `<div style="display:inline-block;vertical-align:middle;padding:8px 14px;background:#f8fafc;border:1px solid #cbd5e1;border-radius:6px;box-sizing:border-box;font-size:9.5px;line-height:1.45;text-align:left;">
                <span style="color:#64748b;font-weight:600;margin-right:6px;">Total In Words:</span>
                <b style="color:${deepTurquoise};font-weight:700;">${esc(totalInWords)}</b>
              </div>`
            : ""
        }
        ${
          doc.notes
            ? `<div class="notes" style="margin-top:6px;font-size:8px;color:#475569;line-height:1.35;">
                <span style="font-weight:700;color:#334155;text-transform:uppercase;letter-spacing:0.04em;">Notes:</span> ${esc(doc.notes)}
              </div>`
            : ""
        }
      </div>

      <div style="width:230px;text-align:right;">
        <div style="display:inline-block;width:100%;font-size:9.5px;">
          ${totalsHtml}
        </div>
      </div>
    </div>

    <!-- 100% Advance Payment 5% Discount Disclaimer Callout (Quotes Only, Suppressed when offer is removed or excluded, never on delivery challans or invoices) -->
    ${
      isQuote &&
      !isInvoice &&
      !isChallan &&
      doc.includePrepaymentOffer !== false &&
      (doc.includePrepaymentOffer === true ||
        !doc.terms ||
        hasEarlyPaymentDiscountDisclaimer(doc.terms))
        ? `<div class="avoid-break" style="margin-top:6px;margin-bottom:4px;padding:5px 9px;background:#f0fdf4;border:1px dashed #16a34a;border-radius:4px;display:flex;align-items:center;justify-content:space-between;gap:8px;">
            <div style="display:flex;align-items:center;gap:6px;">
              <span style="font-size:11px;line-height:1;">✨</span>
              <span style="font-size:8px;color:#15803d;line-height:1.35;font-weight:600;">
                <strong style="font-weight:700;color:#166534;text-transform:uppercase;letter-spacing:0.03em;">Payment Incentive:</strong>
                Premake 100% payment to avail 5% discount + complimentary certified Shree Yantra worth ₹14,999 on stone product purchase value > ₹1 Lakh (excludes installation & chemicals).*
              </span>
            </div>
            <span style="font-size:7.5px;font-weight:700;color:#15803d;background:#dcfce7;border:1px solid #bbf7d0;padding:1.5px 5px;border-radius:3px;text-transform:uppercase;letter-spacing:0.04em;white-space:nowrap;">5% OFF ADVANCE</span>
          </div>`
        : ""
    }

    <!-- Terms & Conditions Section -->
    ${termsHtml}

    <!-- Unified Bank Details, UPI QR, and Authorized Signatory -->
    ${bankAndSignatoryBlock}

    ${galleryBlock}

    <div class="footer">
      ${esc(doc.footer ?? `${brand.company_name} — System Generated Document`)}
      ${!isCash && brand.pan ? ` · PAN: ${esc(brand.pan)}` : ""}
      ${brand.website ? ` · <a href="${esc(brand.website)}">${esc(brand.website)}</a>` : ""}
    </div>
  </div>
</body></html>`;
}

/** Render `doc` fully-branded to an HTML string (async, loads branding). */
export async function renderDocHtmlAsync(doc: PdfDoc): Promise<string> {
  const brand = await loadBranding();
  return renderDocHtml(doc, brand);
}

function openInNewTab(html: string, autoPrint: boolean, targetWindow?: Window | null) {
  // NOTE: `noopener` makes window.open() return null, which historically
  // caused Download/Preview PDF to appear "blank" — the write never
  // happened. We deliberately open without noopener so we can populate
  // the new tab, then null out `opener` inside the tab as a safety net.
  const w =
    targetWindow && !targetWindow.closed ? targetWindow : window.open("about:blank", "_blank");
  if (!w) {
    // Popup blocked — fall back to a Blob URL download so the user still
    // gets the document instead of a silent failure.
    const blob = new Blob([html], { type: "text/html;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.target = "_blank";
    a.rel = "noopener";
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
    return;
  }
  try {
    w.opener = null;
  } catch {
    /* ignore cross-origin */
  }
  w.document.open();
  w.document.write(html);
  w.document.close();
  if (autoPrint) {
    // Wait for images (logo/signature/QR) to load before triggering print;
    // otherwise the preview renders before the logo comes back and prints
    // a text-only header.
    const trigger = () => {
      try {
        w.focus();
        w.print();
      } catch {
        /* ignore */
      }
    };
    const imgs = Array.from(w.document.images);
    if (imgs.length === 0) {
      setTimeout(trigger, 250);
      return;
    }
    let remaining = imgs.length;
    const done = () => {
      if (--remaining <= 0) setTimeout(trigger, 150);
    };
    imgs.forEach((img) => {
      if (img.complete) done();
      else {
        img.addEventListener("load", done, { once: true });
        img.addEventListener("error", done, { once: true });
      }
    });
    // Hard timeout so a stuck image doesn't block the print dialog forever.
    setTimeout(trigger, 3500);
  }
}

async function getJsPdfConstructor() {
  const jspdfModule = await import("jspdf");
  return (
    jspdfModule.jsPDF ??
    (jspdfModule.default as unknown as { jsPDF?: typeof jspdfModule.jsPDF })?.jsPDF ??
    (jspdfModule.default as unknown as typeof jspdfModule.jsPDF)
  );
}

/**
 * Pure vector fallback generator using jsPDF.
 * Guarantees a 100% valid, uncorrupted binary PDF without relying on DOM/canvas.
 */
async function generateVectorPdfFallback(doc: PdfDoc): Promise<Blob> {
  const brand = await loadBranding().catch(() => DEFAULT_BRANDING);
  const from = doc.from ?? brandParty(brand);
  const JsPdf = await getJsPdfConstructor();
  const pdf = new JsPdf("p", "mm", "a4");

  const cleanAmount = (s: unknown) => String(s ?? "").replace(/₹/g, "Rs. ");

  // Top styling: Clean Zoho Books slate aesthetic
  const isCash = isCashDealDoc(doc);
  const isQuote = doc.kind === "quotation" || doc.kind === "estimate";
  const isJobworkQuote = isQuote && /job\s*work/i.test(doc.title || "");
  const isInvoice = doc.kind === "invoice";
  const titleText = isJobworkQuote
    ? "QUOTE FOR JOBWORK"
    : isQuote
      ? "QUOTE"
      : isInvoice
        ? "GST INVOICE"
        : (doc.title || doc.kind || "DOCUMENT").toUpperCase();

  // Company Name (Left)
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(16);
  pdf.setTextColor(17, 24, 39);
  pdf.text((brand.company_name || "STONE TECH").toUpperCase(), 15, 20);

  // Address & GSTIN (Left)
  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(8);
  pdf.setTextColor(71, 85, 105);
  let compY = 24.5;
  if (brand.address) {
    const addrLines = pdf.splitTextToSize(brand.address, 85);
    pdf.text(addrLines.slice(0, 3), 15, compY);
    compY += Math.min(addrLines.length, 3) * 3.5;
  }
  if (!isCash && brand.gstin) {
    pdf.setFont("helvetica", "bold");
    pdf.setTextColor(17, 24, 39);
    pdf.text(`GSTIN ${brand.gstin}`, 15, compY);
  }

  // Document Title & Number (Right)
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(20);
  pdf.setTextColor(8, 59, 67); // #083b43 deep turquoise
  pdf.text(titleText, 195, 20, { align: "right" });

  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(10);
  pdf.setTextColor(75, 85, 99);
  pdf.text(`${isQuote ? "# :" : isInvoice ? "Invoice#" : "# :"} ${doc.number || ""}`, 195, 26, {
    align: "right",
  });

  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(8);
  pdf.setTextColor(100, 116, 139);
  if (!isInvoice) {
    pdf.text(`${isQuote ? "Quote Date" : "Date"} : ${formatDocDate(doc.date)}`, 195, 30.5, {
      align: "right",
    });
    if (!isCash) {
      const posMeta = doc.meta?.find((m) => m.label.toLowerCase().includes("place of supply"));
      const placeOfSupply =
        posMeta?.value != null && String(posMeta.value).trim() !== ""
          ? String(posMeta.value)
          : (doc.to?.address || "").toLowerCase().includes("gujarat")
            ? "Gujarat (24)"
            : "Maharashtra (27)";
      pdf.text(`Place Of Supply : ${placeOfSupply}`, 195, 34.5, {
        align: "right",
      });
    }
  }

  // Divider
  let y = 38;
  pdf.setDrawColor(229, 231, 235);
  pdf.line(15, y, 195, y);

  // FROM Block (Left) & BILL TO Block (Right)
  y = 41;

  // FROM Block
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(8);
  pdf.setTextColor(100, 116, 139);
  pdf.text("FROM", 15, y);

  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(10.5);
  pdf.setTextColor(15, 23, 42);
  pdf.text(from.name || brand.company_name, 15, y + 4.5);

  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(8);
  pdf.setTextColor(71, 85, 105);
  let fromY = y + 8.5;
  if (from.address) {
    const addrLines = pdf.splitTextToSize(from.address, 80);
    pdf.text(addrLines, 15, fromY);
    fromY += addrLines.length * 3.5;
  }
  if (!isCash && from.gstin) {
    pdf.setFont("helvetica", "bold");
    pdf.text("GSTIN: ", 15, fromY);
    pdf.setFont("helvetica", "normal");
    pdf.text(from.gstin, 27, fromY);
    fromY += 3.5;
  }
  if (from.phone || brand.phone) {
    pdf.text(`Phone: ${from.phone || brand.phone}`, 15, fromY);
    fromY += 3.5;
  }
  if (from.email || brand.email) {
    pdf.text(`Email: ${from.email || brand.email}`, 15, fromY);
    fromY += 3.5;
  }
  if (from.website || brand.website) {
    pdf.text(`Web: ${from.website || brand.website}`, 15, fromY);
    fromY += 3.5;
  }

  // BILL TO Block
  let toY = y + 8.5;
  if (doc.to) {
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(8);
    pdf.setTextColor(100, 116, 139);
    pdf.text("BILL TO", 110, y);

    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(10.5);
    pdf.setTextColor(15, 23, 42);
    pdf.text(doc.to.name || "Customer", 110, y + 4.5);

    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(8);
    pdf.setTextColor(71, 85, 105);
    if (doc.to.address) {
      const addrLines = pdf.splitTextToSize(doc.to.address, 80);
      pdf.text(addrLines, 110, toY);
      toY += addrLines.length * 3.5;
    }
    if (!isCash && doc.to.gstin) {
      pdf.setFont("helvetica", "bold");
      pdf.text("GSTIN: ", 110, toY);
      pdf.setFont("helvetica", "normal");
      pdf.text(doc.to.gstin, 122, toY);
      toY += 3.5;
    }
    if (doc.to.phone) {
      pdf.text(`Phone: ${doc.to.phone}`, 110, toY);
      toY += 3.5;
    }
    if (doc.to.email) {
      pdf.text(`Email: ${doc.to.email}`, 110, toY);
      toY += 3.5;
    }
  }

  y = Math.max(fromY, toY) + 4;

  // Metadata items if any
  if (doc.meta && doc.meta.length > 0) {
    pdf.setDrawColor(229, 231, 235);
    pdf.setFillColor(248, 250, 252);
    pdf.roundedRect(15, y, 180, 10, 1.5, 1.5, "FD");
    let metaX = 20;
    pdf.setFontSize(8);
    for (const m of doc.meta.slice(0, 4)) {
      pdf.setTextColor(100, 116, 139);
      pdf.text(`${m.label}:`, metaX, y + 6);
      pdf.setTextColor(15, 23, 42);
      pdf.text(String(m.value ?? "—"), metaX + 22, y + 6);
      metaX += 42;
    }
    y += 14;
  }

  // Items Table Header - Centered vertically in deep turquoise bar (#083b43)
  const lines = doc.lines ?? [];
  const hasHsnInLines = !isCash && lines.some((l) => Boolean(l.hsn));

  const headerHeight = 7.5;
  pdf.setFillColor(8, 59, 67); // #083b43 deep turquoise Zoho signature
  pdf.roundedRect(15, y, 180, headerHeight, 0.5, 0.5, "F");

  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(8);
  pdf.setTextColor(255, 255, 255);
  const textY = y + headerHeight / 2;

  pdf.text("#", 18, textY, { align: "center", baseline: "middle" });
  pdf.text("ITEM & DESCRIPTION", 24, textY, { baseline: "middle" });
  if (hasHsnInLines) {
    pdf.text("HSN/SAC", 110, textY, { align: "center", baseline: "middle" });
    pdf.text("QTY", 130, textY, { align: "right", baseline: "middle" });
    pdf.text("UNIT", 142, textY, { align: "center", baseline: "middle" });
    pdf.text("RATE", 166, textY, { align: "right", baseline: "middle" });
    pdf.text("AMOUNT", 192, textY, { align: "right", baseline: "middle" });
  } else {
    pdf.text("QTY", 125, textY, { align: "right", baseline: "middle" });
    pdf.text("UNIT", 138, textY, { align: "center", baseline: "middle" });
    pdf.text("RATE", 166, textY, { align: "right", baseline: "middle" });
    pdf.text("AMOUNT", 192, textY, { align: "right", baseline: "middle" });
  }

  y += headerHeight;
  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(8.5);
  pdf.setTextColor(15, 23, 42);

  for (let i = 0; i < lines.length; i++) {
    const l = lines[i];
    if (y > 250) {
      pdf.addPage();
      y = 20;
    }
    y += 6;
    pdf.text(String(i + 1), 18, y, { align: "center" });
    if (hasHsnInLines) {
      pdf.text(l.label ? l.label.slice(0, 38) : "—", 24, y);
      pdf.text(l.hsn ? String(l.hsn) : "—", 110, y, { align: "center" });
      pdf.text(String(l.qty ?? ""), 130, y, { align: "right" });
      pdf.text(String(l.unit ?? ""), 142, y, { align: "center" });
      pdf.text(cleanAmount(l.rate), 166, y, { align: "right" });
      pdf.text(cleanAmount(l.amount), 192, y, { align: "right" });
    } else {
      pdf.text(l.label ? l.label.slice(0, 45) : "—", 24, y);
      pdf.text(String(l.qty ?? ""), 125, y, { align: "right" });
      pdf.text(String(l.unit ?? ""), 138, y, { align: "center" });
      pdf.text(cleanAmount(l.rate), 166, y, { align: "right" });
      pdf.text(cleanAmount(l.amount), 192, y, { align: "right" });
    }

    if (l.notes) {
      y += 4;
      pdf.setFontSize(7.5);
      pdf.setTextColor(100, 116, 139);
      pdf.text(l.notes.slice(0, 70), 24, y);
      pdf.setFontSize(8.5);
      pdf.setTextColor(15, 23, 42);
    }

    pdf.setDrawColor(241, 245, 249);
    pdf.line(15, y + 2, 195, y + 2);
  }

  y += 6;
  // Totals - strictly remove any balance or payment lines from invoices
  let totals = (doc.totals ?? []).filter((t) => {
    const lbl = (t.label || "").toLowerCase().trim();
    if (lbl.includes("balance")) return false;
    if (isInvoice && (lbl.includes("amount paid") || lbl.includes("paid"))) {
      return false;
    }
    const isTax =
      lbl.includes("tax") ||
      lbl.includes("gst") ||
      lbl.includes("cgst") ||
      lbl.includes("sgst") ||
      lbl.includes("igst") ||
      lbl.includes("vat");
    if (isTax) {
      if (isCash) return false;
      const num = parseFloat(String(t.value ?? "").replace(/[^0-9.-]/g, ""));
      if (isNaN(num) || num <= 0) return false;
    }
    return true;
  });

  if (isCash && totals.length === 2) {
    const first = totals[0];
    const second = totals[1];
    const firstLbl = (first.label || "").toLowerCase();
    const secondLbl = (second.label || "").toLowerCase();
    if (
      firstLbl.includes("subtotal") &&
      secondLbl.includes("total") &&
      first.value === second.value
    ) {
      totals = [second];
    }
  }
  for (let i = 0; i < totals.length; i++) {
    const t = totals[i];
    if (y > 255) {
      pdf.addPage();
      y = 20;
    }
    const isLast = i === totals.length - 1;
    pdf.setFont("helvetica", isLast ? "bold" : "normal");
    pdf.setFontSize(isLast ? 10 : 8.5);
    pdf.setTextColor(15, 23, 42);
    pdf.text(`${t.label}:`, 150, y, { align: "right" });
    pdf.text(cleanAmount(t.value), 190, y, { align: "right" });
    y += isLast ? 7 : 5;
  }

  // Total in Words
  const totalMeta =
    totals.find((t) => {
      const l = t.label.toLowerCase().trim();
      return (
        l === "total" ||
        l === "grand total" ||
        l === "total amount" ||
        l === "net total" ||
        l.includes("total")
      );
    }) || totals[(totals.length ?? 1) - 1];
  if (totalMeta && totalMeta.value) {
    const rawNum = parseFloat(String(totalMeta.value).replace(/[^0-9.-]/g, ""));
    if (!isNaN(rawNum) && rawNum > 0) {
      const words = amountToIndianWords(rawNum);
      pdf.setFont("helvetica", "normal");
      pdf.setFontSize(7.5);
      pdf.setTextColor(100, 116, 139);
      pdf.text("Total In Words:", 15, y);
      pdf.setFont("helvetica", "bold");
      pdf.setTextColor(15, 23, 42);
      pdf.text(words, 36, y);
      y += 6;
    }
  }

  // Payment Details & Signatory
  y = Math.max(y + 2, 230);
  if (y > 250) {
    pdf.addPage();
    y = 20;
  }

  if (!isCash) {
    const upiId = brand.upi_id || STONE_TECH_UPI_ID;
    const hasBankDetails = brand.bank_name || brand.bank_account_number || upiId;
    if (hasBankDetails) {
      pdf.setDrawColor(229, 231, 235);
      pdf.setFillColor(248, 250, 252);
      pdf.roundedRect(15, y, 115, 34, 1.5, 1.5, "FD");

      pdf.setFont("helvetica", "bold");
      pdf.setFontSize(7.5);
      pdf.setTextColor(100, 116, 139);
      pdf.text("BANK & PAYMENT DETAILS", 18, y + 4.5);

      pdf.setFont("helvetica", "normal");
      pdf.setFontSize(7.5);
      pdf.setTextColor(15, 23, 42);
      let bankY = y + 9;
      pdf.text(`A/C Name: ${(brand.company_name || "STONE TECH").toUpperCase()}`, 18, bankY);
      bankY += 3.8;
      pdf.text(`Bank: ${(brand.bank_name || "Bank of Baroda").toUpperCase()}`, 18, bankY);
      bankY += 3.8;
      pdf.text(
        `Branch: ${(brand.bank_branch || "Chandlodiya, Ahmedabad").toUpperCase()}`,
        18,
        bankY,
      );
      bankY += 3.8;
      pdf.text(`A/C No: ${brand.bank_account_number || "53130200000136"}`, 18, bankY);
      bankY += 3.8;
      pdf.text(`IFS Code: ${brand.bank_ifsc || "BARB0CHAAHM"}`, 18, bankY);
      bankY += 3.8;
      if (upiId) {
        pdf.setFont("helvetica", "bold");
        pdf.setTextColor(13, 148, 136); // teal-600
        pdf.text(`UPI ID: ${upiId}`, 18, bankY);
        pdf.setFont("helvetica", "normal");
        pdf.setTextColor(15, 23, 42);
      }

      if (brand.company_name !== DEMO_COMPANY_NAME) {
        try {
          pdf.addImage(STONE_TECH_UPI_QR_DATA_URL, "PNG", 92, y + 4, 23, 23);
          pdf.setFont("helvetica", "bold");
          pdf.setFontSize(5);
          pdf.setTextColor(100, 116, 139);
          pdf.text("SCAN TO PAY (UPI)", 103.5, y + 30, { align: "center" });
        } catch {
          /* image add fallback */
        }
      }
    }

    // Authorized Signatory
    let sigAdded = false;
    if (brand.company_name !== DEMO_COMPANY_NAME) {
      try {
        pdf.addImage(STONE_TECH_SIGNATURE_DATA_URL, "PNG", 145, y + 1, 50, 26);
        pdf.setFont("helvetica", "normal");
        pdf.setFontSize(7.5);
        pdf.setTextColor(100, 116, 139);
        pdf.text("Authorized Signatory", 195, y + 28, { align: "right" });
        sigAdded = true;
      } catch {
        /* fallback to text */
      }
    }

    if (!sigAdded) {
      pdf.setFont("helvetica", "bold");
      pdf.setFontSize(8);
      pdf.setTextColor(8, 59, 67); // #083b43 deep turquoise
      pdf.text(`FOR: ${(brand.company_name || "STONE TECH").toUpperCase()}`, 195, y + 4.5, {
        align: "right",
      });

      pdf.setFont("helvetica", "bold");
      pdf.setFontSize(8.5);
      pdf.setTextColor(15, 23, 42);
      pdf.text("PROPRIETOR", 195, y + 20, { align: "right" });
      pdf.setFont("helvetica", "normal");
      pdf.setFontSize(7.5);
      pdf.setTextColor(100, 116, 139);
      pdf.text("Authorized Signature", 195, y + 25, { align: "right" });
    }
  }

  // Terms & Notes
  const effectivePdfTerms =
    isCash && !isInvoice ? ensureTermsHaveCashDealGstClause(doc.terms) : doc.terms;

  if (effectivePdfTerms || doc.notes) {
    y += 30;
    if (y < 275) {
      pdf.setFont("helvetica", "bold");
      pdf.setFontSize(7.5);
      pdf.setTextColor(100, 116, 139);
      pdf.text("TERMS & NOTES", 15, y);
      pdf.setFont("helvetica", "normal");
      pdf.setFontSize(7);
      pdf.setTextColor(71, 85, 105);
      const textContent = [doc.notes, effectivePdfTerms].filter(Boolean).join("\n");
      const termLines = pdf.splitTextToSize(textContent, 175);
      pdf.text(termLines.slice(0, 4), 15, y + 4);
    }
  }

  // Centered Footer
  pdf.setFont("helvetica", "normal");
  pdf.setFontSize(7);
  pdf.setTextColor(100, 116, 139);
  const footerText = `${brand.company_name} — System Generated Document${!isCash && brand.pan ? ` · PAN: ${brand.pan}` : ""}${brand.website ? ` · ${brand.website}` : ""}`;
  pdf.text(footerText, 105, 290, { align: "center" });

  return pdf.output("blob");
}

/**
 * Generates an actual binary PDF Blob for the document.
 * Uses jsPDF and html2canvas with graceful fallback.
 * NEVER returns an HTML blob under an application/pdf MIME type.
 */
export async function generatePdfBlob(doc: PdfDoc): Promise<Blob> {
  const html = await renderDocHtmlAsync(doc);
  if (typeof document === "undefined") {
    return generateVectorPdfFallback(doc);
  }

  // Create isolated offscreen iframe to shield html2canvas from host Tailwind v4 CSS
  const iframe = document.createElement("iframe");
  iframe.style.position = "fixed";
  iframe.style.left = "-9999px";
  iframe.style.top = "0";
  iframe.style.width = "794px";
  iframe.style.height = "1200px";
  iframe.style.border = "none";
  iframe.style.backgroundColor = "#ffffff";
  document.body.appendChild(iframe);

  try {
    const iframeDoc = iframe.contentDocument || iframe.contentWindow?.document;
    if (!iframeDoc) {
      return await generateVectorPdfFallback(doc);
    }

    // Strip out toolbar before writing to avoid any layout shifts or artifacts
    const printHtml = html.replace(/<div class="toolbar no-print">[\s\S]*?<\/div>/, "");

    iframeDoc.open();
    iframeDoc.write(printHtml);
    iframeDoc.close();

    const sheetEl = (iframeDoc.querySelector(".sheet") as HTMLElement) || iframeDoc.body;

    // Reset iframe window and body scrolling to guarantee top-left (0,0) alignment
    if (iframe.contentWindow) {
      iframe.contentWindow.scrollTo(0, 0);
    }
    iframeDoc.body.style.margin = "0";
    iframeDoc.body.style.padding = "0";

    // Wait for all images inside sheetEl to finish loading
    const images = Array.from(sheetEl.querySelectorAll("img"));
    await Promise.all(
      images.map((img) => {
        img.crossOrigin = "anonymous";
        if (img.complete && img.naturalHeight !== 0) return Promise.resolve();
        return new Promise<void>((resolve) => {
          img.onload = () => resolve();
          img.onerror = () => resolve();
          setTimeout(() => resolve(), 2500);
        });
      }),
    );

    // Wait for document fonts if supported
    if (iframeDoc.fonts) {
      await iframeDoc.fonts.ready.catch(() => {});
    }

    // Brief tick to ensure full layout rendering
    await new Promise((r) => setTimeout(r, 60));

    const html2canvasModule = await import("html2canvas");
    const html2canvas = html2canvasModule.default ?? html2canvasModule;
    const JsPdf = await getJsPdfConstructor();

    let canvas: HTMLCanvasElement;
    try {
      canvas = await html2canvas(sheetEl, {
        scale: 2.8,
        useCORS: true,
        allowTaint: false,
        logging: false,
        backgroundColor: "#ffffff",
        windowWidth: 794,
        scrollX: 0,
        scrollY: 0,
        x: 0,
        y: 0,
      });
    } catch {
      // If external images fail CORS, hide them and capture layout
      sheetEl.querySelectorAll("img").forEach((img) => {
        (img as HTMLElement).style.display = "none";
      });
      canvas = await html2canvas(sheetEl, {
        scale: 2.8,
        useCORS: false,
        allowTaint: false,
        logging: false,
        backgroundColor: "#ffffff",
        windowWidth: 794,
        scrollX: 0,
        scrollY: 0,
        x: 0,
        y: 0,
      });
    }

    const pdf = new JsPdf({
      orientation: "p",
      unit: "mm",
      format: "a4",
      compress: true,
    });
    const pdfWidth = 210;
    const pdfHeight = 297;
    // A4 height in canvas pixels based on current width aspect ratio
    const pageCanvasHeight = (pdfHeight * canvas.width) / pdfWidth;

    // 1. Single Page Document (Fits within 1 A4 page with 2% tolerance)
    if (canvas.height <= pageCanvasHeight * 1.02) {
      // Export as crisp ultra-high-definition JPEG (0.96) with lossless stream embedding so zoom doesn't blur
      const imgData = canvas.toDataURL("image/jpeg", 0.96);
      const imgHeightMm = (canvas.height * pdfWidth) / canvas.width;
      pdf.addImage(imgData, "JPEG", 0, 0, pdfWidth, imgHeightMm, undefined, "NONE");
      const outputBlob = pdf.output("blob");
      if (outputBlob.size > 100) return outputBlob;
      return await generateVectorPdfFallback(doc);
    }

    // 2. Multi-Page Document: Slices cleanly at element boundaries (never cuts rows or boxes in half)
    const sheetRect = sheetEl.getBoundingClientRect();
    const candidateEls = Array.from(
      sheetEl.querySelectorAll("tbody tr, .avoid-break, .terms, .bank-signatory-block, .footer"),
    ) as HTMLElement[];

    const candidateBottoms: number[] = [];
    for (const el of candidateEls) {
      const rect = el.getBoundingClientRect();
      const bottomInCanvasPx = (rect.bottom - sheetRect.top) * (canvas.height / sheetRect.height);
      if (bottomInCanvasPx > 0 && bottomInCanvasPx < canvas.height) {
        candidateBottoms.push(bottomInCanvasPx);
      }
    }
    candidateBottoms.sort((a, b) => a - b);

    // Compute clean split points
    const splitYs: number[] = [];
    let currentY = 0;
    while (canvas.height - currentY > pageCanvasHeight * 1.02) {
      const targetY = currentY + pageCanvasHeight * 0.96;
      const minY = currentY + pageCanvasHeight * 0.6;

      let bestSplit = -1;
      for (const b of candidateBottoms) {
        if (b <= targetY && b >= minY) {
          if (b > bestSplit) bestSplit = b;
        }
      }

      const splitPoint = bestSplit > 0 ? Math.round(bestSplit) : Math.round(targetY);
      splitYs.push(splitPoint);
      currentY = splitPoint;
    }

    // Render each page slice onto its own canvas and add to PDF
    let sliceTop = 0;
    for (let p = 0; p <= splitYs.length; p++) {
      const sliceBottom = p < splitYs.length ? splitYs[p] : canvas.height;
      const sliceHeight = sliceBottom - sliceTop;
      if (sliceHeight <= 0) continue;

      if (p > 0) {
        pdf.addPage();
      }

      const pageCanvas = document.createElement("canvas");
      pageCanvas.width = canvas.width;
      pageCanvas.height = sliceHeight;
      const ctx = pageCanvas.getContext("2d");
      if (ctx) {
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(0, 0, pageCanvas.width, pageCanvas.height);
        ctx.drawImage(
          canvas,
          0,
          sliceTop,
          canvas.width,
          sliceHeight,
          0,
          0,
          canvas.width,
          sliceHeight,
        );
      }

      const sliceData = pageCanvas.toDataURL("image/jpeg", 0.96);
      const sliceHeightMm = (sliceHeight * pdfWidth) / canvas.width;
      pdf.addImage(sliceData, "JPEG", 0, 0, pdfWidth, sliceHeightMm, undefined, "NONE");

      sliceTop = sliceBottom;
    }

    const outputBlob = pdf.output("blob");
    if (outputBlob.size > 100) {
      return outputBlob;
    }
    return await generateVectorPdfFallback(doc);
  } catch (err) {
    console.warn("Canvas PDF generation failed, generating clean vector PDF:", err);
    return await generateVectorPdfFallback(doc);
  } finally {
    if (iframe.parentNode) {
      iframe.parentNode.removeChild(iframe);
    }
  }
}

/** Open the branded document in a new tab (no print dialog). */
export async function previewPdf(doc: PdfDoc, targetWindow?: Window | null): Promise<void> {
  openInNewTab(await renderDocHtmlAsync(doc), false, targetWindow);
}

/** Open the branded document and trigger the print dialog. */
export async function printPdf(doc: PdfDoc, targetWindow?: Window | null): Promise<void> {
  openInNewTab(await renderDocHtmlAsync(doc), true, targetWindow);
}

/**
 * Download document: downloads the full self-contained PDF file
 * directly without opening a disruptive system print dialog.
 */
export async function downloadPdf(doc: PdfDoc, _targetWindow?: Window | null): Promise<void> {
  try {
    const blob = await generatePdfBlob(doc);
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    const safeTitle = (doc.title || doc.kind || "document").replace(/[^a-zA-Z0-9_-]/g, "_");
    const safeNumber = (doc.number || "").replace(/[^a-zA-Z0-9_-]/g, "_");
    a.download = `${safeTitle}_${safeNumber || "doc"}.pdf`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 30_000);
  } catch {
    printPdf(doc);
  }
}
