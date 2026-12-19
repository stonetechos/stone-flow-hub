/**
 * Document Communication Engine — single source of truth for turning any
 * ERP document into a branded `PdfDoc` for Preview / Print / Download PDF
 * / Email. Every module (Estimate, Quotation, Sales Order, Purchase Order,
 * Invoice, Receipt, Delivery Challan) goes through this file.
 *
 * DO NOT add per-module renderers elsewhere — extend the switch here.
 */
import { formatInr, formatDisplayDate } from "@/lib/format";
import type { PdfDoc, PdfLine, PdfMeta, PdfParty } from "@/lib/pdf/generator";
import { loadBranding, DEFAULT_BRANDING, type BrandingConfig } from "@/lib/branding";

import { getEstimate, getEstimateItems, getEstimateSchedule } from "@/lib/estimates/api";
import { getQuote, getQuoteItems } from "@/lib/quotes/api";
import {
  resolveAllQuoteImages,
  getLineItemImage,
  getLineItemImages,
  resolveAllInvoiceImages,
} from "@/lib/quotes/quote-images";
import {
  detectClientProvidedSlabFromItems,
  detectDealScopeFromItems,
  ensureTermsHaveEarlyPaymentOffer,
  stripEarlyPaymentOffer,
  ensureTermsHaveCashDealGstClause,
  stripCashDealGstClause,
  hasEarlyPaymentDiscountDisclaimer,
  generateQuoteTerms,
  ADVANCE_PAYMENT_THRESHOLD_INR,
  buildPaymentTermsTerm,
  updatePaymentTermInTerms,
  hasUnderFiftyThousandMandatoryPayment,
} from "@/lib/quotes/terms";
import { getQuoteSaleMode } from "@/lib/quotes/sale-mode";
import { findCatalogItemByNameOrCode } from "@/lib/quotes/catalog";
import { categorizeQuoteItem } from "@/lib/quotes/quoteCategories";
import { getInvoice, getInvoiceItems } from "@/lib/invoices/api";
import { getReceipt, getReceiptAllocations } from "@/lib/receipts/api";
import { RECEIPT_METHOD_LABELS, type ReceiptMethod } from "@/lib/receipts/schema";
import { getCustomerLedgerSummary } from "@/lib/customer-ledger/api";
import { getSalesOrder, listSalesOrderItems } from "@/lib/sales-orders/api";
import { getPurchaseOrder } from "@/lib/purchase-orders/api";
import { getDispatch, listDispatchItems } from "@/lib/dispatch/api";
import { supabase } from "@/integrations/supabase/client";

export type DocumentEntity =
  | "estimate"
  | "quote"
  | "sales_order"
  | "purchase_order"
  | "invoice"
  | "receipt"
  | "delivery_challan";

export interface DocumentEntityMeta {
  /** Recipient display name (customer / vendor). */
  toName: string;
  /** Best-known recipient email (customer.primary_email / vendor.email). */
  toEmail: string | null;
  /**
   * Best-known recipient phone (customer.primary_phone / vendor.mobile_number).
   * Used to prefill the WhatsApp Foundation (Goal 6) send path — see
   * `renderDocWhatsAppText` below and `SendDocumentEmailDialog`.
   */
  toPhone: string | null;
  /** Document number used in email subject etc. */
  docNumber: string;
  customerId: string | null;
  vendorId: string | null;
  projectId: string | null;
}

export interface BuiltDocument {
  doc: PdfDoc;
  meta: DocumentEntityMeta;
}

function inr(n: number | string | null | undefined) {
  const v = typeof n === "string" ? Number(n) : (n ?? 0);
  return formatInr(Number.isFinite(v) ? v : 0);
}

/** Formats unit rates preserving up to 2 decimals (e.g. 37.25 -> ₹37.25, 165 -> ₹165). */
function inrRate(n: number | string | null | undefined) {
  const v = typeof n === "string" ? Number(n) : (n ?? 0);
  const safe = Number.isFinite(v) ? v : 0;
  const hasDecimals = Math.abs(safe - Math.round(safe)) > 1e-9;
  if (!hasDecimals) return formatInr(safe);
  return (
    "₹" +
    safe.toLocaleString("en-IN", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })
  );
}

function num(n: number | string | null | undefined): number {
  const v = typeof n === "string" ? Number(n) : (n ?? 0);
  return Number.isFinite(v) ? Number(v) : 0;
}

/**
 * Build GST breakdown rows from item aggregates. Returns [] when no item
 * carries CGST/SGST/IGST — historical rows fall back to the legacy single
 * "Tax" line the caller passes in. Never fabricates statutory values.
 */
