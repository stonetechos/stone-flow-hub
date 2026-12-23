import { describe, expect, it } from "bun:test";
import {
  isPurchaseChallan,
  PURCHASE_CHALLAN_MARKER,
  purchaseInvoiceCreateSchema,
  stripPurchaseChallanMarker,
} from "./schema";

describe("Purchase Challan & Invoice Schema", () => {
  it("parses a purchase challan with project_id and zero tax", () => {
    const parsed = purchaseInvoiceCreateSchema.parse({
      vendor_id: "11111111-1111-4111-8111-111111111111",
      project_id: "22222222-2222-4222-8222-222222222222",
      document_type: "challan",
      vendor_invoice_no: "CH-402",
      invoice_date: "2026-12-23",
      total_amount: 18500,
    });

    expect(parsed.document_type).toBe("challan");
    expect(parsed.tax_amount).toBe(0);
    expect(parsed.total_amount).toBe(18500);
  });

  it("detects purchase challans via document_type, PCH- prefix, or notes marker", () => {
    expect(isPurchaseChallan({ document_type: "challan" })).toBe(true);
    expect(isPurchaseChallan({ invoice_no: "PCH-00012" })).toBe(true);
    expect(isPurchaseChallan({ notes: `${PURCHASE_CHALLAN_MARKER} Stone unloading service` })).toBe(
      true,
    );
    expect(isPurchaseChallan({ document_type: "invoice", invoice_no: "PI-00045" })).toBe(false);
    expect(stripPurchaseChallanMarker(`${PURCHASE_CHALLAN_MARKER} Stone unloading`)).toBe(
      "Stone unloading",
    );
  });
});
