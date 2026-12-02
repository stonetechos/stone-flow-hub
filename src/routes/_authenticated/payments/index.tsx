import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Plus,
  Wallet,
  Banknote,
  HandCoins,
  Users,
  Factory,
  Landmark,
  Smartphone,
  AlertCircle,
  ShieldAlert,
  BadgePercent,
} from "lucide-react";
import { RecordWriteOffDialog } from "@/components/write-offs/RecordWriteOffDialog";
import type { WriteOffReason } from "@/lib/write-offs/api";
import { toast } from "sonner";
import { PageHeader } from "@/components/layout/PageHeader";
import { EmptyState, ErrorBlock, SkeletonTable } from "@/components/layout/States";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { useDebouncedValue } from "@/hooks/use-debounced-value";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { RowActions } from "@/components/data/RowActions";
import { ConfirmDialog } from "@/components/data/ConfirmDialog";
import { DataToolbar } from "@/components/data/DataToolbar";
import { DataTableShell } from "@/components/data/DataTableShell";
import { TablePagination } from "@/components/data/Pagination";
import { ColumnsMenu, type ColumnDef } from "@/components/data/ColumnsMenu";
import { DensityMenu } from "@/components/data/DensityMenu";
import { cn } from "@/lib/utils";
import {
  formatPaymentMethodDisplay,
  getPaymentAccountCategory,
  getPaymentMethodBadgeClass,
  type PaymentAccountCategory,
} from "@/lib/payments/method-display";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogBody,
  DialogFooter,
} from "@/components/ui/dialog";
import { Field } from "@/components/forms/Field";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useTablePrefs } from "@/hooks/use-table-prefs";
import { qk } from "@/lib/query-keys";
import { toUserMessage } from "@/lib/errors";
import { deletePayment, listPaymentRegister, type PaymentRegisterRow } from "@/lib/payments/crud";
import { deleteReceipt, getReceipt, type ReceiptListItem } from "@/lib/receipts/api";
import { EditReceiptDialog } from "@/components/receipts/EditReceiptDialog";
import { EditVendorPaymentDialog } from "@/components/vendor-payments/EditVendorPaymentDialog";
import {
  deleteVendorPayment,
  listVendorPayments,
  type VendorPaymentListItem,
} from "@/lib/vendor-payments/api";
import {
  listInstallationAgencies,
  type InstallationAgencyRow,
} from "@/lib/installation-agencies/api";
import {
  listInstallationLedger,
  createInstallationLedgerEntry,
} from "@/lib/installation-ledger/api";
import { invalidatePayment, invalidateVendorPayment } from "@/lib/query-invalidation";
import { useRoles } from "@/hooks/use-roles";
import { formatInr, formatDate, toIndicDigits } from "@/lib/format";
import { transliterateName } from "@/lib/i18n/transliterate";
import { AccountingGuard } from "@/components/auth/AccountingGuard";
import { useTranslation } from "react-i18next";

export const Route = createFileRoute("/_authenticated/payments/")({
  ssr: false,
  component: UnifiedPaymentsPage,
  validateSearch: (s: Record<string, unknown>): { q?: string; tab?: string } => ({
    q: typeof s.q === "string" ? s.q : undefined,
    tab: typeof s.tab === "string" ? s.tab : undefined,
  }),
});

function UnifiedPaymentsPage() {
  const { t } = useTranslation();
  const search = Route.useSearch();
  const nav = useNavigate();
  const [writeOffOpen, setWriteOffOpen] = useState(false);
  const [writeOffDefaultReason, setWriteOffDefaultReason] =
    useState<WriteOffReason>("quality_issue");
  const [activeTab, setActiveTab] = useState<"customer" | "vendor" | "agency">(
    (search.tab as "customer" | "vendor" | "agency") || "customer",
  );

  useEffect(() => {
    if (search.tab === "customer" || search.tab === "vendor" || search.tab === "agency") {
      setActiveTab(search.tab);
    }
  }, [search.tab]);

  const handleTabChange = (val: string) => {
    const nextTab = val as "customer" | "vendor" | "agency";
    setActiveTab(nextTab);
    void nav({
      to: "/payments",
      search: { tab: nextTab },
      replace: true,
    });
  };

  return (
    <AccountingGuard moduleName="Payments & Disbursements">
      <div className="space-y-6">
        <PageHeader
          title={t("payments.unified.title", "Payments & Disbursements")}
          subtitle={t(
            "payments.unified.subtitle",
            "Customer receipts, vendor bill payments, and installation agency disbursements under Money Flow.",
          )}
          actions={
            <div className="flex flex-wrap items-center gap-2">
              <Button asChild size="sm">
                <Link to="/receipts/new">
                  <Plus className="mr-1.5 h-3.5 w-3.5" />
                  {t("payments.recordCustomer", "Record Customer Payment")}
                </Link>
              </Button>
              <Button asChild size="sm" variant="outline">
                <Link to="/vendor-payments/new">
                  <Plus className="mr-1.5 h-3.5 w-3.5" />
                  {t("payments.recordVendor", "Record Vendor Payment")}
                </Link>
              </Button>
              <Button
                size="sm"
                variant="outline"
                className="border-teal-300 text-teal-800 hover:bg-teal-50 hover:text-teal-900 dark:border-teal-800 dark:text-teal-300"
                onClick={() => {
                  setWriteOffDefaultReason("upfront_discount");
                  setWriteOffOpen(true);
                }}
              >
                <BadgePercent className="mr-1.5 h-3.5 w-3.5" />
                5% Upfront Discount
              </Button>
              <Button
                size="sm"
                variant="outline"
                className="border-red-200 text-red-700 hover:bg-red-50 hover:text-red-800 dark:border-red-900/60 dark:text-red-300"
                onClick={() => {
                  setWriteOffDefaultReason("quality_issue");
                  setWriteOffOpen(true);
                }}
              >
                <ShieldAlert className="mr-1.5 h-3.5 w-3.5" />
                Record Write-Off
              </Button>
            </div>
          }
        />

        <Tabs value={activeTab} onValueChange={handleTabChange} className="space-y-4">
          <TabsList className="flex w-full overflow-x-auto scrollbar-none touch-pan-x flex-nowrap justify-start md:inline-flex">
            <TabsTrigger value="customer" className="gap-2">
              <Wallet className="h-4 w-4" />
              <span>{t("payments.tabs.customer", "Customer Payments")}</span>
            </TabsTrigger>
            <TabsTrigger value="vendor" className="gap-2">
              <Banknote className="h-4 w-4" />
              <span>{t("payments.tabs.vendor", "Vendor Payments")}</span>
            </TabsTrigger>
            <TabsTrigger value="agency" className="gap-2">
              <HandCoins className="h-4 w-4" />
              <span>{t("payments.tabs.agency", "Agency Payments")}</span>
            </TabsTrigger>
          </TabsList>

          <TabsContent value="customer">
            <CustomerPaymentsTab />
          </TabsContent>

          <TabsContent value="vendor">
            <VendorPaymentsTab />
          </TabsContent>

          <TabsContent value="agency">
            <AgencyPaymentsTab />
          </TabsContent>
        </Tabs>

        <RecordWriteOffDialog
          open={writeOffOpen}
          onOpenChange={setWriteOffOpen}
          defaultReason={writeOffDefaultReason}
        />
      </div>
    </AccountingGuard>
  );
}

