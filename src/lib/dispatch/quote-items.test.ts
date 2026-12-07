import { describe, expect, test } from "bun:test";
import {
  hasMeaningfulDispatchItems,
  isPlaceholderDispatchRow,
  mapQuoteItemsToDispatchRows,
  mergeQuoteLists,
} from "./quote-items";
import { hydrateLightweightWorkflowState, type QuoteListItem } from "@/lib/quotes/api";
import { getQuoteDiscount, getQuoteSaleMode } from "@/lib/quotes/sale-mode";
import { parseQuoteVendorAssignment } from "@/lib/quotes/vendor-assignment";

describe("mapQuoteItemsToDispatchRows", () => {
  const sampleQuoteItems = [
    {
      id: "qi-1",
      product_id: "prod-stone-1",
      description: "Gwalior Mint Sandstone 3D Panel",
      unit: "sqft",
      quantity: 250,
    },
    {
      id: "qi-2",
      product_id: null,
      description: "Site Installation & Fixing Labour",
      unit: "sqft",
      quantity: 250,
    },
  ];

  test("maps quote items cleanly with null sales_order_item_id to avoid FK violations", () => {
    const rows = mapQuoteItemsToDispatchRows(
      sampleQuoteItems,
      {
        challanCount: 1,
        totalOrdered: 500,
        totalDelivered: 100,
        totalRemaining: 400,
        lines: [
          {
            sales_order_item_id: "qi-1",
            product_id: "prod-stone-1",
            product_name: "Gwalior Mint Sandstone 3D Panel",
            description: "Gwalior Mint Sandstone 3D Panel",
            unit: "sqft",
            ordered: 250,
            delivered: 100,
            remaining: 150,
          },
          {
            sales_order_item_id: "qi-2",
            product_id: null,
            product_name: "Site Installation & Fixing Labour",
            description: "Site Installation & Fixing Labour",
            unit: "sqft",
            ordered: 250,
            delivered: 0,
            remaining: 250,
          },
        ],
      },
      "material",
    );

    expect(rows).toHaveLength(2);
    expect(rows[0]!.sales_order_item_id).toBeNull();
    expect(rows[0]!.product_id).toBe("prod-stone-1");
    expect(rows[0]!.quantity).toBe(150);
    // Labour row excluded by default in material challan
    expect(rows[1]!.sales_order_item_id).toBeNull();
    expect(rows[1]!.quantity).toBe(0);
  });

  test("prioritizes installation/labour rows for work_completion challans", () => {
    const rows = mapQuoteItemsToDispatchRows(sampleQuoteItems, null, "work_completion");
    expect(rows[0]!.quantity).toBe(0);
    expect(rows[1]!.quantity).toBe(250);
  });
});

describe("placeholder detection and quote list merging", () => {
  test("recognizes untouched placeholder rows", () => {
    expect(
      isPlaceholderDispatchRow({
        sales_order_item_id: null,
        product_id: null,
        product_name: "",
        description: "",
        unit: "sqft",
        quantity: 1,
      }),
    ).toBe(true);

    expect(
      hasMeaningfulDispatchItems([
        {
          sales_order_item_id: null,
          product_id: null,
          product_name: "",
          description: "",
          unit: "sqft",
          quantity: 1,
        },
      ]),
    ).toBe(false);
  });

  test("mergeQuoteLists deduplicates recent and approved quotes ordered newest-first", () => {
    const q1 = { id: "q1", created_at: "2026-10-01T00:00:00Z" } as QuoteListItem;
    const q2 = { id: "q2", created_at: "2026-12-01T00:00:00Z" } as QuoteListItem;
    const merged = mergeQuoteLists([q2], [q1, q2]);
    expect(merged.map((q) => q.id)).toEqual(["q2", "q1"]);
  });
});

describe("hydrateLightweightWorkflowState", () => {
  test("reconstructs quote & customer workflow_state scalars for downstream helpers", () => {
    const item = hydrateLightweightWorkflowState({
      id: "q-123",
      quote_no: "QUO-000099",
      status: "accepted",
      subtotal: 10000,
      tax_amount: 0,
      total: 9500,
      wf_sale_mode: "cash",
      wf_discount_amount: "500",
      wf_assigned_vendor_id: "vendor-1",
      wf_assigned_vendor_name: "Aravali Stone Quarry",
      wf_fulfilment_type: "vendor",
      wf_rfq_not_required: "true",
      customer: {
        id: "cust-1",
        name: "Acme",
        customer_code: "C-1",
        wf_response_status: "order_placed",
        wf_assigned_salesperson: "dhruv",
      },
    });

    expect(getQuoteSaleMode(item)).toBe("cash");
    expect(getQuoteDiscount(item)).toBe(500);
    const assignment = parseQuoteVendorAssignment(item);
    expect(assignment.vendorId).toBe("vendor-1");
    expect(assignment.fulfilmentType).toBe("vendor");
    expect((item.customer?.workflow_state as Record<string, unknown>)?.assigned_salesperson).toBe(
      "dhruv",
    );
  });
});
