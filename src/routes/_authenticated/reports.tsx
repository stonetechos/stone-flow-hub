import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { toast } from "sonner";
import {
  BarChart3,
  TrendingUp,
  Users,
  Package,
  FileText,
  Wallet,
  Truck,
  Factory,
  ShieldCheck,
  CalendarClock,
  Download,
  Loader2,
  Search,
} from "lucide-react";
import { PageHeader } from "@/components/layout/PageHeader";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { downloadReport, type ReportKey } from "@/lib/reports/api";
import { toUserMessage } from "@/lib/errors";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/_authenticated/reports")({
  ssr: false,
  component: ReportsPage,
});

type ReportCard = {
  key: ReportKey;
  title: string;
  description: string;
  icon: React.ComponentType<{ className?: string }>;
};

const REPORTS: ReportCard[] = [
  {
    key: "sales",
    title: "Sales",
    description: "Invoices with customer, totals, balance.",
    icon: TrendingUp,
  },
  {
    key: "purchases",
    title: "Purchases",
    description: "Purchase orders with vendor & status.",
    icon: Package,
  },
  {
    key: "vendorPerformance",
    title: "Vendor Performance",
    description: "Score, approval, response, orders.",
    icon: Users,
  },
  {
    key: "production",
    title: "Production Status",
    description: "Every production order with product & project.",
    icon: Factory,
  },
  {
    key: "inventory",
    title: "Inventory",
    description: "Snapshot of stock on hand.",
    icon: Package,
  },
  {
    key: "followups",
    title: "Pending Follow-ups",
    description: "All open follow-ups by date.",
    icon: CalendarClock,
  },
  {
    key: "outstanding",
    title: "Outstanding Payments",
    description: "Unpaid invoices with balance.",
    icon: Wallet,
  },
  {
    key: "projectProfitability",
    title: "Project Profitability",
    description: "Projects with pipeline value.",
    icon: BarChart3,
  },
];

type ProductSaleRow = {
  id: string;
  source: "Invoice" | "Dispatch";
  docNumber: string;
  date: string;
  customerName: string;
  description: string;
  quantity: number;
  unit: string;
  amount: number;
};

function levenshtein(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  if (m === 0) return n;
  if (n === 0) return m;
  const dp = Array.from({ length: m + 1 }, () => new Array<number>(n + 1).fill(0));
  for (let i = 0; i <= m; i++) dp[i][0] = i;
  for (let j = 0; j <= n; j++) dp[0][j] = j;
  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + cost);
    }
  }
  return dp[m][n];
}

function fuzzyMatchScore(query: string, target: string): number {
  const q = query.toLowerCase().trim();
  const t = target.toLowerCase();
  if (!q) return 0;
  if (t.includes(q)) return 1;
  const qTokens = q.split(/\s+/).filter((w) => w.length >= 2);
  const tWords = t.split(/[\s\-_/.,;:()]+/).filter((w) => w.length >= 2);
  if (qTokens.length === 0 || tWords.length === 0) return 0;
  let matched = 0;
  for (const qt of qTokens) {
    let best = 0;
    for (const tw of tWords) {
      if (tw.includes(qt) || qt.includes(tw)) {
        best = 1;
        break;
      }
      const maxLen = Math.max(qt.length, tw.length);
      const dist = levenshtein(qt, tw);
      const sim = 1 - dist / maxLen;
      if (sim > best) best = sim;
    }
    if (best >= 0.62) matched += best;
  }
  return matched / qTokens.length;
}

