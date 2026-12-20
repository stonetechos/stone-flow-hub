import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  Upload,
  FileArchive,
  CheckCircle2,
  AlertTriangle,
  Loader2,
  Trash2,
  Send,
  Paperclip,
  UserPlus,
  Sparkles,
  FileText,
  X,
} from "lucide-react";
import { PageHeader } from "@/components/layout/PageHeader";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { listCustomers } from "@/lib/customers/api";
import { listVendors } from "@/lib/vendors/api";
import { listInstallationTeams } from "@/lib/installation/teams";
import { RECEIPT_METHODS, RECEIPT_METHOD_LABELS, type ReceiptMethod } from "@/lib/receipts/schema";
import {
  invalidateReceipt,
  invalidateVendorPayment,
  invalidateInstallationLedger,
} from "@/lib/query-invalidation";
import { qk } from "@/lib/query-keys";
import { formatInr } from "@/lib/format";
import { toUserMessage } from "@/lib/errors";
import { extractWhatsappFiles } from "@/lib/main-accounts-import/zip-extractor";
import {
  parseMainAccountsWhatsappChat,
  type AccountEntryType,
  type DirectoryEntity,
  type ParsedAccountRow,
} from "@/lib/main-accounts-import/parser";
import {
  clearMainAccountsDraft,
  loadMainAccountsDraft,
  saveMainAccountsDraft,
} from "@/lib/main-accounts-import/draft-store";
import { postMainAccountRow } from "@/lib/main-accounts-import/poster";
import {
  QuickRegisterPartyDialog,
  type RegisterPartyRole,
} from "@/components/main-accounts-import/QuickRegisterPartyDialog";

export const Route = createFileRoute("/_authenticated/main-accounts-import")({
  ssr: false,
  component: MainAccountsImportPage,
});

type FilterTab = "all" | "receivings" | "disbursals" | "direct" | "miscellaneous" | "posted";

const ENTRY_TYPE_LABELS: Record<AccountEntryType, string> = {
  customer_receipt: "Customer Receipt (In)",
  vendor_payment: "Vendor Payment (Out)",
  agency_payment: "Agency Payment (Out)",
  business_expense: "Business Expense (Out)",
  customer_to_vendor: "Customer → Vendor Direct",
  customer_to_agency: "Customer → Agency Direct",
  customer_to_misc: "Customer → Misc Direct",
};

