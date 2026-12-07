import type { QuoteItemRow, QuoteListItem } from "@/lib/quotes/api";
import type { DeliveryStatus } from "@/lib/dispatch/api";
import type { DispatchItemInput } from "@/lib/dispatch/schema";

const LABOUR_KEYWORDS = [
  "install",
  "labour",
  "labor",
  "fitting",
  "fixing",
  "handover",
  "work completion",
  "service",
];

export function isInstallationOrLabourText(text?: string | null): boolean {
  if (!text) return false;
  const s = text.toLowerCase();
  return LABOUR_KEYWORDS.some((kw) => s.includes(kw));
}

export function isPlaceholderDispatchRow(row: DispatchItemInput): boolean {
  return (
    !row.product_id &&
    !(row.product_name ?? "").trim() &&
    !(row.description ?? "").trim() &&
    !row.sales_order_item_id
  );
}

export function hasMeaningfulDispatchItems(rows: DispatchItemInput[]): boolean {
  return rows.some((r) => !isPlaceholderDispatchRow(r));
}

export function mergeQuoteLists(
  recent: QuoteListItem[] | undefined,
  approved: QuoteListItem[] | undefined,
): QuoteListItem[] {
  const byId = new Map<string, QuoteListItem>();
  for (const q of recent ?? []) {
    if (q?.id) byId.set(q.id, q);
  }
  for (const q of approved ?? []) {
    if (q?.id && !byId.has(q.id)) byId.set(q.id, q);
  }
  return Array.from(byId.values()).sort((a, b) => {
    const ta = a.created_at ? new Date(a.created_at).getTime() : 0;
    const tb = b.created_at ? new Date(b.created_at).getTime() : 0;
    return tb - ta;
  });
}

export function isApprovedQuoteStatus(status?: string | null): boolean {
  return status === "accepted" || status === "converted";
}

/**
 * Maps quotation line items into delivery challan rows without setting
 * `sales_order_item_id` (since `dispatch_items.sales_order_item_id` has a
 * foreign key referencing `sales_order_items`, not `quote_items`).
 */
export function mapQuoteItemsToDispatchRows(
  quoteItems: Array<Pick<QuoteItemRow, "id" | "product_id" | "description" | "unit" | "quantity">>,
  deliveryStatus: DeliveryStatus | null | undefined,
  challanType: "material" | "work_completion" = "material",
): DispatchItemInput[] {
  if (!quoteItems || quoteItems.length === 0) return [];

  const remainingByItemId = new Map(
    (deliveryStatus?.lines ?? []).map((l) => [l.sales_order_item_id, l.remaining]),
  );
  const remainingByProductId = new Map<string, number>();
  for (const l of deliveryStatus?.lines ?? []) {
    if (l.product_id && !remainingByProductId.has(l.product_id)) {
      remainingByProductId.set(l.product_id, l.remaining);
    }
  }
  const remainingByName = new Map(
    (deliveryStatus?.lines ?? []).map((l) => [
      (l.product_name || l.description || "").trim().toLowerCase(),
      l.remaining,
    ]),
  );

  const isWorkComp = challanType === "work_completion";
  const hasLabourItems = quoteItems.some((item) => isInstallationOrLabourText(item.description));
  const hasMaterialItems = quoteItems.some((item) => !isInstallationOrLabourText(item.description));

  return quoteItems.map((qi, idx) => {
    const nameKey = (qi.description || "").trim().toLowerCase();
    const rem = remainingByItemId.has(qi.id)
      ? remainingByItemId.get(qi.id)!
      : qi.product_id && remainingByProductId.has(qi.product_id)
        ? remainingByProductId.get(qi.product_id)!
        : remainingByName.has(nameKey)
          ? remainingByName.get(nameKey)!
          : Number(qi.quantity) || 1;

    const isLabour = isInstallationOrLabourText(qi.description);
    let initQty = rem;
    if (isWorkComp) {
      initQty = hasLabourItems ? (isLabour ? rem : 0) : rem;
    } else {
      initQty = hasMaterialItems ? (isLabour ? 0 : rem) : rem;
    }

    return {
      sales_order_item_id: null,
      product_id: qi.product_id ?? null,
      product_name: qi.description || null,
      description: qi.description || "Stone item",
      unit: qi.unit || "sqft",
      quantity: initQty,
      sort_order: idx + 1,
    };
  });
}
