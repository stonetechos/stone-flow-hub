import { describe, expect, it } from "bun:test";
import {
  extractAmountFromText,
  normalizeWhatsappDate,
  parseMainAccountsWhatsappChat,
} from "./parser";
import { deduplicateParsedRows } from "./dedupe";

describe("Main Accounts Group WhatsApp Parser", () => {
  it("extracts Indian shorthand amounts (k, L, commas, /-)", () => {
    expect(extractAmountFromText("Rcvd 50k gpay")).toBe(50_000);
    expect(extractAmountFromText("Paid 1.5L neft to vendor")).toBe(150_000);
    expect(extractAmountFromText("Rs 1,25,000/- cash")).toBe(125_000);
    expect(extractAmountFromText("Tea & snacks 250")).toBe(250);
  });

  it("normalizes Indian WhatsApp dates to YYYY-MM-DD", () => {
    expect(normalizeWhatsappDate("18/12/26")).toBe("2026-12-18");
    expect(normalizeWhatsappDate("05/11/2026")).toBe("2026-11-05");
  });

  it("parses receivings, disbursals, customer->vendor direct payments, and sequential attachments", () => {
    const sampleChat = `[18/12/26, 10:15:00 AM] Raman: Nagesh Rabari rcvd 50k gpay <attached: IMG-20261218-WA0001.jpg>
[18/12/26, 11:30:00 AM] Rishi: Paid 25000 neft to Rajasthan Stone Quarry
[18/12/26, 02:00:00 PM] Raman: Nagesh Rabari paid 15000 directly to Rameshbhai Tempo
[18/12/26, 04:45:00 PM] Rishi: Tea and petrol expense 450 cash`;

    const rows = parseMainAccountsWhatsappChat({
      rawText: sampleChat,
      customers: [{ id: "c1", name: "Nagesh Rabari" }],
      vendors: [{ id: "v1", name: "Rajasthan Stone Quarry" }],
      agencies: [{ id: "a1", name: "Brijesh Installation" }],
    });

    expect(rows.length).toBe(4);

    // 1. Receiving with sequential attachment
    expect(rows[0].entryType).toBe("customer_receipt");
    expect(rows[0].customerId).toBe("c1");
    expect(rows[0].amount).toBe(50_000);
    expect(rows[0].method).toBe("upi_stone_tech");
    expect(rows[0].attachmentName).toBe("IMG-20261218-WA0001.jpg");

    // 2. Vendor disbursal
    expect(rows[1].entryType).toBe("vendor_payment");
    expect(rows[1].vendorId).toBe("v1");
    expect(rows[1].amount).toBe(25_000);
    expect(rows[1].method).toBe("neft");

    // 3. Customer -> Misc direct payment (flagged as miscellaneous for quick registration)
    expect(rows[2].entryType).toBe("customer_to_misc");
    expect(rows[2].customerId).toBe("c1");
    expect(rows[2].isMiscellaneous).toBe(true);
    expect(rows[2].amount).toBe(15_000);

    // 4. Business expense
    expect(rows[3].entryType).toBe("business_expense");
    expect(rows[3].amount).toBe(450);
    expect(rows[3].method).toBe("cash");
  });

  it("captures standalone UPI screenshots & PDF receipts and prevents duplicate re-imports", () => {
    const chat = `[19/12/26, 09:00:00 AM] Raman: Nagesh Rabari rcvd 20k cash
[19/12/26, 09:05:00 AM] Raman: <attached: IMG-20261219-WA0002.jpg>
[19/12/26, 09:10:00 AM] Rishi: <attached: DOC-20261219-WA0003.pdf>`;

    const firstPass = parseMainAccountsWhatsappChat({
      rawText: chat,
      customers: [{ id: "c1", name: "Nagesh Rabari" }],
      vendors: [],
      agencies: [],
    });

    // Row 0 absorbs IMG-20261219-WA0002.jpg (same sender, date, preceding row had no attachment),
    // Row 1 captures standalone PDF receipt DOC-20261219-WA0003.pdf as its own reviewable row!
    expect(firstPass.length).toBe(2);
    expect(firstPass[0].attachmentName).toBe("IMG-20261219-WA0002.jpg");
    expect(firstPass[1].attachmentName).toBe("DOC-20261219-WA0003.pdf");

    // Simulate re-importing an overlapping export containing the exact same messages + 1 new message
    const overlappingChat = chat + `\n[20/12/26, 10:00:00 AM] Raman: Nagesh Rabari rcvd 10k gpay`;
    const secondPass = parseMainAccountsWhatsappChat({
      rawText: overlappingChat,
      customers: [{ id: "c1", name: "Nagesh Rabari" }],
      vendors: [],
      agencies: [],
    });

    const knownFps = new Set(firstPass.map((r) => r.fingerprint));
    const { freshRows, duplicateRows } = deduplicateParsedRows(secondPass, knownFps);

    expect(duplicateRows.length).toBe(2);
    expect(freshRows.length).toBe(1);
    expect(freshRows[0].amount).toBe(10_000);
  });
});