function MainAccountsImportPage() {
  const qc = useQueryClient();
  const [rows, setRows] = useState<ParsedAccountRow[]>(() => loadMainAccountsDraft()?.rows ?? []);
  const [sourceName, setSourceName] = useState<string>(
    () => loadMainAccountsDraft()?.sourceName ?? "",
  );
  const [pasteText, setPasteText] = useState("");
  const [showPasteBox, setShowPasteBox] = useState(false);
  const [filterTab, setFilterTab] = useState<FilterTab>("all");
  const [parsing, setParsing] = useState(false);
  const [posting, setPosting] = useState(false);
  const [previewAtt, setPreviewAtt] = useState<{ name: string; url: string; mime?: string } | null>(
    null,
  );
  const [registerCtx, setRegisterCtx] = useState<{
    open: boolean;
    rowId: string;
    role: RegisterPartyRole;
    name: string;
  }>({ open: false, rowId: "", role: "vendor", name: "" });

  const customersQ = useQuery({
    queryKey: qk.customers.list(),
    queryFn: () => listCustomers(),
  });
  const vendorsQ = useQuery({
    queryKey: qk.vendors.list(),
    queryFn: () => listVendors(),
  });
  const agenciesQ = useQuery({
    queryKey: qk.installationTeams.all,
    queryFn: () => listInstallationTeams(),
  });

  const customers: DirectoryEntity[] = useMemo(
    () =>
      (customersQ.data ?? []).map((c) => ({
        id: c.id,
        name: c.name,
        code: c.customer_code,
        company: c.company_name,
        phone: c.primary_phone,
      })),
    [customersQ.data],
  );
  const vendors: DirectoryEntity[] = useMemo(
    () =>
      (vendorsQ.data ?? []).map((v) => ({
        id: v.id,
        name: v.company_name,
        code: v.vendor_code,
        company: v.contact_person,
        phone: v.mobile_number,
      })),
    [vendorsQ.data],
  );
  const agencies: DirectoryEntity[] = useMemo(
    () =>
      (agenciesQ.data ?? []).map((a) => ({
        id: a.id,
        name: a.name,
        code: a.team_code,
        company: a.supervisor_name,
        phone: a.supervisor_phone,
      })),
    [agenciesQ.data],
  );

  // Persist draft automatically whenever rows change so navigating away never loses work
  useEffect(() => {
    if (rows.length > 0) {
      saveMainAccountsDraft({
        sourceName: sourceName || "Main Accounts Group",
        importedAt: new Date().toISOString(),
        rows,
      });
    }
  }, [rows, sourceName]);

  const handleFileUpload = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setParsing(true);
    try {
      const bundle = await extractWhatsappFiles(files);
      const parsed = parseMainAccountsWhatsappChat({
        rawText: bundle.chatText,
        attachments: bundle.attachments,
        customers,
        vendors,
        agencies,
      });
      if (parsed.length === 0) {
        toast.warning("No payment or expense messages were detected in that export.");
        return;
      }
      setRows(parsed);
      setSourceName(bundle.chatFilename || files[0].name);
      toast.success(
        `Analyzed ${parsed.length} entries (${bundle.attachments.size} sequential attachments linked).`,
      );
    } catch (e) {
      toast.error(toUserMessage(e));
    } finally {
      setParsing(false);
    }
  };

  const handleParsePasted = () => {
    if (!pasteText.trim()) {
      toast.error("Paste WhatsApp chat lines first.");
      return;
    }
    const parsed = parseMainAccountsWhatsappChat({
      rawText: pasteText,
      customers,
      vendors,
      agencies,
    });
    if (parsed.length === 0) {
      toast.warning("No payment entries detected in the pasted text.");
      return;
    }
    setRows(parsed);
    setSourceName("Pasted Main Accounts Chat");
    setShowPasteBox(false);
    toast.success(`Analyzed ${parsed.length} entries into the editable datasheet.`);
  };

  const updateRow = (id: string, patch: Partial<ParsedAccountRow>) => {
    setRows((prev) => prev.map((r) => (r.id === id ? { ...r, ...patch } : r)));
  };

  const removeRow = (id: string) => {
    setRows((prev) => prev.filter((r) => r.id !== id));
  };

  const handleClearAll = () => {
    setRows([]);
    setSourceName("");
    clearMainAccountsDraft();
    toast.info("Cleared imported datasheet.");
  };

  const handleRegisteredParty = (res: { role: RegisterPartyRole; id: string; name: string }) => {
    const targetNameLower = registerCtx.name.trim().toLowerCase();
    setRows((prev) =>
      prev.map((r) => {
        const matchesRow =
          r.id === registerCtx.rowId ||
          (targetNameLower.length >= 3 &&
            (r.recipientNameInput.trim().toLowerCase() === targetNameLower ||
              r.customerNameInput.trim().toLowerCase() === targetNameLower));
        if (!matchesRow) return r;

        if (res.role === "vendor") {
          return {
            ...r,
            vendorId: res.id,
            recipientNameInput: res.name,
            entryType:
              r.entryType === "customer_to_misc" || r.entryType === "customer_to_agency"
                ? "customer_to_vendor"
                : r.entryType === "customer_receipt" && !r.customerId
                  ? "vendor_payment"
                  : r.entryType,
            isMiscellaneous: false,
            postError: undefined,
          };
        }
        if (res.role === "agency") {
          return {
            ...r,
            agencyId: res.id,
            recipientNameInput: res.name,
            entryType:
              r.entryType === "customer_to_misc" || r.entryType === "customer_to_vendor"
                ? "customer_to_agency"
                : r.entryType === "vendor_payment" || r.entryType === "customer_receipt"
                  ? "agency_payment"
                  : r.entryType,
            isMiscellaneous: false,
            postError: undefined,
          };
        }
        return {
          ...r,
          customerId: res.id,
          customerNameInput: res.name,
          isMiscellaneous: false,
          postError: undefined,
        };
      }),
    );
  };

  const handlePostSelected = async () => {
    const targets = rows.filter((r) => r.selected && !r.posted);
    if (targets.length === 0) {
      toast.warning("Select at least one unposted row to post.");
      return;
    }
    setPosting(true);
    let okCount = 0;
    let failCount = 0;

    for (const row of targets) {
      try {
        const res = await postMainAccountRow(row);
        okCount += 1;
        updateRow(row.id, {
          posted: true,
          selected: false,
          postedRef: res.ref,
          postError: undefined,
        });
      } catch (e) {
        failCount += 1;
        updateRow(row.id, {
          postError: toUserMessage(e),
        });
      }
    }

    invalidateReceipt(qc);
    invalidateVendorPayment(qc);
    invalidateInstallationLedger(qc);
    await qc.invalidateQueries({ queryKey: ["business_expenses"] });
    setPosting(false);

    if (okCount > 0 && failCount === 0) {
      toast.success(`Successfully posted all ${okCount} entries into STOS ledgers!`);
    } else if (okCount > 0) {
      toast.warning(`Posted ${okCount} entries. ${failCount} need attention (highlighted in red).`);
    } else {
      toast.error(`Could not post ${failCount} entries. Check highlighted errors.`);
    }
  };

  const filteredRows = useMemo(() => {
    return rows.filter((r) => {
      if (filterTab === "posted") return Boolean(r.posted);
      if (filterTab === "miscellaneous") return r.isMiscellaneous && !r.posted;
      if (filterTab === "receivings") return r.entryType === "customer_receipt";
      if (filterTab === "disbursals") {
        return (
          r.entryType === "vendor_payment" ||
          r.entryType === "agency_payment" ||
          r.entryType === "business_expense"
        );
      }
      if (filterTab === "direct") {
        return (
          r.entryType === "customer_to_vendor" ||
          r.entryType === "customer_to_agency" ||
          r.entryType === "customer_to_misc"
        );
      }
      return true;
    });
  }, [rows, filterTab]);

  const counts = useMemo(() => {
    const misc = rows.filter((r) => r.isMiscellaneous && !r.posted).length;
    const posted = rows.filter((r) => r.posted).length;
    const selected = rows.filter((r) => r.selected && !r.posted).length;
    const totalAmt = rows
      .filter((r) => r.selected && !r.posted)
      .reduce((s, r) => s + (Number(r.amount) || 0), 0);
    return { total: rows.length, misc, posted, selected, totalAmt };
  }, [rows]);

  return (
    <div className="space-y-4">
      <PageHeader
        title="Main Accounts Group — WhatsApp Import"
        subtitle="Import WhatsApp chat exports (.zip or .txt + attachments) in chronological sequence, edit AI-extracted entries, register miscellaneous parties, and batch-post into STOS."
        actions={
          rows.length > 0 ? (
            <div className="flex flex-wrap items-center gap-2">
              <Button variant="outline" size="sm" onClick={handleClearAll} disabled={posting}>
                <Trash2 className="h-3.5 w-3.5 mr-1.5" />
                Clear Draft
              </Button>
              <Button
                size="sm"
                disabled={posting || counts.selected === 0}
                onClick={() => void handlePostSelected()}
                className="bg-emerald-600 hover:bg-emerald-700 text-white"
              >
                {posting ? (
                  <Loader2 className="h-4 w-4 mr-1.5 animate-spin" />
                ) : (
                  <Send className="h-4 w-4 mr-1.5" />
                )}
                Post {counts.selected} Selected ({formatInr(counts.totalAmt)})
              </Button>
            </div>
          ) : undefined
        }
      />

      {/* Upload / Import Card */}
      <Card className="shadow-1">
        <CardContent className="p-4 flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2 font-semibold text-sm">
              <FileArchive className="h-4 w-4 text-primary" />
              <span>Import &ldquo;Main Accounts Group&rdquo; Export</span>
              {sourceName && (
                <Badge variant="secondary" className="text-[11px]">
                  Active Draft: {sourceName}
                </Badge>
              )}
            </div>
            <p className="text-xs text-muted-foreground">
              Export chat from WhatsApp (<strong>With Media</strong> as <code>.zip</code>, or select{" "}
              <code>_chat.txt</code> + attachment photos/PDFs together). All edits are auto-saved.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <label className="inline-flex items-center gap-1.5 rounded-md bg-primary px-3 py-2 text-xs font-semibold text-primary-foreground cursor-pointer hover:opacity-90">
              {parsing ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Upload className="h-3.5 w-3.5" />
              )}
              <span>Choose .ZIP / .TXT + Media</span>
              <input
                type="file"
                multiple
                accept=".zip,.txt,image/*,.pdf"
                className="hidden"
                onChange={(e) => {
                  void handleFileUpload(e.target.files);
                  e.target.value = "";
                }}
              />
            </label>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setShowPasteBox((v) => !v)}
            >
              <Sparkles className="h-3.5 w-3.5 mr-1.5" />
              Paste Chat Text
            </Button>
          </div>
        </CardContent>

        {showPasteBox && (
          <CardContent className="pt-0 pb-4 space-y-2 border-t mt-2 pt-3">
            <Textarea
              rows={5}
              value={pasteText}
              onChange={(e) => setPasteText(e.target.value)}
              placeholder="Paste WhatsApp messages here (e.g. [18/12/26, 4:15 PM] Raman: Nagesh Rabari rcvd 50k gpay)"
            />
            <div className="flex justify-end gap-2">
              <Button variant="ghost" size="sm" onClick={() => setShowPasteBox(false)}>
                Cancel
              </Button>
              <Button size="sm" onClick={handleParsePasted}>
                Analyze into Datasheet
              </Button>
            </div>
          </CardContent>
        )}
      </Card>

      {/* Filter Tabs & Summary */}
      {rows.length > 0 && (
        <>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  ["all", `All (${counts.total})`],
                  ["receivings", "Receivings"],
                  ["disbursals", "Disbursals"],
                  ["direct", "Customer → Vendor/Agency"],
                  ["miscellaneous", `Miscellaneous (${counts.misc})`],
                  ["posted", `Posted (${counts.posted})`],
                ] as Array<[FilterTab, string]>
              ).map(([tab, label]) => (
                <Button
                  key={tab}
                  type="button"
                  size="sm"
                  variant={filterTab === tab ? "default" : "outline"}
                  className="h-7 text-xs"
                  onClick={() => setFilterTab(tab)}
                >
                  {label}
                </Button>
              ))}
            </div>

            <div className="flex items-center gap-2 text-xs">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="h-7 text-xs"
                onClick={() =>
                  setRows((prev) => prev.map((r) => (r.posted ? r : { ...r, selected: true })))
                }
              >
                Select All Unposted
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="h-7 text-xs"
                onClick={() => setRows((prev) => prev.map((r) => ({ ...r, selected: false })))}
              >
                Deselect All
              </Button>
            </div>
          </div>

          {/* Editable Datasheet Table */}
          <Card className="shadow-1">
            <CardHeader className="py-3 px-4 border-b">
              <CardTitle className="text-sm font-semibold flex items-center justify-between">
                <span>Editable Accounting Datasheet ({filteredRows.length} rows)</span>
                <span className="text-xs font-normal text-muted-foreground">
                  Edit any AI-misread shortform, amount, or party before posting
                </span>
              </CardTitle>
            </CardHeader>
            <CardContent className="p-0 overflow-x-auto">
              <table className="w-full text-xs min-w-[1120px]">
                <thead className="bg-muted/50 border-b">
                  <tr className="text-left">
                    <th className="p-2 w-8 text-center">#</th>
                    <th className="p-2 w-28">Date</th>
                    <th className="p-2 w-44">Entry Type</th>
                    <th className="p-2 w-28">Amount (₹)</th>
                    <th className="p-2 w-36">Method</th>
                    <th className="p-2 w-56">Party / Customer / Vendor / Agency</th>
                    <th className="p-2 w-56">Description &amp; Raw Chat</th>
                    <th className="p-2 w-28">Attachment</th>
                    <th className="p-2 w-28 text-right">Status / Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {filteredRows.map((row) => {
                    const needsCustomer =
                      row.entryType === "customer_receipt" ||
                      row.entryType === "customer_to_vendor" ||
                      row.entryType === "customer_to_agency" ||
                      row.entryType === "customer_to_misc";
                    const needsVendor =
                      row.entryType === "vendor_payment" || row.entryType === "customer_to_vendor";
                    const needsAgency =
                      row.entryType === "agency_payment" || row.entryType === "customer_to_agency";

                    return (
                      <tr
                        key={row.id}
                        className={
                          row.posted
                            ? "bg-emerald-50/40 dark:bg-emerald-950/15"
                            : row.postError
                              ? "bg-red-50/50 dark:bg-red-950/20"
                              : row.isMiscellaneous
                                ? "bg-amber-50/40 dark:bg-amber-950/15"
                                : "hover:bg-muted/25"
                        }
                      >
                        <td className="p-2 text-center align-top">
                          <input
                            type="checkbox"
                            checked={row.selected}
                            disabled={row.posted}
                            onChange={(e) => updateRow(row.id, { selected: e.target.checked })}
                            className="mt-1.5"
                          />
                          <div className="text-[10px] text-muted-foreground">{row.seq}</div>
                        </td>

                        <td className="p-2 align-top">
                          <Input
                            type="date"
                            value={row.entryDate}
                            disabled={row.posted}
                            onChange={(e) => updateRow(row.id, { entryDate: e.target.value })}
                            className="h-7 text-xs px-1.5"
                          />
                          <div className="text-[10px] text-muted-foreground mt-0.5 truncate">
                            {row.sender}
                          </div>
                        </td>

                        <td className="p-2 align-top">
                          <Select
                            value={row.entryType}
                            disabled={row.posted}
                            onValueChange={(v) =>
                              updateRow(row.id, {
                                entryType: v as AccountEntryType,
                                postError: undefined,
                              })
                            }
                          >
                            <SelectTrigger className="h-7 text-xs">
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              {Object.entries(ENTRY_TYPE_LABELS).map(([val, lbl]) => (
                                <SelectItem key={val} value={val}>
                                  {lbl}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                          {row.isMiscellaneous && !row.posted && (
                            <Badge
                              variant="outline"
                              className="mt-1 text-[10px] border-amber-400 text-amber-700"
                            >
                              Misc / Unregistered
                            </Badge>
                          )}
                        </td>

                        <td className="p-2 align-top">
                          <Input
                            type="number"
                            value={row.amount || ""}
                            disabled={row.posted}
                            onChange={(e) =>
                              updateRow(row.id, { amount: Number(e.target.value) || 0 })
                            }
                            className="h-7 text-xs font-mono"
                          />
                        </td>

                        <td className="p-2 align-top">
                          <Select
                            value={row.method}
                            disabled={row.posted}
                            onValueChange={(v) => updateRow(row.id, { method: v as ReceiptMethod })}
                          >
                            <SelectTrigger className="h-7 text-xs">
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
                          <Input
                            placeholder="Ref / UTR"
                            value={row.referenceNo}
                            disabled={row.posted}
                            onChange={(e) => updateRow(row.id, { referenceNo: e.target.value })}
                            className="h-6 text-[11px] mt-1"
                          />
                        </td>

                        <td className="p-2 align-top space-y-1.5">
                          {needsCustomer && (
                            <Select
                              value={row.customerId || "__unselected__"}
                              disabled={row.posted}
                              onValueChange={(v) => {
                                if (v === "__unselected__") {
                                  updateRow(row.id, { customerId: undefined });
                                } else {
                                  const found = customers.find((c) => c.id === v);
                                  updateRow(row.id, {
                                    customerId: v,
                                    customerNameInput: found?.name ?? row.customerNameInput,
                                    isMiscellaneous: false,
                                  });
                                }
                              }}
                            >
                              <SelectTrigger className="h-7 text-xs">
                                <SelectValue
                                  placeholder={`Customer: ${row.customerNameInput || "Select..."}`}
                                />
                              </SelectTrigger>
                              <SelectContent>
                                <SelectItem value="__unselected__">
                                  {row.customerNameInput
                                    ? `Unmatched: ${row.customerNameInput}`
                                    : "Select Customer..."}
                                </SelectItem>
                                {customers.map((c) => (
                                  <SelectItem key={c.id} value={c.id}>
                                    {c.name} {c.code ? `(${c.code})` : ""}
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          )}

                          {needsVendor && (
                            <Select
                              value={row.vendorId || "__unselected__"}
                              disabled={row.posted}
                              onValueChange={(v) => {
                                if (v === "__unselected__") {
                                  updateRow(row.id, { vendorId: undefined });
                                } else {
                                  const found = vendors.find((x) => x.id === v);
                                  updateRow(row.id, {
                                    vendorId: v,
                                    recipientNameInput: found?.name ?? row.recipientNameInput,
                                    isMiscellaneous: false,
                                  });
                                }
                              }}
                            >
                              <SelectTrigger className="h-7 text-xs">
                                <SelectValue
                                  placeholder={`Vendor: ${row.recipientNameInput || "Select..."}`}
                                />
                              </SelectTrigger>
                              <SelectContent>
                                <SelectItem value="__unselected__">
                                  {row.recipientNameInput
                                    ? `Unmatched: ${row.recipientNameInput}`
                                    : "Select Vendor..."}
                                </SelectItem>
                                {vendors.map((v) => (
                                  <SelectItem key={v.id} value={v.id}>
                                    {v.name} {v.code ? `(${v.code})` : ""}
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          )}

                          {needsAgency && (
                            <Select
                              value={row.agencyId || "__unselected__"}
                              disabled={row.posted}
                              onValueChange={(v) => {
                                if (v === "__unselected__") {
                                  updateRow(row.id, { agencyId: undefined });
                                } else {
                                  const found = agencies.find((a) => a.id === v);
                                  updateRow(row.id, {
                                    agencyId: v,
                                    recipientNameInput: found?.name ?? row.recipientNameInput,
                                    isMiscellaneous: false,
                                  });
                                }
                              }}
                            >
                              <SelectTrigger className="h-7 text-xs">
                                <SelectValue
                                  placeholder={`Agency: ${row.recipientNameInput || "Select..."}`}
                                />
                              </SelectTrigger>
                              <SelectContent>
                                <SelectItem value="__unselected__">
                                  {row.recipientNameInput
                                    ? `Unmatched: ${row.recipientNameInput}`
                                    : "Select Agency..."}
                                </SelectItem>
                                {agencies.map((a) => (
                                  <SelectItem key={a.id} value={a.id}>
                                    {a.name}
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                          )}

                          {row.entryType === "customer_to_misc" && (
                            <Input
                              value={row.recipientNameInput}
                              disabled={row.posted}
                              placeholder="Misc recipient name"
                              onChange={(e) =>
                                updateRow(row.id, { recipientNameInput: e.target.value })
                              }
                              className="h-7 text-xs"
                            />
                          )}

                          {!row.posted &&
                            ((needsCustomer && !row.customerId) ||
                              (needsVendor && !row.vendorId) ||
                              (needsAgency && !row.agencyId) ||
                              row.entryType === "customer_to_misc") && (
                              <Select
                                value=""
                                onValueChange={(role) => {
                                  const defaultName =
                                    role === "customer" && !row.customerId
                                      ? row.customerNameInput || row.recipientNameInput
                                      : row.recipientNameInput || row.customerNameInput;
                                  setRegisterCtx({
                                    open: true,
                                    rowId: row.id,
                                    role: role as RegisterPartyRole,
                                    name: defaultName,
                                  });
                                }}
                              >
                                <SelectTrigger className="h-6 text-[11px] border-dashed border-primary/50 text-primary">
                                  <span className="flex items-center gap-1">
                                    <UserPlus className="h-3 w-3" />
                                    Register as Vendor / Customer / Agency...
                                  </span>
                                </SelectTrigger>
                                <SelectContent>
                                  <SelectItem value="vendor">Register as Vendor</SelectItem>
                                  <SelectItem value="customer">Register as Customer</SelectItem>
                                  <SelectItem value="agency">Register as Agency</SelectItem>
                                </SelectContent>
                              </Select>
                            )}
                        </td>

                        <td className="p-2 align-top space-y-1">
                          <Input
                            value={row.description}
                            disabled={row.posted}
                            onChange={(e) => updateRow(row.id, { description: e.target.value })}
                            className="h-7 text-xs"
                          />
                          <div
                            className="text-[10px] text-muted-foreground line-clamp-2"
                            title={row.rawMessage}
                          >
                            WA: {row.rawMessage}
                          </div>
                        </td>

                        <td className="p-2 align-top">
                          {row.attachmentName ? (
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              className="h-7 text-[11px] px-2 max-w-full"
                              onClick={() => {
                                if (row.attachmentUrl) {
                                  setPreviewAtt({
                                    name: row.attachmentName!,
                                    url: row.attachmentUrl,
                                    mime: row.attachmentMime,
                                  });
                                } else {
                                  toast.info(
                                    `Attachment "${row.attachmentName}" was linked in sequence (re-upload .zip to preview image).`,
                                  );
                                }
                              }}
                            >
                              {row.attachmentMime?.startsWith("image/") ? (
                                <Paperclip className="h-3 w-3 mr-1 shrink-0" />
                              ) : (
                                <FileText className="h-3 w-3 mr-1 shrink-0" />
                              )}
                              <span className="truncate">{row.attachmentName}</span>
                            </Button>
                          ) : (
                            <span className="text-[10px] text-muted-foreground">—</span>
                          )}
                        </td>

                        <td className="p-2 align-top text-right">
                          {row.posted ? (
                            <Badge className="bg-emerald-600 text-white text-[10px]">
                              <CheckCircle2 className="h-3 w-3 mr-1" />
                              {row.postedRef || "Posted"}
                            </Badge>
                          ) : (
                            <div className="flex flex-col items-end gap-1">
                              {row.postError && (
                                <span
                                  className="text-[10px] text-red-600 flex items-center gap-0.5 text-left"
                                  title={row.postError}
                                >
                                  <AlertTriangle className="h-3 w-3 shrink-0" />
                                  <span className="line-clamp-2">{row.postError}</span>
                                </span>
                              )}
                              <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                className="h-6 px-1.5 text-muted-foreground hover:text-destructive"
                                onClick={() => removeRow(row.id)}
                                title="Remove row"
                              >
                                <X className="h-3.5 w-3.5" />
                              </Button>
                            </div>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </CardContent>
          </Card>
        </>
      )}

      <QuickRegisterPartyDialog
        open={registerCtx.open}
        onOpenChange={(open) => setRegisterCtx((prev) => ({ ...prev, open }))}
        initialRole={registerCtx.role}
        initialName={registerCtx.name}
        onRegistered={handleRegisteredParty}
      />

      <Dialog open={Boolean(previewAtt)} onOpenChange={(o) => !o && setPreviewAtt(null)}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle className="text-sm">{previewAtt?.name}</DialogTitle>
          </DialogHeader>
          {previewAtt &&
            (previewAtt.mime === "application/pdf" ? (
              <iframe src={previewAtt.url} className="w-full h-[70vh] rounded border" />
            ) : (
              <img
                src={previewAtt.url}
                alt={previewAtt.name}
                className="max-h-[70vh] w-auto mx-auto rounded border object-contain"
              />
            ))}
        </DialogContent>
      </Dialog>
    </div>
  );
}