// ======================================================================
// 1. Customer Payments Tab
// ======================================================================
function CustomerPaymentsTab() {
  const { t, i18n } = useTranslation();
  const qc = useQueryClient();
  const nav = useNavigate();
  const roles = useRoles();
  const [q, setQ] = useState("");
  const dq = useDebouncedValue(q, 250);
  const [selectedAccountFilter, setSelectedAccountFilter] = useState<
    PaymentAccountCategory | "all"
  >("all");
  const [toDelete, setToDelete] = useState<PaymentRegisterRow | null>(null);
  const [editingReceipt, setEditingReceipt] = useState<ReceiptListItem | null>(null);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const { prefs, setDensity, toggleColumn, isHidden } = useTablePrefs("payments");

  const columnDefs: ColumnDef[] = useMemo(
    () => [
      { key: "no", label: t("payments.columns.receiptNo", "Receipt / Customer"), required: true },
      { key: "customer", label: t("common.customer", "Customer") },
      { key: "invoice", label: t("payments.columns.invoice", "Invoice") },
      { key: "method", label: t("payments.columns.method", "Method") },
      { key: "reference", label: t("payments.columns.reference", "Reference") },
      { key: "date", label: t("payments.columns.date", "Date") },
      { key: "amount", label: t("payments.columns.amount", "Amount") },
    ],
    [t],
  );

  const query = useQuery({
    queryKey: qk.paymentRegister.list(dq),
    queryFn: () => listPaymentRegister(dq),
    staleTime: 60_000,
    gcTime: 10 * 60_000,
    placeholderData: (previousData) => previousData,
  });

  const del = useMutation({
    mutationFn: async (row: PaymentRegisterRow) => {
      if (row.source === "receipt") {
        await deleteReceipt(row.id);
      } else {
        await deletePayment(row.id);
      }
    },
    onSuccess: () => {
      toast.success(t("payments.customer.deletedToast", "Payment deleted"));
      invalidatePayment(qc);
      void qc.invalidateQueries({ queryKey: qk.paymentRegister.all });
      void qc.invalidateQueries({ queryKey: qk.receipts.all });
      void qc.invalidateQueries({ queryKey: ["customer-ledger-summaries"] });
      setToDelete(null);
    },
    onError: (e) => toast.error(toUserMessage(e)),
  });

  const rows = useMemo(() => query.data ?? [], [query.data]);

  const accountStats = useMemo(() => {
    let bobTotal = 0;
    let bobCount = 0;
    let rishiTotal = 0;
    let rishiCount = 0;
    let ramanTotal = 0;
    let ramanCount = 0;
    let cashTotal = 0;
    let cashCount = 0;
    let otherTotal = 0;
    let otherCount = 0;

    for (const r of rows) {
      const amt = Number(r.amount) || 0;
      const cat = getPaymentAccountCategory({
        method: r.method,
        account_used: r.account_used,
        bank_name: r.bank_name,
        notes: r.notes,
      });

      if (cat === "bob_current") {
        bobTotal += amt;
        bobCount += 1;
      } else if (cat === "upi_rishi") {
        rishiTotal += amt;
        rishiCount += 1;
      } else if (cat === "upi_raman") {
        ramanTotal += amt;
        ramanCount += 1;
      } else if (cat === "cash") {
        cashTotal += amt;
        cashCount += 1;
      } else {
        otherTotal += amt;
        otherCount += 1;
      }
    }

    const grandTotal = bobTotal + rishiTotal + ramanTotal + cashTotal + otherTotal;

    return {
      bob: { total: bobTotal, count: bobCount },
      rishi: { total: rishiTotal, count: rishiCount },
      raman: { total: ramanTotal, count: ramanCount },
      cash: { total: cashTotal, count: cashCount },
      other: { total: otherTotal, count: otherCount },
      grandTotal,
      totalCount: rows.length,
    };
  }, [rows]);

  const filteredRows = useMemo(() => {
    if (selectedAccountFilter === "all") return rows;
    return rows.filter((r) => {
      const cat = getPaymentAccountCategory({
        method: r.method,
        account_used: r.account_used,
        bank_name: r.bank_name,
        notes: r.notes,
      });
      return cat === selectedAccountFilter;
    });
  }, [rows, selectedAccountFilter]);

  useEffect(() => setPage(1), [dq, selectedAccountFilter]);

  const pageRows = filteredRows.slice((page - 1) * pageSize, page * pageSize);

  return (
    <div>
      {/* Account Inflow Breakdown Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        {/* Card 1: BOB Current Account */}
        <Card
          className={cn(
            "cursor-pointer transition-all duration-200 border-l-4 hover:shadow-md",
            selectedAccountFilter === "bob_current"
              ? "ring-2 ring-primary border-l-emerald-600 bg-emerald-50/50 dark:bg-emerald-950/20"
              : "border-l-emerald-500 hover:border-l-emerald-600",
          )}
          onClick={() =>
            setSelectedAccountFilter((curr) => (curr === "bob_current" ? "all" : "bob_current"))
          }
        >
          <CardHeader className="p-4 pb-1">
            <div className="flex items-center justify-between">
              <CardTitle className="text-xs font-semibold text-muted-foreground flex items-center gap-1.5 uppercase tracking-wider">
                <Landmark className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                {t("payments.accounts.bob", "BOB Current Account")}
              </CardTitle>
              <Badge
                variant="secondary"
                className="text-[10px] bg-emerald-100 text-emerald-800 dark:bg-emerald-900/50 dark:text-emerald-300"
              >
                {t("payments.accounts.bankUpi", "Bank / UPI")}
              </Badge>
            </div>
          </CardHeader>
          <CardContent className="p-4 pt-1">
            <div className="text-2xl font-bold font-mono tracking-tight text-foreground">
              {toIndicDigits(formatInr(accountStats.bob.total), i18n.language)}
            </div>
            <div className="flex items-center justify-between text-xs text-muted-foreground mt-1.5">
              <span>
                {toIndicDigits(accountStats.bob.count, i18n.language)}{" "}
                {t("payments.accounts.paymentsCount", "payments")}
              </span>
              {selectedAccountFilter === "bob_current" && (
                <span className="text-[11px] font-medium text-primary">
                  {t("payments.accounts.activeFilter", "Active filter ✕")}
                </span>
              )}
            </div>
          </CardContent>
        </Card>

        {/* Card 2: UPI Personal - Rishi */}
        <Card
          className={cn(
            "cursor-pointer transition-all duration-200 border-l-4 hover:shadow-md",
            selectedAccountFilter === "upi_rishi"
              ? "ring-2 ring-primary border-l-sky-600 bg-sky-50/50 dark:bg-sky-950/20"
              : "border-l-sky-500 hover:border-l-sky-600",
          )}
          onClick={() =>
            setSelectedAccountFilter((curr) => (curr === "upi_rishi" ? "all" : "upi_rishi"))
          }
        >
          <CardHeader className="p-4 pb-1">
            <div className="flex items-center justify-between">
              <CardTitle className="text-xs font-semibold text-muted-foreground flex items-center gap-1.5 uppercase tracking-wider">
                <Smartphone className="h-3.5 w-3.5 text-sky-600 dark:text-sky-400" />
                {t("payments.accounts.rishi", "UPI Personal – Rishi")}
              </CardTitle>
              <Badge
                variant="secondary"
                className="text-[10px] bg-sky-100 text-sky-800 dark:bg-sky-900/50 dark:text-sky-300"
              >
                {t("payments.accounts.personalUpi", "Personal UPI")}
              </Badge>
            </div>
          </CardHeader>
          <CardContent className="p-4 pt-1">
            <div className="text-2xl font-bold font-mono tracking-tight text-foreground">
              {toIndicDigits(formatInr(accountStats.rishi.total), i18n.language)}
            </div>
            <div className="flex items-center justify-between text-xs text-muted-foreground mt-1.5">
              <span>
                {toIndicDigits(accountStats.rishi.count, i18n.language)}{" "}
                {t("payments.accounts.paymentsCount", "payments")}
              </span>
              {selectedAccountFilter === "upi_rishi" && (
                <span className="text-[11px] font-medium text-primary">
                  {t("payments.accounts.activeFilter", "Active filter ✕")}
                </span>
              )}
            </div>
          </CardContent>
        </Card>

        {/* Card 3: UPI Personal - Raman */}
        <Card
          className={cn(
            "cursor-pointer transition-all duration-200 border-l-4 hover:shadow-md",
            selectedAccountFilter === "upi_raman"
              ? "ring-2 ring-primary border-l-indigo-600 bg-indigo-50/50 dark:bg-indigo-950/20"
              : "border-l-indigo-500 hover:border-l-indigo-600",
          )}
          onClick={() =>
            setSelectedAccountFilter((curr) => (curr === "upi_raman" ? "all" : "upi_raman"))
          }
        >
          <CardHeader className="p-4 pb-1">
            <div className="flex items-center justify-between">
              <CardTitle className="text-xs font-semibold text-muted-foreground flex items-center gap-1.5 uppercase tracking-wider">
                <Smartphone className="h-3.5 w-3.5 text-indigo-600 dark:text-indigo-400" />
                {t("payments.accounts.raman", "UPI Personal – Raman")}
              </CardTitle>
              <Badge
                variant="secondary"
                className="text-[10px] bg-indigo-100 text-indigo-800 dark:bg-indigo-900/50 dark:text-indigo-300"
              >
                {t("payments.accounts.personalUpi", "Personal UPI")}
              </Badge>
            </div>
          </CardHeader>
          <CardContent className="p-4 pt-1">
            <div className="text-2xl font-bold font-mono tracking-tight text-foreground">
              {toIndicDigits(formatInr(accountStats.raman.total), i18n.language)}
            </div>
            <div className="flex items-center justify-between text-xs text-muted-foreground mt-1.5">
              <span>
                {toIndicDigits(accountStats.raman.count, i18n.language)}{" "}
                {t("payments.accounts.paymentsCount", "payments")}
              </span>
              {selectedAccountFilter === "upi_raman" && (
                <span className="text-[11px] font-medium text-primary">
                  {t("payments.accounts.activeFilter", "Active filter ✕")}
                </span>
              )}
            </div>
          </CardContent>
        </Card>

        {/* Card 4: Total Collections */}
        <Card
          className={cn(
            "cursor-pointer transition-all duration-200 border-l-4 hover:shadow-md",
            selectedAccountFilter === "all"
              ? "ring-2 ring-primary border-l-slate-700 bg-slate-50/50 dark:bg-slate-900/20"
              : "border-l-slate-400 hover:border-l-slate-600",
          )}
          onClick={() => setSelectedAccountFilter("all")}
        >
          <CardHeader className="p-4 pb-1">
            <div className="flex items-center justify-between">
              <CardTitle className="text-xs font-semibold text-muted-foreground flex items-center gap-1.5 uppercase tracking-wider">
                <Wallet className="h-3.5 w-3.5 text-slate-700 dark:text-slate-300" />
                {t("payments.accounts.total", "Total Collections")}
              </CardTitle>
              <Badge variant="outline" className="text-[10px]">
                {t("payments.accounts.allAccounts", "All Accounts")}
              </Badge>
            </div>
          </CardHeader>
          <CardContent className="p-4 pt-1">
            <div className="text-2xl font-bold font-mono tracking-tight text-foreground">
              {toIndicDigits(formatInr(accountStats.grandTotal), i18n.language)}
            </div>
            <div className="flex items-center justify-between text-xs text-muted-foreground mt-1.5">
              <span>
                {toIndicDigits(accountStats.totalCount, i18n.language)}{" "}
                {t("payments.accounts.receiptsCount", "receipts")}
              </span>
              {accountStats.cash.count > 0 && (
                <span className="text-[11px] text-muted-foreground">
                  ({toIndicDigits(formatInr(accountStats.cash.total), i18n.language)}{" "}
                  {t("payments.accounts.cash", "cash")})
                </span>
              )}
            </div>
          </CardContent>
        </Card>
      </div>

      {accountStats.other.count > 0 && (
        <div className="mb-4 flex items-center justify-between rounded-lg border border-amber-200 bg-amber-50/80 p-3 text-xs text-amber-900 dark:border-amber-900/50 dark:bg-amber-950/20 dark:text-amber-200">
          <div className="flex items-center gap-2">
            <AlertCircle className="h-4 w-4 text-amber-600 flex-shrink-0" />
            <span>
              <strong>
                {toIndicDigits(accountStats.other.count, i18n.language)}{" "}
                {t("payments.accounts.paymentsCount", "payment(s)")} (
                {toIndicDigits(formatInr(accountStats.other.total), i18n.language)})
              </strong>{" "}
              {t(
                "payments.accounts.unassignedUpiWarning",
                "are recorded in Personal UPI without Rishi or Raman specified.",
              )}
            </span>
          </div>
          <Button
            variant="outline"
            size="sm"
            className="h-7 text-xs border-amber-300 hover:bg-amber-100 dark:border-amber-800 dark:hover:bg-amber-900/40 cursor-pointer"
            onClick={() => setSelectedAccountFilter((curr) => (curr === "other" ? "all" : "other"))}
          >
            {selectedAccountFilter === "other"
              ? t("payments.accounts.showAll", "Show All Payments")
              : t("payments.accounts.filterAndAssign", "Filter & Assign (Rishi / Raman)")}
          </Button>
        </div>
      )}

      <DataToolbar
        count={filteredRows.length}
        search={q}
        onSearchChange={setQ}
        searchPlaceholder={t(
          "payments.customer.searchPlaceholder",
          "Search customer payment or reference…",
        )}
        columns={<ColumnsMenu columns={columnDefs} isHidden={isHidden} onToggle={toggleColumn} />}
        density={<DensityMenu density={prefs.density} onChange={setDensity} />}
        action={
          roles.canWrite ? (
            <Button size="sm" className="h-8" onClick={() => nav({ to: "/receipts/new" })}>
              <Plus className="mr-1.5 h-3.5 w-3.5" />
              {t("payments.recordCustomer", "Record Customer Payment")}
            </Button>
          ) : null
        }
      />

      {query.isLoading ? (
        <SkeletonTable rows={6} columns={6} />
      ) : query.error ? (
        <ErrorBlock message={toUserMessage(query.error)} onRetry={() => query.refetch()} />
      ) : rows.length === 0 ? (
        <EmptyState
          icon={<Wallet className="h-6 w-6" />}
          title={t("payments.customer.emptyTitle", "No customer payments yet")}
          message={t(
            "payments.customer.emptyMessage",
            "Record a payment or advance received from a customer.",
          )}
          action={
            roles.canWrite ? (
              <Button onClick={() => nav({ to: "/receipts/new" })}>
                <Plus className="mr-2 h-4 w-4" />
                {t("payments.recordCustomer", "Record Customer Payment")}
              </Button>
            ) : undefined
          }
        />
      ) : filteredRows.length === 0 ? (
        <EmptyState
          icon={<Wallet className="h-6 w-6" />}
          title="No payments in this account"
          message="No customer payments match the selected account filter."
          action={
            <Button variant="outline" onClick={() => setSelectedAccountFilter("all")}>
              Show All Payments
            </Button>
          }
        />
      ) : (
        <DataTableShell
          density={prefs.density}
          footer={
            <TablePagination
              page={page}
              pageSize={pageSize}
              total={filteredRows.length}
              onPageChange={setPage}
              onPageSizeChange={(s) => {
                setPageSize(s);
                setPage(1);
              }}
            />
          }
        >
          <Table>
            <TableHeader>
              <TableRow>
                {!isHidden("no") && (
                  <TableHead>{t("payments.columns.receiptNo", "Receipt / Customer")}</TableHead>
                )}
                {!isHidden("customer") && <TableHead>{t("common.customer", "Customer")}</TableHead>}
                {!isHidden("invoice") && (
                  <TableHead>{t("payments.columns.invoice", "Invoice")}</TableHead>
                )}
                {!isHidden("method") && (
                  <TableHead>{t("payments.columns.method", "Method")}</TableHead>
                )}
                {!isHidden("reference") && (
                  <TableHead>{t("payments.columns.reference", "Reference")}</TableHead>
                )}
                {!isHidden("date") && <TableHead>{t("payments.columns.date", "Date")}</TableHead>}
                {!isHidden("amount") && (
                  <TableHead className="text-right">
                    {t("payments.columns.amount", "Amount")}
                  </TableHead>
                )}
                <TableHead className="w-12" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {pageRows.map((r) => (
                <TableRow key={r.id}>
                  {!isHidden("no") && (
                    <TableCell className="text-xs">
                      <div className="flex flex-col min-w-0">
                        <span className="font-semibold text-foreground text-xs truncate max-w-[160px] sm:max-w-none">
                          {transliterateName(r.customer_name, i18n.language) || "—"}
                        </span>
                        {r.source === "receipt" ? (
                          <Link
                            to="/receipts/$receiptId"
                            params={{ receiptId: r.id }}
                            className="font-mono text-[11px] text-primary hover:underline truncate"
                          >
                            {toIndicDigits(r.doc_no, i18n.language)}
                          </Link>
                        ) : (
                          <Link
                            to="/payments/$id"
                            params={{ id: r.id }}
                            className="font-mono text-[11px] text-primary hover:underline truncate"
                          >
                            {toIndicDigits(r.doc_no, i18n.language)}
                          </Link>
                        )}
                      </div>
                    </TableCell>
                  )}
                  {!isHidden("customer") && (
                    <TableCell className="text-xs font-medium">
                      {transliterateName(r.customer_name, i18n.language) ?? "—"}
                    </TableCell>
                  )}
                  {!isHidden("invoice") && (
                    <TableCell className="font-mono text-xs">
                      {r.invoice_no ? toIndicDigits(r.invoice_no, i18n.language) : "—"}
                    </TableCell>
                  )}
                  {!isHidden("method") && (
                    <TableCell>
                      {(() => {
                        const cat = getPaymentAccountCategory({
                          method: r.method,
                          account_used: r.account_used,
                          bank_name: r.bank_name,
                          notes: r.notes,
                        });
                        const label = formatPaymentMethodDisplay(
                          {
                            method: r.method,
                            account_used: r.account_used,
                            bank_name: r.bank_name,
                            notes: r.notes,
                          },
                          i18n.language,
                        );
                        return (
                          <Badge
                            variant="outline"
                            className={cn(
                              "text-xs font-medium border whitespace-nowrap",
                              getPaymentMethodBadgeClass(cat),
                            )}
                          >
                            {label}
                          </Badge>
                        );
                      })()}
                    </TableCell>
                  )}
                  {!isHidden("reference") && (
                    <TableCell>
                      {r.reference_no ? toIndicDigits(r.reference_no, i18n.language) : "—"}
                    </TableCell>
                  )}
                  {!isHidden("date") && (
                    <TableCell>
                      {toIndicDigits(new Date(r.paid_at).toLocaleDateString(), i18n.language)}
                    </TableCell>
                  )}
                  {!isHidden("amount") && (
                    <TableCell className="text-right font-mono tabular-nums">
                      {toIndicDigits(formatInr(Number(r.amount)), i18n.language)}
                    </TableCell>
                  )}
                  <TableCell>
                    <RowActions
                      onEdit={
                        r.source === "payment"
                          ? () => nav({ to: "/payments/$id/edit", params: { id: r.id } })
                          : async () => {
                              try {
                                const rcpt = await getReceipt(r.id);
                                if (rcpt) {
                                  setEditingReceipt(rcpt);
                                } else {
                                  nav({ to: "/receipts/$receiptId", params: { receiptId: r.id } });
                                }
                              } catch {
                                nav({ to: "/receipts/$receiptId", params: { receiptId: r.id } });
                              }
                            }
                      }
                      onDelete={() => setToDelete(r)}
                    />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </DataTableShell>
      )}

      {editingReceipt && (
        <EditReceiptDialog
          open={!!editingReceipt}
          onOpenChange={(o) => !o && setEditingReceipt(null)}
          receipt={editingReceipt}
          customerName={editingReceipt.customer?.name}
          onSuccess={() => {
            void query.refetch();
          }}
        />
      )}

      <ConfirmDialog
        open={!!toDelete}
        onOpenChange={(o) => !o && setToDelete(null)}
        title={
          toDelete?.source === "receipt"
            ? `Delete customer receipt ${toDelete.doc_no}?`
            : t("payments.customer.deleteTitle", "Delete payment?")
        }
        description={
          toDelete
            ? `${toDelete.doc_no} will be permanently removed. Any allocated invoices will have their balances recalculated.`
            : ""
        }
        busy={del.isPending}
        tone="danger"
        onConfirm={() => toDelete && del.mutate(toDelete)}
      />
    </div>
  );
}

// ======================================================================
// 2. Vendor Payments Tab
// ======================================================================
function VendorPaymentsTab() {
  const { t, i18n } = useTranslation();
  const nav = useNavigate();
  const qc = useQueryClient();
  const roles = useRoles();
  const [q, setQ] = useState("");
  const dq = useDebouncedValue(q, 250);
  const [toDelete, setToDelete] = useState<VendorPaymentListItem | null>(null);
  const [toEdit, setToEdit] = useState<VendorPaymentListItem | null>(null);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const { prefs, setDensity, toggleColumn, isHidden } = useTablePrefs("vendor-payments");

  const columnDefs: ColumnDef[] = useMemo(
    () => [
      {
        key: "no",
        label: t("payments.vendor.columns.paymentNo", "Payment / Vendor"),
        required: true,
      },
      { key: "vendor", label: t("payments.vendor.columns.vendor", "Vendor") },
      { key: "po", label: t("payments.vendor.columns.po", "PO") },
      { key: "type", label: t("payments.vendor.columns.type", "Type") },
      { key: "amount", label: t("payments.vendor.columns.amount", "Amount") },
      { key: "paid", label: t("payments.vendor.columns.paidOn", "Paid on") },
    ],
    [t],
  );

  const query = useQuery({
    queryKey: qk.vendorPayments.list(dq),
    queryFn: () => listVendorPayments(dq),
    staleTime: 60_000,
    gcTime: 10 * 60_000,
    placeholderData: (previousData) => previousData,
  });
  useEffect(() => setPage(1), [dq]);

  const del = useMutation({
    mutationFn: (id: string) => deleteVendorPayment(id),
    onSuccess: (_void, id) => {
      toast.success(t("payments.vendor.removedToast", "Payment removed"));
      invalidateVendorPayment(qc, toDelete?.vendor_id, id);
      setToDelete(null);
    },
    onError: (e) => toast.error(toUserMessage(e)),
  });

  const rows = query.data ?? [];
  const pageRows = rows.slice((page - 1) * pageSize, page * pageSize);

  return (
    <div>
      <DataToolbar
        count={rows.length}
        search={q}
        onSearchChange={setQ}
        searchPlaceholder={t(
          "payments.vendor.searchPlaceholder",
          "Search payment no or reference…",
        )}
        columns={<ColumnsMenu columns={columnDefs} isHidden={isHidden} onToggle={toggleColumn} />}
        density={<DensityMenu density={prefs.density} onChange={setDensity} />}
        action={
          roles.canWrite ? (
            <Button size="sm" className="h-8" onClick={() => nav({ to: "/vendor-payments/new" })}>
              <Plus className="mr-1.5 h-3.5 w-3.5" />
              {t("payments.vendor.recordPayment", "Record payment")}
            </Button>
          ) : null
        }
      />

      {query.isLoading ? (
        <SkeletonTable rows={6} columns={6} />
      ) : query.error ? (
        <ErrorBlock message={toUserMessage(query.error)} onRetry={() => query.refetch()} />
      ) : rows.length === 0 ? (
        <EmptyState
          icon={<Banknote className="h-6 w-6" />}
          title={t("payments.vendor.emptyTitle", "No vendor payments yet")}
          message={t(
            "payments.vendor.emptyMessage",
            "Record an advance, part or full payment to a vendor.",
          )}
          action={
            roles.canWrite ? (
              <Button onClick={() => nav({ to: "/vendor-payments/new" })}>
                <Plus className="mr-2 h-4 w-4" />
                {t("payments.vendor.recordPayment", "Record payment")}
              </Button>
            ) : undefined
          }
        />
      ) : (
        <DataTableShell
          density={prefs.density}
          footer={
            <TablePagination
              page={page}
              pageSize={pageSize}
              total={rows.length}
              onPageChange={setPage}
              onPageSizeChange={(s) => {
                setPageSize(s);
                setPage(1);
              }}
            />
          }
        >
          <Table>
            <TableHeader>
              <TableRow>
                {!isHidden("no") && (
                  <TableHead>
                    {t("payments.vendor.columns.paymentNo", "Payment / Vendor")}
                  </TableHead>
                )}
                {!isHidden("vendor") && (
                  <TableHead>{t("payments.vendor.columns.vendor", "Vendor")}</TableHead>
                )}
                {!isHidden("po") && <TableHead>{t("payments.vendor.columns.po", "PO")}</TableHead>}
                {!isHidden("type") && (
                  <TableHead>{t("payments.vendor.columns.type", "Type")}</TableHead>
                )}
                {!isHidden("amount") && (
                  <TableHead className="text-right">
                    {t("payments.vendor.columns.amount", "Amount")}
                  </TableHead>
                )}
                {!isHidden("paid") && (
                  <TableHead>{t("payments.vendor.columns.paidOn", "Paid on")}</TableHead>
                )}
                <TableHead className="w-12" />
              </TableRow>
            </TableHeader>
            <TableBody>
              {pageRows.map((r) => (
                <TableRow key={r.id}>
                  {!isHidden("no") && (
                    <TableCell className="text-xs">
                      <div className="flex flex-col min-w-0">
                        <span className="font-semibold text-foreground text-xs truncate max-w-[160px] sm:max-w-none">
                          {transliterateName(r.vendor?.company_name, i18n.language) || "—"}
                        </span>
                        <Link
                          to="/vendor-payments/$id"
                          params={{ id: r.id }}
                          className="font-mono text-[11px] text-primary hover:underline truncate"
                        >
                          {toIndicDigits(r.payment_no, i18n.language)}
                        </Link>
                      </div>
                    </TableCell>
                  )}
                  {!isHidden("vendor") && (
                    <TableCell>
                      {r.vendor ? (
                        <Link
                          to="/vendors/$vendorId"
                          params={{ vendorId: r.vendor.id }}
                          className="text-primary hover:underline"
                        >
                          {transliterateName(r.vendor.company_name, i18n.language)}
                        </Link>
                      ) : (
                        "—"
                      )}
                    </TableCell>
                  )}
                  {!isHidden("po") && (
                    <TableCell>
                      {r.purchase_order ? (
                        <Link
                          to="/purchase-orders/$id"
                          params={{ id: r.purchase_order.id }}
                          className="text-primary hover:underline"
                        >
                          {toIndicDigits(r.purchase_order.po_no, i18n.language)}
                        </Link>
                      ) : (
                        "—"
                      )}
                    </TableCell>
                  )}
                  {!isHidden("type") && (
                    <TableCell>
                      <Badge variant="outline" className="capitalize">
                        {t(
                          `vendorPayments.types.${r.payment_type}`,
                          r.payment_type.replace(/_/g, " "),
                        )}
                      </Badge>
                    </TableCell>
                  )}
                  {!isHidden("amount") && (
                    <TableCell className="text-right font-mono tabular-nums">
                      {toIndicDigits(formatInr(Number(r.amount)), i18n.language)}
                    </TableCell>
                  )}
                  {!isHidden("paid") && (
                    <TableCell className="text-muted-foreground">
                      {r.paid_at ? toIndicDigits(formatDate(r.paid_at), i18n.language) : "—"}
                    </TableCell>
                  )}
                  <TableCell>
                    {roles.canWrite && (
                      <RowActions onEdit={() => setToEdit(r)} onDelete={() => setToDelete(r)} />
                    )}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </DataTableShell>
      )}

      <EditVendorPaymentDialog
        open={!!toEdit}
        onOpenChange={(o) => !o && setToEdit(null)}
        payment={toEdit}
        onSuccess={() => void query.refetch()}
      />

      <ConfirmDialog
        open={!!toDelete}
        onOpenChange={(o) => !o && setToDelete(null)}
        title={t("payments.vendor.deleteTitle", "Delete vendor payment?")}
        description={
          toDelete
            ? `Payment ${toDelete.payment_no} (${formatInr(toDelete.amount)}) will be removed.`
            : ""
        }
        busy={del.isPending}
        tone="danger"
        onConfirm={() => toDelete && del.mutate(toDelete.id)}
      />
    </div>
  );
}

// ======================================================================
// 3. Agency Payments Tab
// ======================================================================
function AgencyPaymentsTab() {
  const { t, i18n } = useTranslation();
  const qc = useQueryClient();
  const [q, setQ] = useState("");
  const dq = useDebouncedValue(q, 250);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const [openCreate, setOpenCreate] = useState(false);

  const [form, setForm] = useState({
    installation_agency_id: "",
    entry_date: new Date().toISOString().slice(0, 10),
    description: "Payment to agency",
    ref_no: "",
    amount: 0,
    notes: "",
  });

  const agenciesQuery = useQuery<InstallationAgencyRow[]>({
    queryKey: qk.installationAgencies.list(),
    queryFn: () => listInstallationAgencies(false),
    staleTime: 60_000,
    gcTime: 10 * 60_000,
  });

  const ledgerQuery = useQuery({
    queryKey: qk.installationLedger.all(),
    queryFn: () => listInstallationLedger(),
    staleTime: 60_000,
    gcTime: 10 * 60_000,
  });

  const agencies = agenciesQuery.data ?? [];
  const agencyMap = useMemo(
    () => new Map((agenciesQuery.data ?? []).map((a: InstallationAgencyRow) => [a.id, a])),
    [agenciesQuery.data],
  );

  const paymentRows = useMemo(() => {
    const all = ledgerQuery.data ?? [];
    const payments = all.filter((r) => Number(r.credit ?? 0) > 0);
    payments.sort((a, b) => (b.entry_date > a.entry_date ? 1 : -1));

    if (!dq) return payments;
    const term = dq.toLowerCase();
    return payments.filter((p) => {
      const agency = agencyMap.get(p.installation_agency_id);
      return (
        agency?.name.toLowerCase().includes(term) ||
        agency?.code.toLowerCase().includes(term) ||
        p.description.toLowerCase().includes(term) ||
        (p.ref_no && p.ref_no.toLowerCase().includes(term))
      );
    });
  }, [ledgerQuery.data, dq, agencyMap]);

  const pageRows = paymentRows.slice((page - 1) * pageSize, page * pageSize);

  const recordMut = useMutation({
    mutationFn: () =>
      createInstallationLedgerEntry({
        installation_agency_id: form.installation_agency_id,
        entry_date: form.entry_date,
        entry_type: "payment",
        amount: form.amount,
        description: form.description,
        ref_no: form.ref_no || null,
        notes: form.notes || null,
      }),
    onSuccess: () => {
      toast.success(t("payments.agency.recordedToast", "Agency payment recorded"));
      qc.invalidateQueries({ queryKey: qk.installationLedger.all() });
      qc.invalidateQueries({ queryKey: qk.installationLedger.summaries() });
      setOpenCreate(false);
      setForm({
        installation_agency_id: "",
        entry_date: new Date().toISOString().slice(0, 10),
        description: "Payment to agency",
        ref_no: "",
        amount: 0,
        notes: "",
      });
    },
    onError: (e) => toast.error(toUserMessage(e)),
  });

  return (
    <div>
      <DataToolbar
        count={paymentRows.length}
        search={q}
        onSearchChange={(v) => {
          setQ(v);
          setPage(1);
        }}
        searchPlaceholder={t(
          "payments.agency.searchPlaceholder",
          "Search agency, ref no, description…",
        )}
        action={
          <Button size="sm" className="h-8" onClick={() => setOpenCreate(true)}>
            <Plus className="mr-1.5 h-3.5 w-3.5" />
            {t("payments.agency.recordPayment", "Record payment")}
          </Button>
        }
      />

      {ledgerQuery.isLoading ? (
        <SkeletonTable rows={6} columns={6} />
      ) : ledgerQuery.error ? (
        <ErrorBlock
          message={toUserMessage(ledgerQuery.error)}
          onRetry={() => ledgerQuery.refetch()}
        />
      ) : paymentRows.length === 0 ? (
        <EmptyState
          icon={<HandCoins className="h-6 w-6" />}
          title={t("payments.agency.emptyTitle", "No agency payments recorded")}
          message={t(
            "payments.agency.emptyMessage",
            "Record payments made to installation and carting agencies.",
          )}
          action={
            <Button onClick={() => setOpenCreate(true)}>
              <Plus className="mr-2 h-4 w-4" />
              {t("payments.agency.recordPayment", "Record payment")}
            </Button>
          }
        />
      ) : (
        <DataTableShell>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t("payments.agency.columns.agency", "Agency / Date")}</TableHead>
                <TableHead>{t("payments.agency.columns.description", "Description")}</TableHead>
                <TableHead>{t("payments.agency.columns.refNo", "Ref / UTR")}</TableHead>
                <TableHead className="text-right">
                  {t("payments.agency.columns.amountPaid", "Amount Paid")}
                </TableHead>
                <TableHead className="w-20 text-right">
                  {t("payments.agency.columns.statement", "Statement")}
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {pageRows.map((p) => {
                const agency = agencyMap.get(p.installation_agency_id);
                return (
                  <TableRow key={p.id}>
                    <TableCell className="text-xs">
                      <div className="flex flex-col min-w-0">
                        <span className="font-semibold text-foreground text-xs truncate max-w-[160px] sm:max-w-none">
                          {transliterateName(agency?.name, i18n.language) ?? "Agency"}
                        </span>
                        <span className="font-mono text-[11px] text-muted-foreground whitespace-nowrap">
                          {toIndicDigits(formatDate(p.entry_date), i18n.language)}
                        </span>
                      </div>
                    </TableCell>
                    <TableCell className="text-sm">{p.description}</TableCell>
                    <TableCell className="font-mono text-xs text-muted-foreground">
                      {p.ref_no ? toIndicDigits(p.ref_no, i18n.language) : "—"}
                    </TableCell>
                    <TableCell className="text-right font-mono font-semibold text-emerald-600">
                      {toIndicDigits(formatInr(Number(p.credit)), i18n.language)}
                    </TableCell>
                    <TableCell className="text-right">
                      <Button size="sm" variant="ghost" className="h-7 text-xs" asChild>
                        <Link
                          to="/installation-ledger/$agencyId"
                          params={{ agencyId: p.installation_agency_id }}
                        >
                          {t("common.view", "View")}
                        </Link>
                      </Button>
                    </TableCell>
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
          <TablePagination
            page={page}
            pageSize={pageSize}
            total={paymentRows.length}
            onPageChange={setPage}
            onPageSizeChange={setPageSize}
          />
        </DataTableShell>
      )}

      <Dialog open={openCreate} onOpenChange={setOpenCreate}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{t("payments.agency.dialogTitle", "Record agency payment")}</DialogTitle>
          </DialogHeader>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!form.installation_agency_id) {
                toast.error("Please select an installation agency");
                return;
              }
              if (form.amount <= 0) {
                toast.error("Please enter a valid amount");
                return;
              }
              recordMut.mutate();
            }}
          >
            <DialogBody className="space-y-4">
              <Field label={t("payments.agency.fieldAgency", "Installation agency")} required>
                <Select
                  value={form.installation_agency_id}
                  onValueChange={(v) => setForm({ ...form, installation_agency_id: v })}
                >
                  <SelectTrigger>
                    <SelectValue
                      placeholder={t("payments.agency.selectAgency", "Select agency…")}
                    />
                  </SelectTrigger>
                  <SelectContent>
                    {agencies.map((a: InstallationAgencyRow) => (
                      <SelectItem key={a.id} value={a.id}>
                        {a.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>

              <div className="grid grid-cols-2 gap-3">
                <Field label={t("payments.agency.fieldPaymentDate", "Payment date")} required>
                  <Input
                    type="date"
                    value={form.entry_date}
                    onChange={(e) => setForm({ ...form, entry_date: e.target.value })}
                    required
                  />
                </Field>
                <Field label={t("payments.agency.fieldAmount", "Amount (₹)")} required>
                  <Input
                    type="number"
                    min="0.01"
                    step="0.01"
                    placeholder="0.00"
                    value={form.amount || ""}
                    onChange={(e) => setForm({ ...form, amount: parseFloat(e.target.value) || 0 })}
                    required
                  />
                </Field>
              </div>

              <Field label={t("payments.agency.fieldDescription", "Description")} required>
                <Input
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                  placeholder="e.g. Site installation advance"
                  required
                />
              </Field>

              <Field label={t("payments.agency.fieldRefNo", "Payment reference (UTR / Cheque)")}>
                <Input
                  value={form.ref_no}
                  onChange={(e) => setForm({ ...form, ref_no: e.target.value })}
                  placeholder="e.g. UTR8912384"
                />
              </Field>

              <Field label={t("payments.agency.fieldNotes", "Internal notes")}>
                <Textarea
                  value={form.notes}
                  onChange={(e) => setForm({ ...form, notes: e.target.value })}
                  rows={2}
                  placeholder={t("common.optionalRemarks", "Optional remarks…")}
                />
              </Field>
            </DialogBody>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setOpenCreate(false)}>
                {t("common.cancel", "Cancel")}
              </Button>
              <Button type="submit" disabled={recordMut.isPending}>
                {recordMut.isPending
                  ? t("payments.agency.recording", "Recording…")
                  : t("payments.agency.savePayment", "Save payment")}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
