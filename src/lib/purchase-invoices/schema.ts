import { z } from "zod";

export const PURCHASE_INVOICE_STATUSES = ["draft", "recorded", "disputed", "cancelled"] as const;
export type PurchaseInvoiceStatus = (typeof PURCHASE_INVOICE_STATUSES)[number];

export const PURCHASE_DOCUMENT_TYPES = ["invoice", "challan"] as const;
export type PurchaseDocumentType = (typeof PURCHASE_DOCUMENT_TYPES)[number];

export const PURCHASE_CHALLAN_MARKER = "[DOC_TYPE:CHALLAN]";

export function isPurchaseChallan(row: {
  document_type?: string | null;
  invoice_no?: string | null;
  notes?: string | null;
}): boolean {
  if (row.document_type === "challan") return true;
  if (row.invoice_no?.toUpperCase().startsWith("PCH-")) return true;
  if (row.notes?.includes(PURCHASE_CHALLAN_MARKER)) return true;
  return false;
}

export function stripPurchaseChallanMarker(notes: string | null | undefined): string {
  if (!notes) return "";
  return notes.replace(PURCHASE_CHALLAN_MARKER, "").trim();
}

export const purchaseInvoiceCreateSchema = z.object({
  vendor_id: z.string().uuid("Select a vendor"),
  purchase_order_id: z.string().uuid().nullable().optional(),
  project_id: z.string().uuid().nullable().optional(),
  document_type: z.enum(PURCHASE_DOCUMENT_TYPES).default("invoice"),
  vendor_invoice_no: z.string().nullable().optional(),
  status: z.enum(PURCHASE_INVOICE_STATUSES).default("recorded"),
  invoice_date: z.string().min(1, "Invoice date required"),
  due_date: z.string().nullable().optional(),
  subtotal: z.number().nonnegative().default(0),
  tax_amount: z.number().nonnegative().default(0),
  other_charges: z.number().nonnegative().default(0),
  total_amount: z.number().nonnegative().default(0),
  currency_code: z.string().default("INR"),
  notes: z.string().nullable().optional(),
});
export type PurchaseInvoiceCreateInput = z.infer<typeof purchaseInvoiceCreateSchema>;