type GstItem = {
  cgst_amount?: number | string | null;
  sgst_amount?: number | string | null;
  igst_amount?: number | string | null;
};
function gstTotalsFromItems(items: ReadonlyArray<GstItem>): PdfMeta[] {
  const has = items.some(
    (it) => it.cgst_amount != null || it.sgst_amount != null || it.igst_amount != null,
  );
  if (!has) return [];
  const cgst = items.reduce((s, it) => s + num(it.cgst_amount), 0);
  const sgst = items.reduce((s, it) => s + num(it.sgst_amount), 0);
  const igst = items.reduce((s, it) => s + num(it.igst_amount), 0);
  const out: PdfMeta[] = [];
  if (cgst > 0) out.push({ label: "CGST", value: inr(cgst) });
  if (sgst > 0) out.push({ label: "SGST", value: inr(sgst) });
  if (igst > 0) out.push({ label: "IGST", value: inr(igst) });
  return out;
}

async function fetchCustomer(id: string | null | undefined) {
  if (!id) return null;
  const { data } = await supabase
    .from("customers")
    .select(
      "id,name,primary_email,primary_phone,whatsapp,billing_address,city,state,pincode,gst_number",
    )
    .eq("id", id)
    .maybeSingle();
  return data ?? null;
}
async function fetchVendor(id: string | null | undefined) {
  if (!id) return null;
  const { data } = await supabase
    .from("vendors")
    .select("id,company_name,email,mobile_number,address,city,state,pincode,gst_number")
    .eq("id", id)
    .maybeSingle();
  return data ?? null;
}

function customerParty(
  c: {
    name: string;
    billing_address: string | null;
    city: string | null;
    state: string | null;
    pincode: string | null;
    gst_number: string | null;
    primary_email: string | null;
    primary_phone: string | null;
  } | null,
): PdfParty {
  if (!c) return { name: "—" };
  const parts = [c.billing_address, [c.city, c.state, c.pincode].filter(Boolean).join(", ")].filter(
    (s): s is string => Boolean(s && s.trim()),
  );
  return {
    name: c.name,
    address: parts.join("\n") || undefined,
    gstin: c.gst_number ?? undefined,
    email: c.primary_email ?? undefined,
    phone: c.primary_phone ?? undefined,
  };
}

function customerPhone(
  c: { primary_phone?: string | null; whatsapp?: string | null } | null,
): string | null {
  return c?.whatsapp?.trim() || c?.primary_phone?.trim() || null;
}

