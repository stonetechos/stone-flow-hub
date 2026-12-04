import { describe, expect, it } from "bun:test";
import {
  generatePdfBlob,
  renderDocHtml,
  resolveInvoicePaymentTerm,
  type PdfDoc,
} from "./generator";

const sampleDoc: PdfDoc = {
  kind: "quotation",
  title: "Quotation",
  number: "QUO-000002",
  date: "2026-10-20",
  from: {
    name: "Stone Tech",
    address: "Plot 10, Industrial Area, Surat",
    gstin: "24AAAAA0000A1Z5",
    phone: "9876543210",
  },
  to: {
    name: "The Home Decor Point",
    address: "Ring Road, Surat",
    gstin: "24BBBBB0000B1Z6",
  },
  lines: [
    {
      label: "Limestone Slabs",
      notes: "Honed finish 20mm",
      qty: 150,
      unit: "sq ft",
      rate: 450,
      amount: 67500,
      hsn: "6802",
    },
  ],
  totals: [
    { label: "Subtotal", value: "₹67,500" },
    { label: "GST (18%)", value: "₹12,150" },
    { label: "Total", value: "₹79,650" },
  ],
  balanceDue: 79650,
  notes: "Goods once sold cannot be taken back.",
  terms: "100% advance before dispatch.",
};

