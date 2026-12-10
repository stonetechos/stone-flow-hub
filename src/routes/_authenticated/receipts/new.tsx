import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, Save, Trash2, BadgePercent } from "lucide-react";
import { toast } from "sonner";
import { z } from "zod";
import { PageHeader } from "@/components/layout/PageHeader";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { EntityPicker } from "@/components/forms/EntityPicker";
import { Field } from "@/components/forms/Field";
import {
  FormLayout,
  FormSection,
  FormGrid,
  FormActions,
  FormSummary,
  FormSummaryRow,
} from "@/components/forms/FormLayout";
import { qk } from "@/lib/query-keys";
import { toUserMessage } from "@/lib/errors";
import {
  createReceipt,
  listActiveQuotesForCustomer,
  listOpenInvoicesForCustomer,
} from "@/lib/receipts/api";
import { getCustomerLedgerSummary } from "@/lib/customer-ledger/api";
import { RECEIPT_METHODS, RECEIPT_METHOD_LABELS } from "@/lib/receipts/schema";
import { invalidateReceipt } from "@/lib/query-invalidation";
import { formatInr, formatDate } from "@/lib/format";
import {
  calculateUpfrontDiscountSplit,
  createWriteOff,
  WRITE_OFF_REASONS,
  type WriteOffReason,
} from "@/lib/write-offs/api";

const search = z.object({
  customer: z.string().uuid().optional(),
  invoice: z.string().uuid().optional(),
});

export const Route = createFileRoute("/_authenticated/receipts/new")({
  ssr: false,
  validateSearch: (s) => search.parse(s),
  component: NewReceiptPage,
});

type AllocRow = { invoice_id: string; amount: number; invoice_no: string; balance_due: number };