function vendorParty(
  v: {
    company_name: string;
    address: string | null;
    city: string | null;
    state: string | null;
    pincode: string | null;
    gst_number: string | null;
    email: string | null;
    mobile_number: string | null;
  } | null,
): PdfParty {
  if (!v) return { name: "—" };
  const parts = [v.address, [v.city, v.state, v.pincode].filter(Boolean).join(", ")].filter(
    (s): s is string => Boolean(s && s.trim()),
  );
  return {
    name: v.company_name,
    address: parts.join("\n") || undefined,
    gstin: v.gst_number ?? undefined,
    email: v.email ?? undefined,
    phone: v.mobile_number ?? undefined,
  };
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

/** Build a fully-populated PdfDoc from live ERP data. */
export async function buildDocument(entity: DocumentEntity, id: string): Promise<BuiltDocument> {
  const brand = await loadBranding().catch(() => DEFAULT_BRANDING);
  const companyFrom = brandParty(brand);

  switch (entity) {
    case "estimate": {
      const e = await getEstimate(id);
      if (!e) throw new Error("Estimate not found");
      const items = await getEstimateItems(id);
      const schedule = await getEstimateSchedule(id);
      const cust = await fetchCustomer(e.customer_id);
      const lines: PdfLine[] = items.map((it) => {
        const itemPreTax = Number(it.quantity ?? 0) * Number(it.unit_price ?? 0);
        return {
          label: it.description,
          notes: (it as { notes?: string | null }).notes ?? undefined,
          hsn: (it as { hsn_sac?: string | null }).hsn_sac ?? undefined,
          qty: it.quantity ?? "",
          unit: it.unit ?? "",
          rate: inrRate(it.unit_price),
          amount: inr(itemPreTax),
        };
      });
      const gstSplit = gstTotalsFromItems(items as unknown as GstItem[]);
      const totals: PdfMeta[] = [
        { label: "Subtotal", value: inr(e.subtotal) },
        ...(Number(e.margin_amount) > 0
          ? [{ label: `Margin (${e.margin_pct}%)`, value: inr(e.margin_amount) }]
          : []),
        ...(gstSplit.length
          ? gstSplit
          : [{ label: `GST (${e.gst_pct}%)`, value: inr(e.gst_amount) }]),
        { label: "Total", value: inr(e.total) },
      ];
      const schedNotes = schedule.length
        ? "Payment schedule: " +
          schedule.map((s) => `${s.label} ${s.pct}% (${inr(s.amount)})`).join(" · ")
        : "";
      return {
        doc: {
          kind: "estimate",
          title: "Estimate",
          number: e.estimate_no,
          date: e.created_at?.slice(0, 10) ?? "",
          from: companyFrom,
          to: customerParty(cust),
          meta: [
            { label: "Project", value: e.project?.name ?? "—" },
            { label: "Valid until", value: e.valid_until ?? "—" },
          ],
          lines,
          totals,
          notes: [schedNotes, e.notes ?? ""].filter(Boolean).join("\n\n") || undefined,
          terms: e.terms ?? undefined,
        },
        meta: {
          toName: cust?.name ?? "—",
          toEmail: cust?.primary_email ?? null,
          toPhone: customerPhone(cust),
          docNumber: e.estimate_no,
          customerId: e.customer_id,
          vendorId: null,
          projectId: e.project_id,
        },
      };
    }

    case "quote": {
      const q = await getQuote(id);
      if (!q) throw new Error("Quotation not found");
      const items = await getQuoteItems(id);
      const cust = await fetchCustomer(q.customer_id);
      const imageMap = await resolveAllQuoteImages(q, items);

      const saleMode = getQuoteSaleMode(q);
      const isCashDeal =
        saleMode === "cash" || (q.notes?.toLowerCase().includes("cash deal") ?? false);

      const wf = (q.workflow_state as Record<string, unknown> | null) ?? {};
      const wallEst = (q.wall_estimate ?? wf.wall_estimate) as Record<string, unknown> | null;
      const walls = (Array.isArray(wallEst?.walls) ? wallEst.walls : []) as Array<{
        id: string;
        name: string;
        height: number;
        length: number;
        unit: string;
        sqft: number;
      }>;
      const prods = (Array.isArray(wallEst?.products) ? wallEst.products : []) as Array<{
        id: string;
        wallId: string;
        productName: string;
        wastagePct?: number;
      }>;

      const matchedWallIds = new Set<string>();

      const lines: PdfLine[] = items.map((it) => {
        const itemPreTax = Number(it.quantity ?? 0) * Number(it.unit_price ?? 0);
        let label = it.description ?? "";
        let notes = (it as { notes?: string | null }).notes ?? undefined;
        const hsn = isCashDeal
          ? undefined
          : ((it as { hsn_sac?: string | null }).hsn_sac ?? undefined);

        // 1. Check if this line item matches a defined wall or floor from wall_estimate
        let matchedWall = walls.find((w) => {
          if (matchedWallIds.has(w.id)) return false;
          const wn = w.name.toLowerCase();
          const d = (it.description || "").toLowerCase();
          const n = (notes || "").toLowerCase();
          return d.includes(`(${wn})`) || n.includes(`wall: ${wn}`) || n.includes(`floor: ${wn}`);
        });

        // Fallback: match sequential stone cladding products to unmatched walls/floors
        if (!matchedWall && categorizeQuoteItem(it) === "product") {
          matchedWall = walls.find((w) => !matchedWallIds.has(w.id));
        }

        if (matchedWall) {
          matchedWallIds.add(matchedWall.id);
          const matchedProd = prods.find((p) => p.wallId === matchedWall!.id);
          const waste = matchedProd?.wastagePct ?? 5;
          const isFloor =
            (matchedWall as { surfaceType?: string }).surfaceType === "floor" ||
            matchedWall.name.toLowerCase().includes("floor");
          const surfacePrefix = isFloor ? "Floor" : "Wall";
          const dimLabel = isFloor
            ? `${matchedWall.length}×${matchedWall.height}`
            : `${matchedWall.height}×${matchedWall.length}`;
          const wallNote = `${surfacePrefix}: ${matchedWall.name} · ${dimLabel} ${matchedWall.unit} (${matchedWall.sqft} sq.ft) · Wastage: ${waste}%`;

          // Ensure surface detail is present in notes
          if (
            !notes ||
            (!notes.toLowerCase().includes("wall:") && !notes.toLowerCase().includes("floor:"))
          ) {
            notes = notes ? `${notes}\n${wallNote}` : wallNote;
          }

          // 2. Resolve product code: check notes for "Catalog Code: ...", or check description, or search catalog
          const codeMatch =
            notes?.match(/Catalog Code:\s*(ST-WC-[A-Za-z0-9_-]+)/i) ||
            label.match(/(ST-WC-[A-Za-z0-9_-]+)/i);
          let resolvedCode = codeMatch ? codeMatch[1] : undefined;

          if (!resolvedCode) {
            // Strip any trailing wall name suffix in parentheses e.g. " (Compound Wall)"
            const cleanName = label.replace(/\s*\([^)]*\)\s*$/, "").trim();
            const foundCat =
              findCatalogItemByNameOrCode(cleanName) ||
              findCatalogItemByNameOrCode(matchedProd?.productName || "");
            if (foundCat?.code) {
              resolvedCode = foundCat.code;
            }
          }

          if (resolvedCode) {
            // Mention only the code as the product's name
            label = resolvedCode;
            // Clean redundant "Catalog Code: ST-WC-XXX" from notes since code is now the label
            notes = notes
              ?.replace(new RegExp(`Catalog Code:\\s*${resolvedCode}`, "gi"), "")
              .replace(/\n\s*\n/g, "\n")
              .trim();
          } else {
            // If no catalog code found, clean redundant wall name from title since wall details is in notes
            label = label.replace(new RegExp(`\\s*\\(${matchedWall.name}\\)\\s*`, "i"), "").trim();
          }
        }

        return {
          label,
          notes: notes || undefined,
          hsn,
          qty: it.quantity,
          unit: it.unit ?? "",
          rate: inrRate(it.unit_price),
          amount: inr(itemPreTax),
          image: getLineItemImage(it, imageMap),
          images: getLineItemImages(it, imageMap),
        };
      });

      // Collect all visual specs (line items + attached wall/product references)
      const visualSpecs: Array<{ url: string; label: string; caption?: string }> = [];
      const seenSpecUrls = new Set<string>();

      for (const line of lines) {
        const itemUrls = [line.image, ...(line.images ?? [])].filter(Boolean) as string[];
        for (const u of itemUrls) {
          if (!seenSpecUrls.has(u)) {
            seenSpecUrls.add(u);
            visualSpecs.push({ url: u, label: line.label, caption: "Product Specification" });
          }
        }
      }

      for (const [key, val] of imageMap.entries()) {
        if (!val || val === "__none__" || val === "none" || key.endsWith("_all")) continue;
        if (!seenSpecUrls.has(val)) {
          seenSpecUrls.add(val);
          const isAtt = key.startsWith("att_") || key.startsWith("file_");
          const isMural = key === "mural";
          const label = isMural
            ? "Mural Design / Wall Artwork Reference"
            : isAtt
              ? "Architectural Site / Wall Reference Photo"
              : key;
          visualSpecs.push({
            url: val,
            label,
            caption: isAtt ? "Site Reference" : "Specification Sample",
          });
        }
      }
      const gstSplit = gstTotalsFromItems(items as unknown as GstItem[]);
      const discountVal = wf.discount_amount ?? wf.discount;
      const discountAmount =
        discountVal !== undefined && discountVal !== null && !isNaN(Number(discountVal))
          ? Number(discountVal)
          : 0;

      const totals: PdfMeta[] = isCashDeal
        ? [
            ...(discountAmount > 0 ||
            (Number(q.subtotal) !== Number(q.total) && Number(q.subtotal) > 0)
              ? [{ label: "Subtotal", value: inr(q.subtotal) }]
              : []),
            ...(discountAmount > 0
              ? [{ label: "Discount", value: `- ${inr(discountAmount)}` }]
              : []),
            { label: "Total", value: inr(q.total) },
          ]
        : [
            { label: "Subtotal", value: inr(q.subtotal) },
            ...(gstSplit.length ? gstSplit : [{ label: "Tax", value: inr(q.tax_amount) }]),
            ...(discountAmount > 0
              ? [{ label: "Discount", value: `- ${inr(discountAmount)}` }]
              : []),
            { label: "Total", value: inr(q.total) },
          ];
      const scope = detectDealScopeFromItems(items);
      const rawTerms = q.terms && q.terms.trim() ? q.terms.trim() : null;
      const isClientSlab =
        Boolean(wf.client_provided_slab) ||
        detectClientProvidedSlabFromItems(items, q.wall_estimate, rawTerms);
      const termsHasOffer = hasEarlyPaymentDiscountDisclaimer(rawTerms);
      const includePrepaymentOffer =
        wf.include_prepayment_offer !== undefined
          ? Boolean(wf.include_prepayment_offer)
          : rawTerms
            ? termsHasOffer
            : true;

      let effectiveTerms = rawTerms
        ? includePrepaymentOffer
          ? ensureTermsHaveEarlyPaymentOffer(rawTerms)
          : stripEarlyPaymentOffer(rawTerms)
        : generateQuoteTerms({
            dealScope: scope,
            totalAmount: Number(q.total) || 0,
            clientProvidedSlab: isClientSlab,
            includePrepaymentOffer,
            isCashDeal,
          });

      if (isCashDeal) {
        effectiveTerms = ensureTermsHaveCashDealGstClause(effectiveTerms);
      } else {
        effectiveTerms = stripCashDealGstClause(effectiveTerms);
      }

      if (
        Number(q.total) > 0 &&
        Number(q.total) < ADVANCE_PAYMENT_THRESHOLD_INR &&
        !hasUnderFiftyThousandMandatoryPayment(effectiveTerms)
      ) {
        const paymentTerm = buildPaymentTermsTerm(scope, Number(q.total), includePrepaymentOffer);
        effectiveTerms = updatePaymentTermInTerms(effectiveTerms, paymentTerm);
      }
      return {
        doc: {
          kind: "quotation",
          title: isClientSlab ? "Quote for Jobwork" : "Quotation",
          number: q.quote_no,
          date: q.issue_date ?? q.created_at?.slice(0, 10) ?? "",
          from: companyFrom,
          to: customerParty(cust),
          isCashDeal,
          saleMode,
          includePrepaymentOffer,
          meta: [
            { label: "Project", value: q.project?.name ?? "—" },
            { label: "Valid until", value: q.valid_until ?? "—" },
          ],
          lines,
          totals,
          visualSpecs,
          notes: q.notes ?? undefined,
          terms: effectiveTerms || undefined,
        },
        meta: {
          toName: cust?.name ?? "—",
          toEmail: cust?.primary_email ?? null,
          toPhone: customerPhone(cust),
          docNumber: q.quote_no,
          customerId: q.customer_id,
          vendorId: null,
          projectId: q.project_id,
        },
      };
    }

    case "sales_order": {
      const so = await getSalesOrder(id);
      if (!so) throw new Error("Sales order not found");
      const items = await listSalesOrderItems(id);
      const cust = await fetchCustomer(so.customer_id);
      const lines: PdfLine[] = items.map((it) => {
        const itemPreTax = Number(it.quantity ?? 0) * Number(it.unit_price ?? 0);
        return {
          label: it.description ?? it.product_name ?? "",
          notes: (it as { notes?: string | null }).notes ?? undefined,
          hsn: (it as { hsn_sac?: string | null }).hsn_sac ?? undefined,
          qty: it.quantity,
          unit: it.unit ?? "",
          rate: inrRate(it.unit_price),
          amount: inr(itemPreTax),
        };
      });
      const gstSplit = gstTotalsFromItems(items as unknown as GstItem[]);
      const totals: PdfMeta[] = [
        { label: "Subtotal", value: inr(so.subtotal) },
        ...(Number(so.discount) > 0 ? [{ label: "Discount", value: inr(so.discount) }] : []),
        ...(Number(so.freight) > 0 ? [{ label: "Freight", value: inr(so.freight) }] : []),
        ...(Number(so.other_charges) > 0
          ? [{ label: "Other charges", value: inr(so.other_charges) }]
          : []),
        ...(gstSplit.length ? gstSplit : [{ label: "Tax", value: inr(so.tax_amount) }]),
        { label: "Total", value: inr(so.total) },
      ];
      return {
        doc: {
          kind: "sales_order",
          title: "Sales Order",
          number: so.so_no,
          date: so.order_date ?? so.created_at?.slice(0, 10) ?? "",
          from: companyFrom,
          to: customerParty(cust),
          meta: [
            { label: "Project", value: so.project?.name ?? "—" },
            { label: "Delivery date", value: so.delivery_date ?? "—" },
          ],
          lines,
          totals,
          notes: so.notes ?? undefined,
        },
        meta: {
          toName: cust?.name ?? "—",
          toEmail: cust?.primary_email ?? null,
          toPhone: customerPhone(cust),
          docNumber: so.so_no,
          customerId: so.customer_id,
          vendorId: null,
          projectId: so.project_id,
        },
      };
    }

    case "purchase_order": {
      const po = await getPurchaseOrder(id);
      if (!po) throw new Error("Purchase order not found");
      const ven = await fetchVendor(po.vendor_id);
      return {
        doc: {
          kind: "purchase_order",
          title: "Purchase Order",
          number: po.po_no,
          date: po.order_date ?? po.created_at?.slice(0, 10) ?? "",
          from: companyFrom,
          to: vendorParty(ven),
          meta: [
            { label: "Project", value: po.project?.name ?? "—" },
            { label: "Expected date", value: po.expected_date ?? "—" },
            ...(po.payment_schedule
              ? [
                  {
                    label: "Payment terms",
                    value: String(
                      typeof po.payment_schedule === "object"
                        ? JSON.stringify(po.payment_schedule)
                        : po.payment_schedule,
                    ),
                  },
                ]
              : []),
          ],
          notes: po.notes ?? undefined,
        },
        meta: {
          toName: ven?.company_name ?? "—",
          toEmail: ven?.email ?? null,
          toPhone: ven?.mobile_number ?? null,
          docNumber: po.po_no,
          customerId: null,
          vendorId: po.vendor_id,
          projectId: po.project_id,
        },
      };
    }

    case "invoice": {
      const i = await getInvoice(id);
      if (!i) throw new Error("Invoice not found");
      const items = await getInvoiceItems(id);
      const cust = await fetchCustomer(i.customer_id);
      const imageMap = await resolveAllInvoiceImages(i, items);
      const lines: PdfLine[] = items.map((it) => {
        const itemPreTax = Number(it.quantity ?? 0) * Number(it.unit_price ?? 0);
        return {
          label: it.description,
          notes: (it as { notes?: string | null }).notes ?? undefined,
          hsn: (it as { hsn_sac?: string | null }).hsn_sac ?? undefined,
          qty: it.quantity,
          unit: it.unit ?? "",
          rate: inrRate(it.unit_price),
          amount: inr(itemPreTax),
          image: getLineItemImage(it, imageMap),
          images: getLineItemImages(it, imageMap),
        };
      });

      // Collect all visual specs (line items + attached wall/product references)
      const visualSpecs: Array<{ url: string; label: string; caption?: string }> = [];
      const seenSpecUrls = new Set<string>();

      for (const line of lines) {
        const itemUrls = [line.image, ...(line.images ?? [])].filter(Boolean) as string[];
        for (const u of itemUrls) {
          if (!seenSpecUrls.has(u)) {
            seenSpecUrls.add(u);
            visualSpecs.push({ url: u, label: line.label, caption: "Product Specification" });
          }
        }
      }

      for (const [key, val] of imageMap.entries()) {
        if (!val || val === "__none__" || val === "none" || key.endsWith("_all")) continue;
        if (!seenSpecUrls.has(val)) {
          seenSpecUrls.add(val);
          const isAtt = key.startsWith("att_") || key.startsWith("file_");
          const isMural = key === "mural";
          const label = isMural
            ? "Mural Design / Wall Artwork Reference"
            : isAtt
              ? "Architectural Site / Wall Reference Photo"
              : key;
          visualSpecs.push({
            url: val,
            label,
            caption: isAtt ? "Site Reference" : "Specification Sample",
          });
        }
      }
      const gstSplit = gstTotalsFromItems(items as unknown as GstItem[]);
      const invWf = (i.workflow_state as Record<string, unknown> | null) ?? {};
      const invDiscount = Number(invWf.discount_amount ?? invWf.discount ?? 0);
      const totals: PdfMeta[] = [
        { label: "Subtotal", value: inr(i.subtotal) },
        ...(gstSplit.length ? gstSplit : [{ label: "Tax", value: inr(i.tax_amount) }]),
        ...(invDiscount > 0 ? [{ label: "Discount", value: `- ${inr(invDiscount)}` }] : []),
        { label: "Total", value: inr(i.total) },
      ];
      const invAny = i as unknown as {
        place_of_supply?: string | null;
        reverse_charge?: boolean | null;
      };
      const invMeta: PdfMeta[] = [
        { label: "Project", value: i.project?.name ?? "—" },
        { label: "Due date", value: i.due_date ?? "—" },
        ...(i.eway_bill_no ? [{ label: "E-Way Bill No", value: i.eway_bill_no }] : []),
        ...(i.vehicle_no ? [{ label: "Vehicle No", value: i.vehicle_no }] : []),
        ...(i.transporter ? [{ label: "Transporter", value: i.transporter }] : []),
        ...(i.lr_no ? [{ label: "LR / Bilty No", value: i.lr_no }] : []),
        ...(invAny.place_of_supply
          ? [{ label: "Place of supply", value: invAny.place_of_supply }]
          : []),
        ...(invAny.reverse_charge ? [{ label: "Reverse charge", value: "Yes" }] : []),
      ];
      // Invoices must never carry multi-clause quotation terms (e.g. advance upon booking, Shree Yantra, 15-day timeline)
      const rawTerms = (i.terms || "").trim();
      const hasQuotationText =
        rawTerms.length > 35 ||
        rawTerms.includes("\n") ||
        /advance taken upon|shree yantra|delivery timeline|order booking|complimentary certified|natural variation/i.test(
          rawTerms,
        );
      const cleanTerms = hasQuotationText ? undefined : rawTerms || undefined;

      return {
        doc: {
          kind: "invoice",
          title: "Tax Invoice",
          number: i.invoice_no,
          date: i.issue_date ?? i.created_at?.slice(0, 10) ?? "",
          from: companyFrom,
          to: customerParty(cust),
          includePrepaymentOffer: false,
          lines,
          totals,
          meta: invMeta,
          notes: i.notes ?? undefined,
          terms: cleanTerms,
        },
        meta: {
          toName: cust?.name ?? "—",
          toEmail: cust?.primary_email ?? null,
          toPhone: customerPhone(cust),
          docNumber: i.invoice_no,
          customerId: i.customer_id,
          vendorId: null,
          projectId: i.project_id,
        },
      };
    }

    case "receipt": {
      const r = await getReceipt(id);
      if (!r) throw new Error("Receipt not found");
      const alloc = await getReceiptAllocations(id);
      const cust = await fetchCustomer(r.customer_id);
      let currentBalance: number | null = null;
      if (r.customer_id) {
        try {
          const summary = await getCustomerLedgerSummary(r.customer_id);
          currentBalance = summary.balance;
        } catch {
          // Graceful fallback if customer ledger cannot be queried
        }
      }
      const lines: PdfLine[] = alloc.map((a) => ({
        label: `Applied to invoice ${a.invoice?.invoice_no ?? a.invoice_id}`,
        qty: 1,
        unit: "",
        rate: inr(a.amount),
        amount: inr(a.amount),
      }));
      const formattedBalance =
        currentBalance !== null
          ? currentBalance > 0
            ? inr(currentBalance)
            : currentBalance === 0
              ? "₹0 (Fully Paid)"
              : `${inr(Math.abs(currentBalance))} (Advance Credit)`
          : null;
      const totals: PdfMeta[] = [
        { label: "Amount received", value: inr(r.amount) },
        ...(Number(r.tds_amount) > 0 ? [{ label: "TDS", value: inr(r.tds_amount) }] : []),
        ...(Number(r.bank_charges) > 0
          ? [{ label: "Bank charges", value: inr(r.bank_charges) }]
          : []),
        { label: "Net amount", value: inr(r.net_amount) },
        ...(formattedBalance !== null
          ? [{ label: "Current Balance", value: formattedBalance }]
          : []),
      ];
      const methodLabel =
        (r.method && RECEIPT_METHOD_LABELS[r.method as ReceiptMethod]) ||
        r.method?.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase()) ||
        "—";
      return {
        doc: {
          kind: "receipt",
          title: "Payment Receipt",
          number: r.receipt_no,
          date:
            r.received_at?.slice(0, 10) ??
            (r as { created_at?: string })?.created_at?.slice(0, 10) ??
            "",
          from: companyFrom,
          to: customerParty(cust),
          balanceDue: currentBalance !== null ? currentBalance : undefined,
          meta: [
            { label: "Method", value: methodLabel },
            { label: "Bank", value: r.bank_name ?? "—" },
            { label: "Reference", value: r.reference_no ?? r.cheque_no ?? "—" },
            { label: "Allocated", value: inr(r.allocated_amount) },
            { label: "Unallocated", value: inr(r.unallocated_amount) },
          ],
          lines: lines.length ? lines : undefined,
          totals,
          notes:
            r.remarks ??
            "Received with thanks. Please retain this acknowledgment for your records.",
        },
        meta: {
          toName: cust?.name ?? "—",
          toEmail: cust?.primary_email ?? null,
          toPhone: customerPhone(cust),
          docNumber: r.receipt_no,
          customerId: r.customer_id,
          vendorId: null,
          projectId: null,
        },
      };
    }

    case "delivery_challan": {
      const d = await getDispatch(id);
      if (!d) throw new Error("Dispatch not found");
      const items = await listDispatchItems(id);
      const cust = await fetchCustomer(d.customer_id);
      const lines: PdfLine[] = items.map((it) => ({
        label: it.description ?? it.product_name ?? "",
        qty: it.quantity,
        unit: it.unit ?? "",
      }));

      const isWorkCompletion =
        d.remarks?.toLowerCase().includes("work completion") ||
        d.notes?.toLowerCase().includes("work completion") ||
        d.remarks?.toLowerCase().includes("work is finished") ||
        d.notes?.toLowerCase().includes("work is finished") ||
        d.remarks?.toLowerCase().includes("completion of work") ||
        d.notes?.toLowerCase().includes("completion of work");

      const title = isWorkCompletion ? "Work Completion Challan" : "Delivery Challan";
      const defaultNotes = isWorkCompletion
        ? "Work is finished from our end. We request you to kindly verify and if you have any feedback regarding the same, do let us know."
        : "Goods dispatched in good condition. Please acknowledge receipt on this challan.";

      return {
        doc: {
          kind: "delivery_challan",
          title,
          number: d.dispatch_no,
          date: d.dispatch_date ?? d.created_at?.slice(0, 10) ?? "",
          from: companyFrom,
          to: customerParty(cust),
          isCashDeal: true,
          saleMode: "cash",
          includePrepaymentOffer: false,
          meta: isWorkCompletion
            ? [
                { label: "Site address", value: d.site_address ?? "—" },
                { label: "Work status", value: "Completed & Handed Over" },
                {
                  label: "Completed by",
                  value: d.delivered_by ?? d.driver_name ?? "Stone Tech Team",
                },
                { label: "Verified by", value: d.received_by ?? cust?.name ?? "—" },
              ]
            : [
                { label: "Site address", value: d.site_address ?? "—" },
                { label: "Vehicle", value: d.vehicle_no ?? "—" },
                { label: "Driver", value: d.driver_name ?? "—" },
                { label: "Driver phone", value: d.driver_phone ?? "—" },
                { label: "LR / Tracking", value: d.lr_no ?? d.tracking_no ?? "—" },
                { label: "Carrier", value: d.carrier ?? "—" },
              ],
          lines,
          notes: d.remarks ?? defaultNotes,
        },
        meta: {
          toName: cust?.name ?? "—",
          toEmail: cust?.primary_email ?? null,
          toPhone: customerPhone(cust),
          docNumber: d.dispatch_no,
          customerId: d.customer_id,
          vendorId: null,
          projectId: d.project_id,
        },
      };
    }
  }
}

