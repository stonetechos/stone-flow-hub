import { createReceipt } from "@/lib/receipts/api";
import { createVendorPayment } from "@/lib/vendor-payments/api";
import { createBusinessExpense } from "@/lib/business-expenses/api";
import { createInstallationLedgerEntry } from "@/lib/installation-ledger/api";
import { toVendorMethod, type ParsedAccountRow } from "./parser";
import { saveLocalImportedFingerprints } from "./dedupe";

export interface PostRowResult {
  ref: string;
}

/**
 * Posts a single validated Main Accounts Group row into the corresponding STOS ledger(s).
 * Supports single-sided entries and dual-ledger Customer -> Vendor / Agency direct payments.
 */
export async function postMainAccountRow(row: ParsedAccountRow): Promise<PostRowResult> {
  if (!Number.isFinite(row.amount) || row.amount <= 0) {
    throw new Error("Amount must be greater than ₹0.");
  }

  const baseNote = [
    row.description,
    row.attachmentName ? `[WA Attachment: ${row.attachmentName}]` : "",
    row.fingerprint ? `[WA-FP:${row.fingerprint}]` : "",
    `[Imported from Main Accounts Group · ${row.rawTimestamp}]`,
  ]
    .filter(Boolean)
    .join(" ");

  switch (row.entryType) {
    case "customer_receipt": {
      if (!row.customerId) {
        throw new Error("Please select or register a Customer first.");
      }
      const rcpt = await createReceipt({
        customer_id: row.customerId,
        received_at: row.entryDate,
        amount: row.amount,
        method: row.method,
        reference_no: row.referenceNo || null,
        tds_amount: 0,
        bank_charges: 0,
        remarks: baseNote,
        allocations: [],
      });
      if (row.fingerprint) saveLocalImportedFingerprints([row.fingerprint]);
      return { ref: rcpt.receipt_no || "Receipt" };
    }

    case "vendor_payment": {
      if (!row.vendorId) {
        throw new Error("Please select or register a Vendor first.");
      }
      const vp = await createVendorPayment({
        vendor_id: row.vendorId,
        payment_type: "part",
        amount: row.amount,
        currency_code: "INR",
        method: toVendorMethod(row.method),
        reference_no: row.referenceNo || null,
        paid_at: row.entryDate,
        notes: baseNote,
      });
      if (row.fingerprint) saveLocalImportedFingerprints([row.fingerprint]);
      return { ref: vp.payment_no || "Vendor Payment" };
    }

    case "agency_payment": {
      if (!row.agencyId) {
        throw new Error("Please select or register an Installation Agency first.");
      }
      const ag = await createInstallationLedgerEntry({
        installation_agency_id: row.agencyId,
        entry_date: row.entryDate,
        entry_type: "payment",
        amount: row.amount,
        description: row.description || "Payment via Main Accounts Group",
        ref_no: row.referenceNo || null,
        notes: baseNote,
      });
      if (row.fingerprint) saveLocalImportedFingerprints([row.fingerprint]);
      return { ref: `Agency Entry (${ag.id.slice(0, 6)})` };
    }

    case "business_expense": {
      const exp = await createBusinessExpense({
        expense_date: row.entryDate,
        description: (row.description || "Expense").slice(0, 280),
        amount: row.amount,
        notes: baseNote,
      });
      if (row.fingerprint) saveLocalImportedFingerprints([row.fingerprint]);
      return { ref: `Expense (${exp.id.slice(0, 6)})` };
    }

    case "customer_to_vendor": {
      if (!row.customerId) {
        throw new Error("Select or register the paying Customer.");
      }
      if (!row.vendorId) {
        throw new Error("Select or register the receiving Vendor.");
      }
      const vendorLabel = row.recipientNameInput || "Vendor";
      const rcpt = await createReceipt({
        customer_id: row.customerId,
        received_at: row.entryDate,
        amount: row.amount,
        method: row.method,
        reference_no: row.referenceNo || `Direct to ${vendorLabel}`,
        tds_amount: 0,
        bank_charges: 0,
        remarks: `[PaidBy:customer] [PaidTo:Vendor:${vendorLabel}] ${baseNote}`,
        allocations: [],
      });
      const vp = await createVendorPayment({
        vendor_id: row.vendorId,
        payment_type: "part",
        amount: row.amount,
        currency_code: "INR",
        method: toVendorMethod(row.method),
        reference_no: row.referenceNo || rcpt.receipt_no || null,
        paid_at: row.entryDate,
        notes: `[PaidBy:Customer:${row.customerNameInput || "Customer"}] ${baseNote}`,
      });
      if (row.fingerprint) saveLocalImportedFingerprints([row.fingerprint]);
      return { ref: `${rcpt.receipt_no || "Receipt"} + ${vp.payment_no || "Vendor"}` };
    }

    case "customer_to_agency": {
      if (!row.customerId) {
        throw new Error("Select or register the paying Customer.");
      }
      if (!row.agencyId) {
        throw new Error("Select or register the receiving Installation Agency.");
      }
      const agencyLabel = row.recipientNameInput || "Agency";
      const rcpt = await createReceipt({
        customer_id: row.customerId,
        received_at: row.entryDate,
        amount: row.amount,
        method: row.method,
        reference_no: row.referenceNo || `Direct to ${agencyLabel}`,
        tds_amount: 0,
        bank_charges: 0,
        remarks: `[PaidBy:customer] [PaidTo:Agency:${agencyLabel}] ${baseNote}`,
        allocations: [],
      });
      await createInstallationLedgerEntry({
        installation_agency_id: row.agencyId,
        entry_date: row.entryDate,
        entry_type: "payment",
        amount: row.amount,
        description: `Direct customer payment (${row.customerNameInput || "Customer"})`,
        ref_no: row.referenceNo || rcpt.receipt_no || null,
        notes: `[PaidBy:customer] ${baseNote}`,
      });
      if (row.fingerprint) saveLocalImportedFingerprints([row.fingerprint]);
      return { ref: `${rcpt.receipt_no || "Receipt"} + Agency` };
    }

    case "customer_to_misc": {
      if (!row.customerId) {
        throw new Error("Select or register the paying Customer.");
      }
      const miscLabel = row.recipientNameInput || "Miscellaneous Party";
      const rcpt = await createReceipt({
        customer_id: row.customerId,
        received_at: row.entryDate,
        amount: row.amount,
        method: row.method,
        reference_no: row.referenceNo || `Paid to ${miscLabel}`,
        tds_amount: 0,
        bank_charges: 0,
        remarks: `[PaidBy:customer] [PaidTo:Misc:${miscLabel}] ${baseNote}`,
        allocations: [],
      });
      if (row.fingerprint) saveLocalImportedFingerprints([row.fingerprint]);
      return { ref: `${rcpt.receipt_no || "Receipt"} (Misc: ${miscLabel})` };
    }
  }
}