function ReportsPage() {
  const { t } = useTranslation();
  const [busy, setBusy] = useState<ReportKey | null>(null);
  const [productQuery, setProductQuery] = useState("");
  const [searching, setSearching] = useState(false);
  const [salesRows, setSalesRows] = useState<ProductSaleRow[] | null>(null);

  async function loadSalesData() {
    if (salesRows !== null || searching) return;
    setSearching(true);
    try {
      const [invRes, dispRes] = await Promise.all([
        supabase.from("invoices").select("*, customers(name), invoice_items(*)").limit(500),
        supabase.from("dispatches").select("*, customers(name), dispatch_items(*)").limit(500),
      ]);

      const rows: ProductSaleRow[] = [];
      for (const inv of (invRes.data ?? []) as unknown as Array<Record<string, unknown>>) {
        if (inv.status === "cancelled") continue;
        const cust = inv.customers as Record<string, unknown> | null;
        const items = (inv.invoice_items ?? []) as Array<Record<string, unknown>>;
        for (const r of items) {
          rows.push({
            id: `inv-${String(r.id)}`,
            source: "Invoice",
            docNumber: String(inv.invoice_number || inv.number || inv.code || "—"),
            date: String(inv.issue_date || inv.created_at || "").slice(0, 10),
            customerName: String(cust?.name || "—"),
            description: String(r.description || ""),
            quantity: Number(r.quantity || 0),
            unit: String(r.unit || "pcs"),
            amount: Number(r.line_total || 0),
          });
        }
      }
      for (const disp of (dispRes.data ?? []) as unknown as Array<Record<string, unknown>>) {
        if (disp.status === "cancelled") continue;
        const cust = disp.customers as Record<string, unknown> | null;
        const items = (disp.dispatch_items ?? []) as Array<Record<string, unknown>>;
        for (const r of items) {
          rows.push({
            id: `disp-${String(r.id)}`,
            source: "Dispatch",
            docNumber: String(disp.dispatch_number || disp.number || disp.code || "—"),
            date: String(disp.dispatched_at || disp.created_at || "").slice(0, 10),
            customerName: String(cust?.name || "—"),
            description: String(r.description || ""),
            quantity: Number(r.quantity || 0),
            unit: String(r.unit || "pcs"),
            amount: Number(r.line_total || 0),
          });
        }
      }
      rows.sort((a, b) => b.date.localeCompare(a.date));
      setSalesRows(rows);
    } catch (e) {
      toast.error(toUserMessage(e));
    } finally {
      setSearching(false);
    }
  }

  const matchedSales =
    productQuery.trim().length >= 2 && salesRows
      ? salesRows
          .map((row) => ({ row, score: fuzzyMatchScore(productQuery, row.description) }))
          .filter((x) => x.score >= 0.62)
          .sort((a, b) => b.score - a.score)
          .map((x) => x.row)
      : [];

  const totalInvoicedQty = matchedSales
    .filter((r) => r.source === "Invoice")
    .reduce((s, r) => s + r.quantity, 0);
  const totalDispatchedQty = matchedSales
    .filter((r) => r.source === "Dispatch")
    .reduce((s, r) => s + r.quantity, 0);
  const totalMatchedAmt = matchedSales.reduce((s, r) => s + r.amount, 0);

  async function run(key: ReportKey) {
    setBusy(key);
    try {
      await downloadReport(key);
      toast.success(t("reports.downloaded", "Downloaded"));
    } catch (e) {
      toast.error(toUserMessage(e));
    } finally {
      setBusy(null);
    }
  }

  return (
    <div>
      <PageHeader title="Reports" subtitle="Downloadable CSV reports across every module." />

      <Card className="mb-6 shadow-1">
        <CardHeader className="pb-3">
          <CardTitle className="flex items-center gap-2 text-sm font-semibold">
            <Search className="h-4 w-4 text-primary" />
            Product Sales &amp; Dispatch Search (Fuzzy Match)
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-col sm:flex-row gap-2">
            <Input
              placeholder="Search invoiced or dispatched product (e.g. traventin, sandstone, mural, veneer)..."
              value={productQuery}
              onFocus={() => void loadSalesData()}
              onChange={(e) => {
                setProductQuery(e.target.value);
                if (salesRows === null) void loadSalesData();
              }}
              className="flex-1"
            />
            {searching && (
              <div className="flex items-center gap-1.5 text-xs text-muted-foreground px-2">
                <Loader2 className="h-3.5 w-3.5 animate-spin" /> Loading...
              </div>
            )}
          </div>

          {productQuery.trim().length >= 2 && salesRows !== null && (
            <div className="space-y-3">
              <div className="flex flex-wrap gap-2 text-xs">
                <Badge variant="secondary">Matches: {matchedSales.length}</Badge>
                <Badge variant="outline">
                  Invoiced Qty: {totalInvoicedQty.toLocaleString("en-IN")}
                </Badge>
                <Badge variant="outline">
                  Dispatched Qty: {totalDispatchedQty.toLocaleString("en-IN")}
                </Badge>
                <Badge variant="outline">
                  Total Value: ₹{Math.round(totalMatchedAmt).toLocaleString("en-IN")}
                </Badge>
              </div>

              {matchedSales.length === 0 ? (
                <p className="text-xs text-muted-foreground">
                  No invoiced or dispatched items matched &ldquo;{productQuery}&rdquo;.
                </p>
              ) : (
                <div className="max-h-72 overflow-auto rounded-md border">
                  <table className="w-full text-xs">
                    <thead className="bg-muted/50 sticky top-0">
                      <tr className="text-left">
                        <th className="p-2 font-semibold">Type</th>
                        <th className="p-2 font-semibold">Doc #</th>
                        <th className="p-2 font-semibold">Date</th>
                        <th className="p-2 font-semibold">Customer</th>
                        <th className="p-2 font-semibold">Product / Description</th>
                        <th className="p-2 font-semibold text-right">Qty</th>
                        <th className="p-2 font-semibold text-right">Amount</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y">
                      {matchedSales.slice(0, 100).map((r) => (
                        <tr key={r.id} className="hover:bg-muted/30">
                          <td className="p-2">
                            <Badge variant={r.source === "Invoice" ? "default" : "secondary"}>
                              {r.source}
                            </Badge>
                          </td>
                          <td className="p-2 font-mono">{r.docNumber}</td>
                          <td className="p-2 whitespace-nowrap">{r.date || "—"}</td>
                          <td className="p-2">{r.customerName}</td>
                          <td className="p-2">{r.description}</td>
                          <td className="p-2 text-right whitespace-nowrap">
                            {r.quantity} {r.unit}
                          </td>
                          <td className="p-2 text-right whitespace-nowrap">
                            ₹{Math.round(r.amount).toLocaleString("en-IN")}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
        </CardContent>
      </Card>
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        {REPORTS.map((r) => (
          <Card key={r.key} className="h-full shadow-1">
            <CardHeader className="pb-2">
              <CardTitle className="flex items-center gap-2 text-sm font-semibold">
                <r.icon className="h-4 w-4 text-primary" /> {t(`reports.${r.key}`, r.title)}
              </CardTitle>
            </CardHeader>
            <CardContent className="flex items-center justify-between gap-3">
              <p className="text-sm text-muted-foreground">
                {t(`reports.${r.key}Desc`, r.description)}
              </p>
              <Button
                size="sm"
                variant="outline"
                disabled={busy === r.key}
                onClick={() => run(r.key)}
                aria-label={t(`reports.${r.key}`, r.title)}
              >
                {busy === r.key ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Download className="h-4 w-4" />
                )}
              </Button>
            </CardContent>
          </Card>
        ))}
      </div>
      <Card className="mt-6 shadow-1">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-sm">
            <ShieldCheck className="h-4 w-4 text-primary" />{" "}
            {t("reports.alsoAvailable", "Also available")}
          </CardTitle>
        </CardHeader>
        <CardContent className="text-sm text-muted-foreground">
          {t(
            "reports.alsoAvailableDesc",
            'Every entity page has "Export CSV" and a print-to-PDF option for its detail view. Vendor scorecard, QC results, and installation status are available inline on the relevant record.',
          )}
        </CardContent>
      </Card>
    </div>
  );
}