/** Mapping to `message_queue.related_type` for Communication Timeline. */
export function relatedTypeFor(entity: DocumentEntity): string {
  return entity;
}

/**
 * WhatsApp Foundation (Goal 6) — render a plain-text, WhatsApp-markdown
 * (`*bold*`) message from an already-built `PdfDoc`. Deliberately generic
 * across every `DocumentEntity` instead of a per-module renderer (mirrors
 * this file's own "DO NOT add per-module renderers elsewhere" rule and
 * `customer-payments/request.ts`'s `renderPaymentRequestWhatsApp`, which
 * this pattern is modeled on) — it reads the SAME normalized `doc.lines` /
 * `doc.totals` / `doc.meta` every email/PDF/print path already renders, so
 * there is no second data-shaping path to keep in sync when a document
 * module's fields change.
 *
 * WhatsApp has no attachment-free "rich body" concept like HTML email —
 * the message text itself has to carry the summary, so this is intentionally
 * more verbose than the email intro paragraph `SendDocumentEmailDialog`
 * builds; the caller (that dialog) treats this as the *entire*, user-editable
 * message rather than a prefix in front of an attached PDF render.
 */
export function renderDocWhatsAppText(built: BuiltDocument): string {
  const { doc } = built;
  const lines: string[] = [];

  if (doc.kind === "receipt") {
    lines.push(`*Payment Receipt — ${doc.number}*`);
    lines.push(`Dear ${doc.to.name},`);
    lines.push("");
    lines.push("Thank you for your payment! Here are the receipt details:");
    if (doc.date) lines.push(`• Date: ${formatDisplayDate(doc.date)}`);
    for (const m of doc.meta ?? []) {
      if (m.value && m.value !== "—" && m.value !== "₹0") {
        lines.push(`• ${m.label}: ${m.value}`);
      }
    }
    if (doc.totals?.length) {
      for (const t of doc.totals) {
        if (t.label === "Current Balance") continue;
        lines.push(`• ${t.label}: *${t.value}*`);
      }
    }
    if (doc.lines?.length) {
      lines.push("");
      lines.push("*Invoices Settled:*");
      for (const it of doc.lines) {
        lines.push(`• ${it.label}: ${it.amount}`);
      }
    }
    const balanceTotal = doc.totals?.find((t) => t.label === "Current Balance");
    if (balanceTotal) {
      lines.push("");
      lines.push(`*Current Customer Balance:* *${balanceTotal.value}*`);
    } else if (doc.balanceDue !== undefined && doc.balanceDue !== null) {
      lines.push("");
      const bal = doc.balanceDue;
      const balStr =
        bal > 0
          ? inr(bal)
          : bal === 0
            ? "₹0 (Fully Paid)"
            : `${inr(Math.abs(bal))} (Advance Credit)`;
      lines.push(`*Current Customer Balance:* *${balStr}*`);
    }
    if (doc.notes) {
      lines.push("");
      lines.push(`Note: ${doc.notes}`);
    }
    lines.push("");
    lines.push("Received with thanks,\n*Stone Tech*");
    return lines.join("\n");
  }

  lines.push(`*${doc.title} — ${doc.number}*`);
  lines.push(`To: ${doc.to.name}`);
  for (const m of doc.meta ?? []) {
    if (m.value === null || m.value === undefined || m.value === "") continue;
    lines.push(`${m.label}: ${m.value}`);
  }
  if (doc.lines?.length) {
    lines.push("");
    lines.push("*Items*");
    for (const it of doc.lines) {
      const qtyUnit = [it.qty, it.unit].filter((v) => v !== undefined && v !== "").join(" ");
      const rateAmount =
        it.rate !== undefined && it.amount !== undefined ? ` × ${it.rate} = ${it.amount}` : "";
      lines.push(`• ${it.label}${qtyUnit ? ` — ${qtyUnit}` : ""}${rateAmount}`);
      if (it.notes) {
        lines.push(`   _Specs/Notes: ${it.notes}_`);
      }
    }
  }
  if (doc.totals?.length) {
    lines.push("");
    const isCash = Boolean(
      doc.isCashDeal || doc.saleMode === "cash" || doc.kind === "delivery_challan",
    );
    let totalsToRender = doc.totals.filter((t) => {
      if (!isCash) return true;
      const lbl = (t.label || "").toLowerCase();
      return !(
        lbl.includes("tax") ||
        lbl.includes("gst") ||
        lbl.includes("cgst") ||
        lbl.includes("sgst") ||
        lbl.includes("igst") ||
        lbl.includes("vat")
      );
    });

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

    for (const t of totalsToRender) {
      lines.push(`${t.label}: *${t.value}*`);
    }
  }
  if (doc.notes) {
    lines.push("");
    lines.push(doc.notes);
  }
  if (doc.terms) {
    lines.push("");
    if (
      !doc.terms.toLowerCase().startsWith("terms") &&
      !doc.terms.toLowerCase().startsWith("*terms")
    ) {
      lines.push("*Terms & Conditions:*");
    }
    lines.push(doc.terms);
  }
  return lines.join("\n");
}

/** Human-readable label per entity. */
export const DOC_ENTITY_LABEL: Record<DocumentEntity, string> = {
  estimate: "Estimate",
  quote: "Quotation",
  sales_order: "Sales Order",
  purchase_order: "Purchase Order",
  invoice: "Invoice",
  receipt: "Receipt",
  delivery_challan: "Delivery Challan",
};