describe("PDF Generator", () => {
  it("renders valid HTML document with UPI ID, Bank details, and QR code", () => {
    const html = renderDocHtml(sampleDoc);
    expect(html).toContain("<!doctype html>");
    expect(html).toContain("Quotation");
    expect(html).toContain("QUO-000002");
    expect(html).toContain("stonetech.ahmedabad@okicici");
    expect(html).toContain("Bank of Baroda");
    expect(html).toContain("53130200000136");
    expect(html).toContain("BARB0CHAAHM");
    expect(html).toContain('alt="UPI QR Code"');
  });

  it("renders QR code on Quotations even when balanceDue is undefined", () => {
    const quoteWithoutBalanceDue: PdfDoc = {
      ...sampleDoc,
      balanceDue: undefined,
    };
    const html = renderDocHtml(quoteWithoutBalanceDue);
    expect(html).toContain("stonetech.ahmedabad@okicici");
    expect(html).toContain('alt="UPI QR Code"');
    expect(html).toContain("Scan to pay via UPI / GPay");
  });

  it("generatePdfBlob produces a real binary PDF with %PDF- header", async () => {
    const blob = await generatePdfBlob(sampleDoc);
    expect(blob).toBeDefined();
    expect(blob.type).toBe("application/pdf");
    expect(blob.size).toBeGreaterThan(1000);

    const arrayBuffer = await blob.arrayBuffer();
    const bytes = new Uint8Array(arrayBuffer);
    const magicHeader = String.fromCharCode(...bytes.subarray(0, 5));

    // A valid PDF must start with %PDF-
    expect(magicHeader).toBe("%PDF-");
  });

  it("generatePdfBlob automatically includes company details even if doc.from is omitted", async () => {
    const docWithoutFrom: PdfDoc = {
      ...sampleDoc,
      from: undefined,
    };
    const blob = await generatePdfBlob(docWithoutFrom);
    expect(blob).toBeDefined();
    expect(blob.type).toBe("application/pdf");
    expect(blob.size).toBeGreaterThan(1000);

    const arrayBuffer = await blob.arrayBuffer();
    const textContent = new TextDecoder("latin1").decode(arrayBuffer);
    expect(textContent).toContain("Stone Tech");
  });

  it("renders circular logo with 1:1 aspect ratio and circular border-radius", () => {
    const html = renderDocHtml(sampleDoc);
    expect(html).toContain("border-radius:50%");
    expect(html).toContain("aspect-ratio:1/1");
    expect(html).toContain("width:76px;height:76px");
  });

  it("renders authorized signature in quotations and invoices", () => {
    const quoteHtml = renderDocHtml(sampleDoc);
    expect(quoteHtml).toContain('alt="Authorized Signature"');
    expect(quoteHtml).toContain("height:70px;max-width:190px");
    expect(quoteHtml).toContain("Authorized Signatory");
    // Ensure QR code dimensions remain untouched
    expect(quoteHtml).toContain("width:48px;height:48px");

    const invoiceDoc: PdfDoc = {
      ...sampleDoc,
      kind: "invoice",
      title: "Tax Invoice",
      number: "INV-2026-0001",
    };
    const invoiceHtml = renderDocHtml(invoiceDoc);
    expect(invoiceHtml).toContain('alt="Authorized Signature"');
    expect(invoiceHtml).toContain("height:70px;max-width:190px");
    expect(invoiceHtml).toContain("Authorized Signatory");
    expect(invoiceHtml).toContain("GST INVOICE");
    expect(invoiceHtml).toContain("width:48px;height:48px");
  });

  it("never renders Balance due on Invoice PDFs (only customer statements)", () => {
    const invoiceWithBalance: PdfDoc = {
      ...sampleDoc,
      kind: "invoice",
      title: "Tax Invoice",
      number: "INV-2026-0002",
      totals: [
        { label: "Subtotal", value: "₹54,000" },
        { label: "Tax", value: "₹2,700" },
        { label: "Total", value: "₹56,700" },
        { label: "Balance due", value: "₹56,700" },
      ],
      balanceDue: 56700,
    };
    const html = renderDocHtml(invoiceWithBalance);
    expect(html).toContain("GST INVOICE");
    expect(html).toContain("Total");
    expect(html).toContain("₹56,700");
    expect(html.toLowerCase()).not.toContain("balance due");
  });

  it("centrally aligns Invoice Date, Terms, and Due Date both horizontally and vertically in the bar", () => {
    const invoiceDoc: PdfDoc = {
      ...sampleDoc,
      kind: "invoice",
      title: "Tax Invoice",
      number: "INV-000005",
      date: "2026-10-27",
      terms: "Due on Receipt",
      meta: [{ label: "Due date", value: "2026-11-11" }],
    };
    const html = renderDocHtml(invoiceDoc);
    expect(html).toContain('<div style="text-align:center;">Invoice Date</div>');
    expect(html).toContain('<div style="text-align:center;">Terms</div>');
    expect(html).toContain('<div style="text-align:center;">Due Date</div>');
    expect(html).toContain("height:26px;");
    expect(html).toContain("Item &amp; Description");
  });

  it("enforces clean typography, normal letter-spacing, and page break avoidance for compact PDF printing", () => {
    const multiTermDoc: PdfDoc = {
      ...sampleDoc,
      terms: `1. Delivery Timeline: 15 days from design confirmation.
2. Payment Terms: 50% advance token, 30% on delivery, 20% on completion.
3. Natural Variation: Natural stone product with inherent variations.
4. Material Evolution: May show natural patina post-installation.
5. Non-Returnable: Material once sold cannot be returned.`,
    };
    const html = renderDocHtml(multiTermDoc);
    // Typography guarantees
    expect(html).toContain("letter-spacing: normal !important");
    expect(html).toContain("-apple-system, BlinkMacSystemFont");
    // Break-avoidance classes
    expect(html).toContain("avoid-break");
    expect(html).toContain("bank-signatory-block");
    // 2-column terms layout to conserve vertical space and prevent unwanted page spill
    expect(html).toContain("display:grid;grid-template-columns:1fr 1fr;");
  });

  it("omits Terms & Conditions section entirely when doc.terms is empty, undefined or blank", () => {
    const quoteWithoutTerms: PdfDoc = {
      ...sampleDoc,
      terms: undefined,
    };
    const html = renderDocHtml(quoteWithoutTerms);
    expect(html).not.toContain("Terms &amp; Conditions");
    expect(html).not.toContain('class="terms');

    const quoteWithBlankTerms: PdfDoc = {
      ...sampleDoc,
      terms: "   ",
    };
    const htmlBlank = renderDocHtml(quoteWithBlankTerms);
    expect(htmlBlank).not.toContain("Terms &amp; Conditions");
    expect(htmlBlank).not.toContain('class="terms');
  });

  it("never renders Terms & Conditions block on invoice PDFs even if doc.terms is set", () => {
    const invoiceDoc: PdfDoc = {
      ...sampleDoc,
      kind: "invoice",
      title: "Tax Invoice",
      number: "INV-2026-0003",
      terms: "Due on Receipt",
    };
    const html = renderDocHtml(invoiceDoc);
    // Invoice metadata block displays "Due on Receipt" in the central terms column
    expect(html).toContain("Due on Receipt");
    // But never the multi-line quotation legal terms section
    expect(html).not.toContain("Terms &amp; Conditions");
    expect(html).not.toContain('class="terms');
  });

  it("sanitizes leaked quotation promotional terms on invoices into concise Net payment terms", () => {
    const leakedQuoteTerms =
      "1. Delivery Timeline: The time duration to deliver is 15 days.\n2. Payment Terms: 80% advance taken upon order booking, 20% balance.\n3. Pre-make 100% payment to avail 5% discount + complimentary certified Shree Yantra worth ₹14,999.";
    const invoiceDoc: PdfDoc = {
      ...sampleDoc,
      kind: "invoice",
      title: "Tax Invoice",
      number: "INV-000008",
      date: "2026-11-05",
      meta: [{ label: "Due date", value: "2026-11-20" }],
      terms: leakedQuoteTerms,
    };
    const html = renderDocHtml(invoiceDoc);
    // Leaked quotation marketing essay must NEVER appear in the header or anywhere in the invoice
    expect(html).not.toContain("Shree Yantra");
    expect(html).not.toContain("80% advance taken upon order booking");
    expect(html).not.toContain("Delivery Timeline");
    // Instead it cleanly resolves to Net 15 Days
    expect(html).toContain("Net 15 Days");
    // And never renders quotation legal terms section
    expect(html).not.toContain("Terms &amp; Conditions");
  });

  it("suppresses the 5% prepayment incentive banner and Shree Yantra when includePrepaymentOffer is false", () => {
    const quoteWithoutOffer: PdfDoc = {
      ...sampleDoc,
      kind: "quotation",
      title: "Quotation",
      number: "QUO-000038",
      includePrepaymentOffer: false,
      terms:
        "1. Delivery Timeline: 15 days.\n\n2. Payment Terms: 80% advance and 20% on delivery.\n\n3. Non-Returnable.",
    };
    const html = renderDocHtml(quoteWithoutOffer);
    expect(html).not.toContain("Payment Incentive");
    expect(html).not.toContain("5% OFF ADVANCE");
    expect(html).not.toContain("Shree Yantra");
  });

  it("renders QUOTE FOR JOBWORK title when quotation title specifies Quote for Jobwork", () => {
    const jobworkDoc: PdfDoc = {
      ...sampleDoc,
      kind: "quotation",
      title: "Quote for Jobwork",
      number: "QUO-000099",
    };
    const html = renderDocHtml(jobworkDoc);
    expect(html).toContain("QUOTE FOR JOBWORK");
    expect(html).toContain("<title>Quote for Jobwork · QUO-000099</title>");
  });

  it("resolveInvoicePaymentTerm correctly identifies concise terms and calculates net days", () => {
    expect(resolveInvoicePaymentTerm("Net 30", "2026-11-01", "2026-12-01")).toBe("Net 30");
    expect(resolveInvoicePaymentTerm("Due on Receipt", "2026-11-05", "2026-11-05")).toBe(
      "Due on Receipt",
    );
    expect(resolveInvoicePaymentTerm(undefined, "2026-11-05", "2026-11-20")).toBe("Net 15 Days");
    expect(resolveInvoicePaymentTerm(null, "2026-11-05", "2026-11-05")).toBe("Due on Receipt");
    // Quotation contract blocks are rejected in favor of calculated Net days
    expect(
      resolveInvoicePaymentTerm(
        "1. Delivery Timeline: 15 days. 2. 80% advance taken upon order booking.",
        "2026-11-05",
        "2026-11-20",
      ),
    ).toBe("Net 15 Days");
  });

  it("renders line item photos preserving rectangular natural stone proportions", () => {
    const quoteWithPhoto: PdfDoc = {
      ...sampleDoc,
      lines: [
        {
          ...sampleDoc.lines![0],
          image: "https://example.com/mint-rockface.jpg",
        },
      ],
    };
    const html = renderDocHtml(quoteWithPhoto);
    expect(html).toContain('alt="Limestone Slabs"');
    expect(html).toContain(
      "max-width:88px;max-height:68px;width:auto;height:auto;object-fit:contain",
    );
  });

  it("omits GSTIN, bank details, UPI QR, printed signature, and HSN/SAC column on cash deal quotes", () => {
    const cashQuote: PdfDoc = {
      ...sampleDoc,
      isCashDeal: true,
      saleMode: "cash",
      notes: "Cash deal agreed",
      totals: [
        { label: "Subtotal", value: "₹38,850" },
        { label: "Tax", value: "₹0" },
        { label: "Total", value: "₹38,850" },
      ],
      terms: "1. Delivery Timeline: 15 days.\n\n2. Payment Terms: 80% Advance, 20% on Delivery.",
      lines: [
        {
          label: "ST-WC-080",
          qty: 210,
          unit: "sq.ft",
          rate: "₹185",
          amount: "₹38,850",
          hsn: "68022190",
          notes: "Wall: Compound Wall · 20x10 ft (200 sq.ft) · Wastage: 5%",
        },
      ],
    };
    const html = renderDocHtml(cashQuote);
    // Company GSTIN omitted
    expect(html).not.toContain("GSTIN 24AAAAA0000A1Z5");
    expect(html).not.toContain("GSTIN 24BJEPR8383P1ZB");
    // Bank & UPI details omitted
    expect(html).not.toContain("Bank of Baroda");
    expect(html).not.toContain("53130200000136");
    expect(html).not.toContain("stonetech.ahmedabad@okicici");
    expect(html).not.toContain('alt="UPI QR Code"');
    // Printed signature omitted for rubber stamp space
    expect(html).not.toContain("PROPRIETOR");
    expect(html).not.toContain('alt="Authorized Signature"');
    expect(html).not.toContain("FOR: STONE TECH");
    // HSN/SAC column header and values completely suppressed in cash deal
    expect(html).not.toContain("HSN/SAC");
    expect(html).not.toContain("68022190");
    // Tax is never mentioned in totals block for cash deals
    expect(html).not.toContain("Tax</span>");
    expect(html).not.toContain("GST</span>");
    expect(html).not.toContain("₹0");
    // Subtotal equal to total is omitted, displaying only Total in totals block
    expect(html).not.toContain("Subtotal");
    expect(html).toContain("Total</span>");
    expect(html).toContain("₹38,850");
    // Statutory GST clause is included in terms
    expect(html).toContain("GST will be applicable once the invoice is processed");
  });

  it("omits GSTIN, bank details, UPI QR, and printed signature on delivery challans", () => {
    const challanDoc: PdfDoc = {
      ...sampleDoc,
      kind: "delivery_challan",
      title: "Delivery Challan",
      number: "DC-00001",
    };
    const html = renderDocHtml(challanDoc);
    // Company GSTIN omitted
    expect(html).not.toContain("GSTIN 24AAAAA0000A1Z5");
    // Bank & UPI details omitted
    expect(html).not.toContain("Bank of Baroda");
    expect(html).not.toContain('alt="UPI QR Code"');
    // Printed signature omitted
    expect(html).not.toContain("PROPRIETOR");
    expect(html).not.toContain('alt="Authorized Signature"');
  });

  it("preserves GSTIN, bank details, UPI QR, and signature on standard invoiced quotes and invoices", () => {
    const invoicedQuote: PdfDoc = {
      ...sampleDoc,
      isCashDeal: false,
      saleMode: "invoiced",
    };
    const html = renderDocHtml(invoicedQuote);
    expect(html).toContain("Bank of Baroda");
    expect(html).toContain("53130200000136");
    expect(html).toContain('alt="UPI QR Code"');
    // Redundant typed PROPRIETOR and FOR: STONE TECH omitted because stamp image already contains them
    expect(html).not.toContain("PROPRIETOR");
    expect(html).not.toContain("FOR: STONE TECH");
    expect(html).toContain('alt="Authorized Signature"');
    expect(html).toContain("Authorized Signatory");
  });

  it("renders Bill To / Ship To table with generous vertical padding and centered headers", () => {
    const html = renderDocHtml(sampleDoc);
    expect(html).toContain("padding:10px 14px 12px");
    expect(html).toContain(
      "text-align:center;background:#f8fafc;border-right:1px solid #cbd5e1;border-bottom:1px solid #cbd5e1;padding:7px 14px;font-weight:700;color:#475569;text-transform:uppercase;font-size:8px;letter-spacing:0.05em;vertical-align:middle !important;",
    );
    expect(html).toContain("The Home Decor Point");
  });

  it("strictly suppresses prepayment incentive and promotional offer banners on Delivery Challan documents even if terms contain early payment text", () => {
    const challanDoc: PdfDoc = {
      ...sampleDoc,
      kind: "delivery_challan",
      title: "Delivery Challan",
      number: "DSP-000010",
      terms:
        "1. Goods dispatched in good condition.\n2. PAYMENT INCENTIVE: Premake 100% payment to avail 5% discount + complimentary certified Shree Yantra worth ₹14,999 on stone product purchase value > ₹1 Lakh (excludes installation & chemicals).* [5% OFF ADVANCE]",
      includePrepaymentOffer: true, // Should still be suppressed because it is a challan
    };
    const html = renderDocHtml(challanDoc);
    expect(html).toContain("DELIVERY CHALLAN");
    expect(html).not.toContain("PAYMENT INCENTIVE");
    expect(html).not.toContain("Shree Yantra");
    expect(html).not.toContain("5% OFF ADVANCE");
    expect(html).not.toContain("5% discount");
  });

  it("strictly suppresses prepayment incentive and promotional offer banners on Invoice documents", () => {
    const invoiceDoc: PdfDoc = {
      ...sampleDoc,
      kind: "invoice",
      title: "Tax Invoice",
      number: "INV-2026-0042",
      terms:
        "1. Standard payment terms.\n2. PAYMENT INCENTIVE: Premake 100% payment to avail 5% discount + complimentary certified Shree Yantra worth ₹14,999.",
      includePrepaymentOffer: true,
    };
    const html = renderDocHtml(invoiceDoc);
    expect(html).toContain("GST INVOICE");
    expect(html).not.toContain("PAYMENT INCENTIVE");
    expect(html).not.toContain("Shree Yantra");
    expect(html).not.toContain("5% OFF ADVANCE");
  });

  it("renders WORK COMPLETION CHALLAN with verification notice and customer feedback sign-off section", () => {
    const workCompletionDoc: PdfDoc = {
      ...sampleDoc,
      kind: "delivery_challan",
      title: "Work Completion Challan",
      number: "DSP-000011",
      notes:
        "Work is finished from our end. We request you to kindly verify and if you have any feedback regarding the same, do let us know.",
      terms: "1. Work completed as per specification.",
    };
    const html = renderDocHtml(workCompletionDoc);
    expect(html).toContain("WORK COMPLETION CHALLAN");
    expect(html).toContain("Work is finished from our end");
    expect(html).toContain("We request you to kindly verify and if you have any feedback");
    expect(html).toContain("Customer Verification &amp; Sign-off:");
    expect(html).toContain("Work verified &amp; accepted in good order · Feedback / Signature");
    expect(html).not.toContain("PAYMENT INCENTIVE");
    expect(html).not.toContain("Shree Yantra");
  });
});