function NewReceiptPage() {
  const nav = useNavigate();
  const qc = useQueryClient();
  const preset = Route.useSearch();

  const [customerId, setCustomerId] = useState<string | null>(preset.customer ?? null);
  const [receivedAt, setReceivedAt] = useState<string>(new Date().toISOString().slice(0, 10));
  const [amount, setAmount] = useState<number>(0);
  const [method, setMethod] = useState<(typeof RECEIPT_METHODS)[number]>("bank_transfer");
  const [bankName, setBankName] = useState("");
  const [accountUsed, setAccountUsed] = useState("");
  const [referenceNo, setReferenceNo] = useState("");
  const [chequeNo, setChequeNo] = useState("");
  const [chequeDate, setChequeDate] = useState("");
  const [tds, setTds] = useState<number>(0);
  const [charges, setCharges] = useState<number>(0);
  const [remarks, setRemarks] = useState("");
  const [allocations, setAllocations] = useState<AllocRow[]>([]);
  const [hasManualAmount, setHasManualAmount] = useState(false);
  const [autoFilledForCustomer, setAutoFilledForCustomer] = useState<string | null>(null);

  const [enableWriteOff, setEnableWriteOff] = useState(false);
  const [writeOffAmount, setWriteOffAmount] = useState<number>(0);
  const [writeOffReason, setWriteOffReason] = useState<WriteOffReason>("quality_issue");
  const [writeOffRemarks, setWriteOffRemarks] = useState("");

  const [paidToType, setPaidToType] = useState<"company" | "vendor" | "agency" | "other">(
    "company",
  );
  const [paidToVendorId, setPaidToVendorId] = useState<string | null>(null);
  const [paidToAgencyId, setPaidToAgencyId] = useState<string | null>(null);
  const [paidToOtherName, setPaidToOtherName] = useState("");

  const invoicesQuery = useQuery({
    queryKey: customerId
      ? qk.receipts.openInvoices(customerId)
      : ["receipts", "openInvoices", "none"],
    queryFn: () => listOpenInvoicesForCustomer(customerId!),
    enabled: !!customerId,
  });

  const ledgerSummaryQuery = useQuery({
    queryKey: customerId
      ? qk.customerLedger.summary(customerId)
      : ["customer_ledger", "summary", "none"],
    queryFn: () => getCustomerLedgerSummary(customerId!),
    enabled: !!customerId,
  });

  const quotesQuery = useQuery({
    queryKey: customerId
      ? ["receipts", "activeQuotes", customerId]
      : ["receipts", "activeQuotes", "none"],
    queryFn: () => listActiveQuotesForCustomer(customerId!),
    enabled: !!customerId,
  });

  const openInvoicesTotal = useMemo(
    () => (invoicesQuery.data ?? []).reduce((s, inv) => s + Number(inv.balance_due || 0), 0),
    [invoicesQuery.data],
  );

  const customerBalanceDue = Math.max(0, ledgerSummaryQuery.data?.balance ?? 0);
  const suggestedAmount = customerBalanceDue > 0 ? customerBalanceDue : openInvoicesTotal;
  const latestActiveQuote = quotesQuery.data?.[0] ?? null;
  const quotedReferenceAmount =
    suggestedAmount > 0 ? suggestedAmount : Number(latestActiveQuote?.total || 0);
  const fivePctSplit = useMemo(
    () =>
      quotedReferenceAmount > 0 ? calculateUpfrontDiscountSplit(quotedReferenceAmount, 5) : null,
    [quotedReferenceAmount],
  );

  function applyUpfrontFivePercentOffer() {
    if (!fivePctSplit || fivePctSplit.grossAmount <= 0) return;
    setHasManualAmount(true);
    setAmount(fivePctSplit.payableAmount);
    const newNet = Math.max(0, fivePctSplit.payableAmount - tds - charges);
    if (invoicesQuery.data && invoicesQuery.data.length > 0) {
      autoAllocateInvoices(newNet, invoicesQuery.data);
    }
    setEnableWriteOff(true);
    setWriteOffReason("upfront_discount");
    setWriteOffAmount(fivePctSplit.discountAmount);
    if (!writeOffRemarks.trim()) {
      const refLabel =
        suggestedAmount > 0
          ? "outstanding balance"
          : latestActiveQuote?.quote_no
            ? `Quotation ${latestActiveQuote.quote_no}`
            : "quotation total";
      setWriteOffRemarks(
        `5% upfront payment discount offered on ${refLabel} (${formatInr(fivePctSplit.grossAmount)}) — full & final settlement.`,
      );
    }
  }

  function autoAllocateInvoices(
    targetNet: number,
    openInvoices: Array<{ id: string; invoice_no: string; balance_due: number }>,
  ) {
    let remaining = targetNet;
    const newAllocs: AllocRow[] = [];
    for (const inv of openInvoices) {
      if (remaining <= 0) break;
      const bal = Number(inv.balance_due) || 0;
      if (bal <= 0) continue;
      const take = Math.min(bal, remaining);
      newAllocs.push({
        invoice_id: inv.id,
        amount: take,
        invoice_no: inv.invoice_no,
        balance_due: bal,
      });
      remaining = Math.max(0, remaining - take);
    }
    setAllocations(newAllocs);
  }

  // Preselect the invoice + amount when we arrived from an invoice detail
  // page via `?invoice=…`. Fires once, when the invoice list resolves.
  useEffect(() => {
    if (!preset.invoice || !invoicesQuery.data) return;
    if (allocations.some((a) => a.invoice_id === preset.invoice)) return;
    const inv = invoicesQuery.data.find((i) => i.id === preset.invoice);
    if (!inv) return;
    const balance = Number(inv.balance_due) || 0;
    setAllocations((prev) => [
      ...prev,
      { invoice_id: inv.id, amount: balance, invoice_no: inv.invoice_no, balance_due: balance },
    ]);
    if (amount === 0) setAmount(balance);
    setHasManualAmount(true);
    // Only run once per (customer, invoice) preset combo
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [invoicesQuery.data, preset.invoice]);

  // Auto-fill amount with customer balance due when customer is selected
  useEffect(() => {
    if (preset.invoice || !customerId) return;
    if (autoFilledForCustomer === customerId) return;
    if (hasManualAmount) return;

    if (ledgerSummaryQuery.isLoading && invoicesQuery.isLoading) return;

    if (suggestedAmount > 0) {
      setAmount(suggestedAmount);
      setAutoFilledForCustomer(customerId);
      const targetNet = Math.max(0, suggestedAmount - tds - charges);
      if (invoicesQuery.data && invoicesQuery.data.length > 0) {
        autoAllocateInvoices(targetNet, invoicesQuery.data);
      }
    } else if (!ledgerSummaryQuery.isLoading && !invoicesQuery.isLoading && suggestedAmount === 0) {
      setAutoFilledForCustomer(customerId);
    }
  }, [
    customerId,
    suggestedAmount,
    autoFilledForCustomer,
    hasManualAmount,
    preset.invoice,
    ledgerSummaryQuery.isLoading,
    invoicesQuery.isLoading,
    invoicesQuery.data,
    tds,
    charges,
  ]);

  const net = Math.max(0, amount - tds - charges);
  const alloc = useMemo(
    () => allocations.reduce((s, a) => s + Number(a.amount || 0), 0),
    [allocations],
  );
  const unallocated = net - alloc;
  const overAllocated = alloc > net + 0.01;
  // Allocating more than an invoice still owes drives its balance negative
  // and corrupts the customer ledger — block it before the write.
  const overPaidInvoice = useMemo(
    () => allocations.find((a) => Number(a.amount || 0) > a.balance_due + 0.01) ?? null,
    [allocations],
  );
  const negativeAlloc = allocations.some((a) => Number(a.amount) < 0);

  const mut = useMutation({
    mutationFn: async () => {
      let paidToTag = "";
      if (paidToType === "vendor" && paidToVendorId) {
        paidToTag = `[Paid To: Vendor | VENDOR_ID:${paidToVendorId}]`;
      } else if (paidToType === "agency" && paidToAgencyId) {
        paidToTag = `[Paid To: Agency | AGENCY_ID:${paidToAgencyId}]`;
      } else if (paidToType === "other" && paidToOtherName.trim()) {
        paidToTag = `[Paid To: Misc Ledger — ${paidToOtherName.trim()}]`;
      }
      const combinedRemarks = [remarks?.trim(), paidToTag].filter(Boolean).join(" · ") || null;

      const receipt = await createReceipt({
        customer_id: customerId!,
        received_at: receivedAt,
        amount,
        method,
        bank_name: bankName || null,
        account_used: accountUsed || null,
        reference_no: referenceNo || null,
        cheque_no: chequeNo || null,
        cheque_date: chequeDate || null,
        tds_amount: tds,
        bank_charges: charges,
        remarks: combinedRemarks,
        allocations: allocations
          .map((a) => ({ invoice_id: a.invoice_id, amount: a.amount }))
          .filter((a) => a.amount > 0),
      });

      if (enableWriteOff && writeOffAmount > 0) {
        await createWriteOff({
          customer_id: customerId!,
          invoice_id: allocations[0]?.invoice_id || invoicesQuery.data?.[0]?.id || null,
          amount: writeOffAmount,
          reason: writeOffReason,
          remarks:
            writeOffRemarks.trim() ||
            (writeOffReason === "upfront_discount"
              ? `5% upfront payment discount settled with receipt ${receipt.receipt_no}`
              : `Adjusted with payment receipt ${receipt.receipt_no}`),
          issued_at: receivedAt,
        });
      }

      return receipt;
    },
    onSuccess: (r) => {
      if (enableWriteOff && writeOffAmount > 0) {
        toast.success(
          `Receipt ${r.receipt_no} recorded & ${formatInr(writeOffAmount)} written off (${WRITE_OFF_REASONS[writeOffReason].label})`,
        );
      } else {
        toast.success(`Receipt ${r.receipt_no} created`);
      }
      invalidateReceipt(qc, r.id, customerId ?? undefined);
      qc.invalidateQueries({ queryKey: ["write-offs"] });
      qc.invalidateQueries({ queryKey: qk.dashboard });
      if (customerId) {
        qc.invalidateQueries({ queryKey: qk.customerLedger.byCustomer(customerId) });
        qc.invalidateQueries({ queryKey: qk.customerLedger.summary(customerId) });
      }
      nav({ to: "/receipts/$receiptId", params: { receiptId: r.id } });
    },
    onError: (e) => toast.error(toUserMessage(e)),
  });

  function toggleInvoice(inv: { id: string; invoice_no: string; balance_due: number }) {
    setAllocations((prev) => {
      if (prev.some((p) => p.invoice_id === inv.id))
        return prev.filter((p) => p.invoice_id !== inv.id);
      const remaining = Math.max(0, net - prev.reduce((s, a) => s + a.amount, 0));
      const suggested = Math.min(Number(inv.balance_due), remaining);
      return [
        ...prev,
        {
          invoice_id: inv.id,
          amount: suggested,
          invoice_no: inv.invoice_no,
          balance_due: Number(inv.balance_due),
        },
      ];
    });
  }

  const canSave =
    !!customerId &&
    amount > 0 &&
    !overAllocated &&
    !overPaidInvoice &&
    !negativeAlloc &&
    !!method &&
    !!receivedAt;
  const hint = overAllocated
    ? "Allocations exceed the net receipt amount."
    : negativeAlloc
      ? "Allocation amounts cannot be negative."
      : overPaidInvoice
        ? `Allocation to ${overPaidInvoice.invoice_no} exceeds its outstanding balance of ${formatInr(overPaidInvoice.balance_due)}.`
        : !customerId
          ? "Select a customer to begin."
          : amount <= 0
            ? "Enter a receipt amount greater than zero."
            : unallocated > 0
              ? `${formatInr(unallocated)} will be saved as an unallocated advance.`
              : null;

  return (
    <div>
      <PageHeader
        title="New receipt"
        subtitle="Record a customer receipt. Leave allocations empty to save it as an unallocated advance."
        actions={
          <Button variant="ghost" size="sm" onClick={() => nav({ to: "/receipts" })}>
            <ArrowLeft className="mr-2 h-4 w-4" /> Back
          </Button>
        }
      />

      <FormLayout
        busy={mut.isPending}
        onSubmit={(e) => {
          e.preventDefault();
          if (canSave) mut.mutate();
        }}
      >
        <div className="grid gap-8 md:grid-cols-3">
          <div className="space-y-10 md:col-span-2">
            <FormSection
              title="Receipt information"
              description="Who paid, how much, and when it was received."
            >
              <FormGrid>
                <Field label="Customer" required>
                  <EntityPicker
                    type="customer"
                    value={customerId}
                    onChange={(id) => {
                      setCustomerId(id);
                      setHasManualAmount(false);
                      setAutoFilledForCustomer(null);
                      setAmount(0);
                      setAllocations([]);
                    }}
                  />
                </Field>
                <Field label="Received on" required>
                  <Input
                    type="date"
                    value={receivedAt}
                    onChange={(e) => setReceivedAt(e.target.value)}
                    required
                  />
                </Field>
                <Field label="Amount" required>
                  <Input
                    type="number"
                    step="0.01"
                    inputMode="decimal"
                    value={amount || ""}
                    onChange={(e) => {
                      setHasManualAmount(true);
                      const val = Number(e.target.value) || 0;
                      setAmount(val);
                      const newNet = Math.max(0, val - tds - charges);
                      if (invoicesQuery.data && invoicesQuery.data.length > 0) {
                        autoAllocateInvoices(newNet, invoicesQuery.data);
                      }
                    }}
                    required
                  />
                  {(suggestedAmount > 0 || quotedReferenceAmount > 0) && (
                    <div className="mt-2 space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
                        <span>
                          {suggestedAmount > 0 ? (
                            <>
                              Outstanding balance due:{" "}
                              <strong className="text-foreground font-mono font-medium">
                                {formatInr(suggestedAmount)}
                              </strong>
                            </>
                          ) : (
                            <>
                              Quoted amount ({latestActiveQuote?.quote_no}):{" "}
                              <strong className="text-foreground font-mono font-medium">
                                {formatInr(quotedReferenceAmount)}
                              </strong>
                            </>
                          )}
                        </span>
                        <div className="flex items-center gap-3">
                          {fivePctSplit && fivePctSplit.discountAmount > 0 && (
                            <button
                              type="button"
                              onClick={applyUpfrontFivePercentOffer}
                              className="inline-flex items-center gap-1 rounded-md border border-teal-300 bg-teal-50 px-2 py-0.5 text-[11px] font-semibold text-teal-800 hover:bg-teal-100 cursor-pointer dark:border-teal-800 dark:bg-teal-950/50 dark:text-teal-200"
                            >
                              <BadgePercent className="h-3 w-3" />
                              Apply 5% Upfront Offer ({formatInr(fivePctSplit.payableAmount)})
                            </button>
                          )}
                          {amount !== quotedReferenceAmount && (
                            <button
                              type="button"
                              onClick={() => {
                                setAmount(quotedReferenceAmount);
                                setHasManualAmount(false);
                                setEnableWriteOff(false);
                                setWriteOffAmount(0);
                                const newNet = Math.max(0, quotedReferenceAmount - tds - charges);
                                if (invoicesQuery.data && invoicesQuery.data.length > 0) {
                                  autoAllocateInvoices(newNet, invoicesQuery.data);
                                }
                              }}
                              className="text-primary hover:underline font-medium cursor-pointer"
                            >
                              Fill full amount
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  )}

                  {quotedReferenceAmount > 0 && amount > 0 && quotedReferenceAmount > amount && (
                    <div
                      className={
                        writeOffReason === "upfront_discount" && enableWriteOff
                          ? "mt-3 rounded-xl border border-teal-200 bg-teal-50/70 p-3 dark:border-teal-900/60 dark:bg-teal-950/30 space-y-3"
                          : "mt-3 rounded-xl border border-red-200 bg-red-50/70 p-3 dark:border-red-950/60 dark:bg-red-950/30 space-y-3"
                      }
                    >
                      <div className="flex items-start gap-2.5">
                        <input
                          type="checkbox"
                          id="enable-writeoff"
                          checked={enableWriteOff}
                          onChange={(e) => {
                            const checked = e.target.checked;
                            setEnableWriteOff(checked);
                            if (checked && (!writeOffAmount || writeOffAmount === 0)) {
                              setWriteOffAmount(Math.max(0, quotedReferenceAmount - amount));
                            }
                          }}
                          className="mt-0.5 h-4 w-4 rounded border-gray-300 text-teal-600 focus:ring-teal-500 cursor-pointer"
                        />
                        <div className="flex-1">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <label
                              htmlFor="enable-writeoff"
                              className={
                                writeOffReason === "upfront_discount" && enableWriteOff
                                  ? "text-xs font-bold text-teal-900 dark:text-teal-200 cursor-pointer block"
                                  : "text-xs font-bold text-red-900 dark:text-red-200 cursor-pointer block"
                              }
                            >
                              Clear remaining difference of{" "}
                              {formatInr(Math.max(0, quotedReferenceAmount - amount))} (Credit Note
                              / Discount)
                            </label>
                            {(!enableWriteOff || writeOffReason !== "upfront_discount") && (
                              <button
                                type="button"
                                onClick={() => {
                                  const diff = Math.max(0, quotedReferenceAmount - amount);
                                  setEnableWriteOff(true);
                                  setWriteOffReason("upfront_discount");
                                  setWriteOffAmount(diff);
                                  if (!writeOffRemarks.trim()) {
                                    setWriteOffRemarks(
                                      `5% upfront payment discount offered on ${formatInr(quotedReferenceAmount)} — balance cleared in full.`,
                                    );
                                  }
                                }}
                                className="text-[11px] font-bold text-teal-700 dark:text-teal-300 hover:underline cursor-pointer"
                              >
                                Clear as 5% Upfront Discount
                              </button>
                            )}
                          </div>
                          <p
                            className={
                              writeOffReason === "upfront_discount" && enableWriteOff
                                ? "text-[11px] text-teal-700/90 dark:text-teal-300/90 mt-0.5"
                                : "text-[11px] text-red-700/80 dark:text-red-300/80 mt-0.5"
                            }
                          >
                            Use for 5% upfront prepayment offer discounts, quality concessions, or
                            commercial settlement so the balance does not stay outstanding.
                          </p>
                        </div>
                      </div>

                      {enableWriteOff && (
                        <div className="space-y-2.5 pt-2 border-t border-border/50">
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                            <div>
                              <label className="text-[11px] font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                                Discount / Credit Note Amount (₹)
                              </label>
                              <Input
                                type="number"
                                step="0.01"
                                className="font-mono text-xs text-teal-800 dark:text-teal-200 bg-white dark:bg-slate-900 h-8"
                                value={writeOffAmount || ""}
                                onChange={(e) => setWriteOffAmount(Number(e.target.value) || 0)}
                                placeholder="0.00"
                              />
                            </div>
                            <div>
                              <label className="text-[11px] font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                                Commercial Reason
                              </label>
                              <Select
                                value={writeOffReason}
                                onValueChange={(v) => setWriteOffReason(v as WriteOffReason)}
                              >
                                <SelectTrigger className="text-xs bg-white dark:bg-slate-900 h-8">
                                  <SelectValue />
                                </SelectTrigger>
                                <SelectContent>
                                  {Object.entries(WRITE_OFF_REASONS).map(([key, meta]) => (
                                    <SelectItem key={key} value={key} className="text-xs">
                                      {meta.icon} {meta.label}
                                    </SelectItem>
                                  ))}
                                </SelectContent>
                              </Select>
                            </div>
                          </div>

                          <div>
                            <label className="text-[11px] font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                              Explanation &amp; Justification Note
                            </label>
                            <Input
                              type="text"
                              className="text-xs bg-white dark:bg-slate-900 h-8"
                              placeholder="e.g. 5% upfront payment discount against quotation total; full settlement..."
                              value={writeOffRemarks}
                              onChange={(e) => setWriteOffRemarks(e.target.value)}
                            />
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </Field>
                <Field label="Method" required>
                  <Select
                    value={method}
                    onValueChange={(v) => {
                      const m = v as typeof method;
                      setMethod(m);
                      if (m === "upi_rishi") {
                        setAccountUsed("Personal UPI - Rishi");
                      } else if (m === "upi_raman") {
                        setAccountUsed("Personal UPI - Raman");
                      } else if (m === "current_bob") {
                        setAccountUsed("Current Account BOB");
                        if (!bankName) setBankName("Bank of Baroda");
                      } else if (m === "upi_bob_current" || m === "upi_stone_tech") {
                        setAccountUsed(
                          typeof window !== "undefined" &&
                            (window.localStorage.getItem("stos_demo_mode") === "true" ||
                              window.localStorage.getItem("stos_last_auth_email")?.toLowerCase() ===
                                "demo@stonetech.in")
                            ? "Monolith Stoneworks Corporate A/c"
                            : "Stone Tech BOB Current A/c",
                        );
                        if (!bankName) setBankName("Bank of Baroda");
                      } else if (m === "cash") {
                        setAccountUsed("Cash");
                      }
                    }}
                  >
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {RECEIPT_METHODS.map((m) => (
                        <SelectItem key={m} value={m}>
                          {RECEIPT_METHOD_LABELS[m]}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </Field>
              </FormGrid>
            </FormSection>

            <FormSection
              title="Bank & reference"
              description="Optional — used for reconciliation and audit."
            >
              <FormGrid>
                <Field label="Bank name">
                  <Input
                    value={bankName}
                    onChange={(e) => setBankName(e.target.value)}
                    placeholder="e.g. HDFC Bank"
                  />
                </Field>
                <Field label="Account used">
                  <Input
                    value={accountUsed}
                    onChange={(e) => setAccountUsed(e.target.value)}
                    placeholder="e.g. Current A/c 12345"
                  />
                </Field>
                <Field label="UTR / Transaction #">
                  <Input value={referenceNo} onChange={(e) => setReferenceNo(e.target.value)} />
                </Field>
                <Field label="Cheque #">
                  <Input value={chequeNo} onChange={(e) => setChequeNo(e.target.value)} />
                </Field>
                <Field label="Cheque date">
                  <Input
                    type="date"
                    value={chequeDate}
                    onChange={(e) => setChequeDate(e.target.value)}
                  />
                </Field>
              </FormGrid>
            </FormSection>

            <FormSection
              title="Deductions"
              description="TDS and bank charges reduce the net amount available for allocation."
            >
              <FormGrid>
                <Field label="TDS deducted">
                  <Input
                    type="number"
                    step="0.01"
                    inputMode="decimal"
                    value={tds || ""}
                    onChange={(e) => setTds(Number(e.target.value) || 0)}
                  />
                </Field>
                <Field label="Bank charges">
                  <Input
                    type="number"
                    step="0.01"
                    inputMode="decimal"
                    value={charges || ""}
                    onChange={(e) => setCharges(Number(e.target.value) || 0)}
                  />
                </Field>
                <Field label="Paid To (QR / GPay / Recipient)" className="md:col-span-2">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <Select
                      value={paidToType}
                      onValueChange={(v) =>
                        setPaidToType(v as "company" | "vendor" | "agency" | "other")
                      }
                    >
                      <SelectTrigger>
                        <SelectValue placeholder="Paid To…" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="company">Company / Self Account</SelectItem>
                        <SelectItem value="vendor">Vendor QR / Account</SelectItem>
                        <SelectItem value="agency">Agency QR / Account</SelectItem>
                        <SelectItem value="other">Other Person (Misc Ledger)</SelectItem>
                      </SelectContent>
                    </Select>

                    {paidToType === "vendor" && (
                      <EntityPicker
                        type="vendor"
                        value={paidToVendorId}
                        onChange={(v) => setPaidToVendorId(v)}
                        placeholder="Select vendor…"
                      />
                    )}
                    {paidToType === "agency" && (
                      <Input
                        value={paidToOtherName}
                        onChange={(e) => setPaidToOtherName(e.target.value)}
                        placeholder="Enter installation agency name…"
                      />
                    )}
                    {paidToType === "other" && (
                      <Input
                        value={paidToOtherName}
                        onChange={(e) => setPaidToOtherName(e.target.value)}
                        placeholder="Enter person's name (Misc Ledger)…"
                      />
                    )}
                  </div>
                </Field>
                <Field label="Remarks" className="md:col-span-2">
                  <Textarea rows={2} value={remarks} onChange={(e) => setRemarks(e.target.value)} />
                </Field>
              </FormGrid>
            </FormSection>

            <FormSection
              title="Allocate to open invoices"
              description="Select invoices to settle. Anything unallocated stays on the customer ledger as an advance."
            >
              {!customerId ? (
                <p className="py-6 text-sm text-muted-foreground">
                  Select a customer to view open invoices.
                </p>
              ) : invoicesQuery.isLoading ? (
                <p className="py-6 text-sm text-muted-foreground">Loading open invoices…</p>
              ) : (invoicesQuery.data ?? []).length === 0 ? (
                <p className="py-6 text-sm text-muted-foreground">
                  No open invoices — this receipt will be saved as an unallocated advance.
                </p>
              ) : (
                <div className="rounded-md border border-border/60">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Invoice #</TableHead>
                        <TableHead>Issued</TableHead>
                        <TableHead className="text-right">Total</TableHead>
                        <TableHead className="text-right">Balance</TableHead>
                        <TableHead className="text-right">Allocate</TableHead>
                        <TableHead className="w-10" />
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {(invoicesQuery.data ?? []).map((inv) => {
                        const row = allocations.find((a) => a.invoice_id === inv.id);
                        return (
                          <TableRow key={inv.id}>
                            <TableCell className="font-mono text-xs">{inv.invoice_no}</TableCell>
                            <TableCell className="text-sm">{formatDate(inv.issue_date)}</TableCell>
                            <TableCell className="text-right tabular-nums">
                              {formatInr(inv.total)}
                            </TableCell>
                            <TableCell className="text-right tabular-nums">
                              {formatInr(inv.balance_due)}
                            </TableCell>
                            <TableCell className="text-right">
                              {row ? (
                                <Input
                                  type="number"
                                  step="0.01"
                                  inputMode="decimal"
                                  className="ml-auto w-32 text-right tabular-nums"
                                  value={row.amount}
                                  onChange={(e) =>
                                    setAllocations((prev) =>
                                      prev.map((p) =>
                                        p.invoice_id === inv.id
                                          ? { ...p, amount: Number(e.target.value) }
                                          : p,
                                      ),
                                    )
                                  }
                                />
                              ) : (
                                <Button
                                  type="button"
                                  variant="outline"
                                  size="sm"
                                  onClick={() => toggleInvoice(inv as never)}
                                >
                                  Allocate
                                </Button>
                              )}
                            </TableCell>
                            <TableCell>
                              {row && (
                                <Button
                                  type="button"
                                  variant="ghost"
                                  size="icon"
                                  aria-label={`Remove allocation for ${inv.invoice_no}`}
                                  onClick={() => toggleInvoice(inv as never)}
                                >
                                  <Trash2 className="h-4 w-4" />
                                </Button>
                              )}
                            </TableCell>
                          </TableRow>
                        );
                      })}
                    </TableBody>
                  </Table>
                </div>
              )}
            </FormSection>
          </div>

          <div className="md:sticky md:top-4 md:self-start">
            <FormSummary>
              <FormSummaryRow label="Gross amount" value={formatInr(amount)} />
              <FormSummaryRow label="Less: TDS" value={formatInr(-tds)} tone="muted" />
              <FormSummaryRow label="Less: Bank charges" value={formatInr(-charges)} tone="muted" />
              <div className="my-1 border-t border-border/60" />
              <FormSummaryRow label="Net" value={formatInr(net)} emphasis />
              {enableWriteOff && writeOffAmount > 0 && (
                <FormSummaryRow
                  label={
                    writeOffReason === "upfront_discount"
                      ? "5% Upfront Discount Credit Note"
                      : "Write-Off / Concession"
                  }
                  value={formatInr(writeOffAmount)}
                  tone="positive"
                />
              )}
              {enableWriteOff && writeOffAmount > 0 && (
                <FormSummaryRow
                  label="Total Settled on Ledger"
                  value={formatInr(net + writeOffAmount)}
                  emphasis
                />
              )}
              <div className="my-1 border-t border-border/60" />
              <FormSummaryRow label="Allocated" value={formatInr(alloc)} />
              <FormSummaryRow
                label="Unallocated advance"
                value={formatInr(unallocated)}
                emphasis={unallocated > 0}
                tone={overAllocated ? "warning" : unallocated > 0 ? "positive" : "default"}
              />
            </FormSummary>
          </div>
        </div>

        <FormActions
          busy={mut.isPending}
          hint={hint}
          secondary={
            <Button type="button" variant="ghost" onClick={() => nav({ to: "/receipts" })}>
              Cancel
            </Button>
          }
          primary={
            <Button type="submit" disabled={!canSave || mut.isPending}>
              <Save className="mr-2 h-4 w-4" /> Save receipt
            </Button>
          }
        />
      </FormLayout>
    </div>
  );
}
