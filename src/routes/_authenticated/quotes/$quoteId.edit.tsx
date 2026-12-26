import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useMemo, useState, useRef } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft,
  ArrowDown,
  ArrowUp,
  Loader2,
  Plus,
  Trash2,
  UserCheck,
  ImagePlus,
  Image as ImageIcon,
  X as XIcon,
  Truck,
  Layers,
  Package,
  ShieldCheck,
  ChevronDown,
  Tag,
  AlertTriangle,
  Hammer,
  Check,
} from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu";
import { ReassignCustomerDialog } from "@/components/quotes/ReassignCustomerDialog";
import { QuoteTermsManager } from "@/components/quotes/QuoteTermsManager";
import { QuoteWallDetailsEditor } from "@/components/quotes/QuoteWallDetailsEditor";
import {
  categorizeQuoteItem,
  sortQuoteItemsCategorically,
  QUOTE_ITEM_CATEGORY_LABELS,
  QUOTE_ITEM_CATEGORY_BADGE_CLASSES,
} from "@/lib/quotes/quoteCategories";
import {
  DEFAULT_INSTALLATION_LABOUR_RATE_PER_SQFT,
  MIN_WALL_CLADDING_INSTALLATION_LABOUR_SQFT,
  MIN_WALL_CLADDING_INSTALLATION_LABOUR_LUMPSUM,
} from "@/lib/quotes/estimateCatalog";
import {
  type DealScope,
  detectClientProvidedSlabFromItems,
  hasClientBreakageDisclaimer,
  hasEarlyPaymentDiscountDisclaimer,
  ensureTermsHaveCashDealGstClause,
  stripCashDealGstClause,
} from "@/lib/quotes/terms";
import { getQuoteDiscount } from "@/lib/quotes/discount";
import { useRoles } from "@/hooks/use-roles";
import { toast } from "sonner";
import { PageHeader } from "@/components/layout/PageHeader";
import { EmptyState, ErrorBlock, LoadingBlock } from "@/components/layout/States";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NumericInput, PercentInput } from "@/components/forms/inputs/SmartInputs";
import { UnitPicker } from "@/components/forms/UnitPicker";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { QuickForm } from "@/components/forms/QuickForm";
import { Field } from "@/components/forms/Field";
import { Badge } from "@/components/ui/badge";

import { qk } from "@/lib/query-keys";
import { toUserMessage } from "@/lib/errors";
import { compressImageToDataUrl } from "@/lib/images/compress";
import { supabase } from "@/integrations/supabase/client";
import { FILES_BUCKET } from "@/lib/constants";
import {
  addQuoteItem,
  deleteQuoteItem,
  getQuote,
  getQuoteItems,
  reorderQuoteItems,
  updateQuote,
  updateQuoteItem,
  updateQuoteItemImage,
  type QuoteItemRow,
} from "@/lib/quotes/api";
import {
  resolveAllQuoteImages,
  getLineItemImage,
  getLineItemImages,
} from "@/lib/quotes/quote-images";
import {
  QUOTE_CATEGORIES,
  QUOTE_CATEGORY_LABELS,
  type QuoteCategory,
  type QuoteUpdateInput,
} from "@/lib/quotes/schema";
import { invalidateQuote } from "@/lib/query-invalidation";
import { formatInr } from "@/lib/format";
import { cn } from "@/lib/utils";
import { CatalogProductSelect } from "@/components/quotes/CatalogProductSelect";
import {
  getQuoteSaleMode,
  getQuoteHybridSplit,
  SALE_MODE_CONFIG,
  type SaleMode,
} from "@/lib/quotes/sale-mode";

export const Route = createFileRoute("/_authenticated/quotes/$quoteId/edit")({
  ssr: false,
  component: EditQuotePage,
});

function EditQuotePage() {
  const { quoteId } = Route.useParams();
  const nav = useNavigate();
  const qc = useQueryClient();
  const query = useQuery({ queryKey: qk.quotes.byId(quoteId), queryFn: () => getQuote(quoteId) });
  const itemsQuery = useQuery({
    queryKey: qk.quotes.items(quoteId),
    queryFn: () => getQuoteItems(quoteId),
  });
  const roles = useRoles();
  const canReassign = roles.isAdmin || roles.isSalesManager;
  const [reassignOpen, setReassignOpen] = useState(false);
  const [saleMode, setSaleMode] = useState<SaleMode>("invoiced");
  const [form, setForm] = useState<QuoteUpdateInput>({
    category: null,
    valid_until: null,
    notes: null,
    terms: null,
    sale_mode: "invoiced",
    hybrid_cash_amount: null,
    hybrid_invoiced_amount: null,
    discount_amount: null,
  });

  useEffect(() => {
    if (query.data) {
      const raw = (query.data as { category?: string | null }).category ?? null;
      const cat = (QUOTE_CATEGORIES as readonly string[]).includes(raw ?? "")
        ? (raw as QuoteCategory)
        : null;
      const mode = getQuoteSaleMode(query.data);
      const split = getQuoteHybridSplit(query.data);
      const disc = getQuoteDiscount(query.data);
      setSaleMode(mode);
      const wf = (query.data.workflow_state as Record<string, unknown> | null) ?? {};
      const offerActive =
        wf.include_prepayment_offer !== undefined
          ? Boolean(wf.include_prepayment_offer)
          : query.data.terms
            ? hasEarlyPaymentDiscountDisclaimer(query.data.terms)
            : true;

      setForm({
        category: cat,
        valid_until: query.data.valid_until ?? null,
        notes: query.data.notes ?? null,
        terms: query.data.terms ?? null,
        sale_mode: mode,
        hybrid_cash_amount: split.cashAmount,
        hybrid_invoiced_amount: split.invoicedAmount,
        discount_amount: disc > 0 ? disc : null,
        include_prepayment_offer: offerActive,
        client_provided_slab:
          Boolean(wf.client_provided_slab) ||
          detectClientProvidedSlabFromItems(undefined, query.data.wall_estimate, query.data.terms),
      });
    }
  }, [query.data]);

  const set = <K extends keyof QuoteUpdateInput>(k: K, v: QuoteUpdateInput[K]) =>
    setForm((f) => ({ ...f, [k]: v }));

  const mut = useMutation({
    mutationFn: () => {
      const payload: QuoteUpdateInput = {
        ...form,
        terms:
          saleMode === "cash" && form.terms
            ? ensureTermsHaveCashDealGstClause(form.terms)
            : form.terms,
      };
      return updateQuote(quoteId, payload);
    },
    onSuccess: () => {
      toast.success("Quote updated");
      invalidateQuote(qc, quoteId);
      nav({ to: "/quotes/$quoteId", params: { quoteId } });
    },
    onError: (e) => toast.error(toUserMessage(e)),
  });

  if (query.isLoading) return <LoadingBlock />;
  if (query.error)
    return <ErrorBlock message={toUserMessage(query.error)} onRetry={() => query.refetch()} />;
  if (!query.data) return <ErrorBlock message="Quote not found." />;

  const status = query.data.status;
  const isDraft = status === "draft";

  return (
    <div>
      <PageHeader
        title={`Edit ${query.data.quote_no}`}
        subtitle={
          <div className="flex items-center gap-2">
            <span>
              {isDraft
                ? "Draft quote — full editing enabled."
                : `Active quote — updating line items and commercials.`}
            </span>
            <Badge variant="outline" className="capitalize text-xs font-semibold">
              {status}
            </Badge>
          </div>
        }
        actions={
          <div className="flex items-center gap-2">
            {canReassign && (
              <Button variant="outline" size="sm" onClick={() => setReassignOpen(true)}>
                <UserCheck className="mr-2 h-4 w-4" /> Change customer
              </Button>
            )}
            <Button
              variant="ghost"
              onClick={() => nav({ to: "/quotes/$quoteId", params: { quoteId } })}
            >
              <ArrowLeft className="mr-2 h-4 w-4" /> Back
            </Button>
          </div>
        }
      />

      {/* Top Deal Configuration Card */}
      <Card className="mb-4 shadow-1 border-border/80">
        <CardContent className="p-4 space-y-3.5">
          {/* Top Row: Deal Scope (Category) */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="text-xs font-semibold text-foreground flex items-center gap-1.5">
                <span>Deal Scope (Work Flow)</span>
                <span className="text-[11px] font-normal text-muted-foreground">
                  — sets scope for all line items below
                </span>
              </label>
              {form.category && (
                <Badge variant="secondary" className="text-[11px] font-medium">
                  Active Scope: {QUOTE_CATEGORY_LABELS[form.category]}
                </Badge>
              )}
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {QUOTE_CATEGORIES.map((c) => {
                const isSelected = form.category === c;
                return (
                  <button
                    key={c}
                    type="button"
                    onClick={() => {
                      set("category", c);
                      updateQuote(quoteId, { ...form, category: c })
                        .then(() => {
                          toast.success(`Quote scope updated to ${QUOTE_CATEGORY_LABELS[c]}`);
                          invalidateQuote(qc, quoteId);
                        })
                        .catch((err) => toast.error(toUserMessage(err)));
                    }}
                    className={cn(
                      "flex items-center justify-center gap-1.5 py-2 px-3 rounded-md text-xs font-semibold border transition-all cursor-pointer text-center",
                      isSelected
                        ? "bg-primary text-primary-foreground border-primary shadow-xs"
                        : "bg-background text-foreground border-border hover:bg-muted/50",
                    )}
                  >
                    <span>{QUOTE_CATEGORY_LABELS[c]}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Second Row: Billing Deal Type, Discount & Validity */}
          <div className="grid grid-cols-1 md:grid-cols-12 gap-3 pt-2 border-t border-border/60">
            <div className="md:col-span-6">
              <label className="text-xs font-semibold text-foreground block mb-1.5">
                Deal Type (Billing)
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setSaleMode("invoiced");
                    set("sale_mode", "invoiced");
                    const newTerms = form.terms ? stripCashDealGstClause(form.terms) : form.terms;
                    if (form.terms) {
                      set("terms", newTerms);
                    }
                    updateQuote(quoteId, { ...form, sale_mode: "invoiced", terms: newTerms })
                      .then(() => {
                        toast.success("Billing mode updated to GST Deal (Tax Bill)");
                        invalidateQuote(qc, quoteId);
                      })
                      .catch((err) => toast.error(toUserMessage(err)));
                  }}
                  className={cn(
                    "flex items-center justify-center gap-1.5 py-1.5 px-3 rounded-md text-xs font-semibold border transition-all cursor-pointer",
                    saleMode === "invoiced"
                      ? "bg-[#006788] text-white border-[#006788] shadow-2xs"
                      : "bg-white text-slate-700 border-slate-200 hover:bg-slate-50",
                  )}
                >
                  <span>GST Deal (Tax Bill)</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSaleMode("cash");
                    set("sale_mode", "cash");
                    const newTerms = form.terms
                      ? ensureTermsHaveCashDealGstClause(form.terms)
                      : form.terms;
                    if (form.terms) {
                      set("terms", newTerms);
                    }
                    updateQuote(quoteId, { ...form, sale_mode: "cash", terms: newTerms })
                      .then(() => {
                        toast.success("Billing mode updated to Cash Deal (Challan Only)");
                        invalidateQuote(qc, quoteId);
                      })
                      .catch((err) => toast.error(toUserMessage(err)));
                  }}
                  className={cn(
                    "flex items-center justify-center gap-1.5 py-1.5 px-3 rounded-md text-xs font-semibold border transition-all cursor-pointer",
                    saleMode === "cash"
                      ? "bg-[#006788] text-white border-[#006788] shadow-2xs"
                      : "bg-white text-slate-700 border-slate-200 hover:bg-slate-50",
                  )}
                >
                  <span>Cash Deal (Challan Only)</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSaleMode("hybrid");
                    set("sale_mode", "hybrid");
                    updateQuote(quoteId, { ...form, sale_mode: "hybrid" })
                      .then(() => {
                        toast.success("Billing mode updated to Hybrid Deal (GST + Cash)");
                        invalidateQuote(qc, quoteId);
                      })
                      .catch((err) => toast.error(toUserMessage(err)));
                  }}
                  className={cn(
                    "flex items-center justify-center gap-1.5 py-1.5 px-3 rounded-md text-xs font-semibold border transition-all cursor-pointer",
                    saleMode === "hybrid"
                      ? "bg-[#006788] text-white border-[#006788] shadow-2xs"
                      : "bg-white text-slate-700 border-slate-200 hover:bg-slate-50",
                  )}
                >
                  <span>Hybrid Deal (GST + Cash)</span>
                </button>
              </div>
              {saleMode === "cash" && (
                <p className="text-[11px] text-[#015474] font-medium mt-1.5">
                  GST percentage is removed (0%). Amounts are added as-is without tax. Only Delivery
                  Challans will be issued.
                </p>
              )}
              {saleMode === "hybrid" && (
                <div className="grid grid-cols-2 gap-3 mt-2 p-2.5 rounded-md bg-[#e0f1f5] border border-[#c9d1d4]">
                  <div>
                    <label className="text-[11px] font-medium text-[#015474] block mb-1">
                      Cash Amount (Challan · No GST)
                    </label>
                    <NumericInput
                      placeholder="0"
                      value={form.hybrid_cash_amount != null ? String(form.hybrid_cash_amount) : ""}
                      onChange={(v) => set("hybrid_cash_amount", v ? Number(v) : null)}
                      min={0}
                      allowDecimal
                      className="h-8 text-xs bg-white"
                    />
                  </div>
                  <div>
                    <label className="text-[11px] font-medium text-[#015474] block mb-1">
                      Invoiced Amount (With GST Bill)
                    </label>
                    <NumericInput
                      placeholder="0"
                      value={
                        form.hybrid_invoiced_amount != null
                          ? String(form.hybrid_invoiced_amount)
                          : ""
                      }
                      onChange={(v) => set("hybrid_invoiced_amount", v ? Number(v) : null)}
                      min={0}
                      allowDecimal
                      className="h-8 text-xs bg-white"
                    />
                  </div>
                </div>
              )}
            </div>
            <div className="md:col-span-3">
              <label className="text-xs font-semibold text-foreground flex items-center justify-between mb-1.5">
                <span className="flex items-center gap-1">
                  <Tag className="h-3.5 w-3.5 text-emerald-600" />
                  Discount (₹)
                </span>
                {form.discount_amount != null && Number(form.discount_amount) > 0 && (
                  <span className="text-[10px] text-emerald-600 font-semibold">
                    -{formatInr(form.discount_amount)}
                  </span>
                )}
              </label>
              <NumericInput
                placeholder="0"
                value={form.discount_amount != null ? String(form.discount_amount) : ""}
                onChange={(v) => set("discount_amount", v ? Number(v) : null)}
                min={0}
                allowDecimal={false}
                className="h-8.5 text-xs bg-white font-semibold"
              />
              <p className="text-[10px] text-muted-foreground mt-0.5">
                Lumpsum reduction subtracted from total
              </p>
            </div>
            <div className="md:col-span-3">
              <label className="text-xs font-semibold text-foreground block mb-1.5">
                Valid until
              </label>
              <Input
                type="date"
                value={form.valid_until ?? ""}
                onChange={(e) => set("valid_until", e.target.value || null)}
                className="h-8.5 text-xs"
              />
            </div>
          </div>
        </CardContent>
      </Card>

      <QuoteWallDetailsEditor
        quoteId={quoteId}
        wallEstimate={query.data?.wall_estimate}
        existingItems={itemsQuery.data ?? []}
        saleMode={saleMode}
        defaultFulfilment={form.category ?? null}
      />

      <LineItemsEditor
        quoteId={quoteId}
        defaultFulfilment={form.category ?? null}
        saleMode={saleMode}
      />

      <QuoteTermsManager
        className="mb-4"
        terms={form.terms ?? ""}
        onChangeTerms={(t) => set("terms", t || null)}
        includePrepaymentOffer={form.include_prepayment_offer}
        onChangeIncludePrepaymentOffer={(inc) => set("include_prepayment_offer", inc)}
        isCashDeal={saleMode === "cash"}
        isWallMural={
          (query.data?.wall_estimate as Record<string, unknown> | null)?.scenario === "stone_mural"
        }
        dealScope={
          form.category === "supply_and_installation" ? "supply_and_installation" : "supply_only"
        }
        onChangeDealScope={(s: DealScope) =>
          set(
            "category",
            s === "supply_and_installation" ? "supply_and_installation" : "supply_only",
          )
        }
        totalAmount={Number(query.data?.total) || 0}
        clientProvidedSlab={
          form.client_provided_slab ??
          (detectClientProvidedSlabFromItems(
            itemsQuery.data,
            query.data?.wall_estimate,
            form.terms,
          ) ||
            hasClientBreakageDisclaimer(form.terms))
        }
        onChangeClientProvidedSlab={(val) => set("client_provided_slab", val)}
      />

      <QuickForm
        scrollable={false}
        onSubmit={(e) => {
          e.preventDefault();
          mut.mutate();
        }}
        busy={mut.isPending}
      >
        <QuickForm.MoreDetails>
          <Field label="Internal Notes" className="md:col-span-2">
            <Textarea
              rows={3}
              placeholder="Internal notes (optional, not printed on PDF)..."
              value={form.notes ?? ""}
              onChange={(e) => set("notes", e.target.value || null)}
            />
          </Field>
        </QuickForm.MoreDetails>
        <QuickForm.Actions>
          <Button
            type="button"
            variant="ghost"
            onClick={() => nav({ to: "/quotes/$quoteId", params: { quoteId } })}
          >
            Cancel
          </Button>
          <Button type="submit" disabled={mut.isPending}>
            {mut.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />} Save quote settings
          </Button>
        </QuickForm.Actions>
      </QuickForm>

      {canReassign && (
        <ReassignCustomerDialog
          open={reassignOpen}
          onOpenChange={setReassignOpen}
          quoteId={quoteId}
          quoteNo={query.data.quote_no}
          currentCustomerId={query.data.customer_id}
        />
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Line items editor (draft only)                                      */
/* ------------------------------------------------------------------ */

type DraftRow = {
  id: string;
  description: string;
  notes: string;
  quantity: string;
  unit: string | null;
  unit_price: string;
  tax_pct: string;
  hsn_sac: string;
  fulfilment: string | null;
};

function toDraft(row: QuoteItemRow): DraftRow {
  const anyRow = row as unknown as {
    fulfilment?: string | null;
    hsn_sac?: string | null;
    notes?: string | null;
  };
  return {
    id: row.id,
    description: row.description ?? "",
    notes: anyRow.notes ?? "",
    quantity: String(row.quantity ?? ""),
    unit: row.unit ?? null,
    unit_price:
      row.unit_price != null && Number(row.unit_price) !== 0 ? String(row.unit_price) : "",
    tax_pct: String(row.tax_pct ?? ""),
    hsn_sac: anyRow.hsn_sac ?? "",
    fulfilment: anyRow.fulfilment ?? null,
  };
}

function LineItemsEditor({
  quoteId,
  defaultFulfilment,
  saleMode = "invoiced",
}: {
  quoteId: string;
  defaultFulfilment: string | null;
  saleMode?: SaleMode;
}) {
  const qc = useQueryClient();
  const quoteQuery = useQuery({
    queryKey: qk.quotes.byId(quoteId),
    queryFn: () => getQuote(quoteId),
  });
  const itemsQuery = useQuery({
    queryKey: qk.quotes.items(quoteId),
    queryFn: () => getQuoteItems(quoteId),
  });
  const quoteImages = useQuery({
    queryKey: [
      "quotes",
      "images",
      quoteId,
      JSON.stringify(
        (quoteQuery.data?.workflow_state as Record<string, unknown> | null)?.line_item_images ?? {},
      ),
      JSON.stringify(
        (quoteQuery.data?.workflow_state as Record<string, unknown> | null)
          ?.line_item_multi_images ?? {},
      ),
      itemsQuery.data?.length,
    ],
    queryFn: () => resolveAllQuoteImages(quoteQuery.data, itemsQuery.data ?? []),
    enabled: Boolean(quoteQuery.data && itemsQuery.data),
  });

  const [rows, setRows] = useState<DraftRow[]>([]);
  useEffect(() => {
    if (!itemsQuery.data) return;
    const sorted = sortQuoteItemsCategorically(itemsQuery.data);
    setRows((prev) => {
      if (prev.length === 0) return sorted.map(toDraft);
      const prevMap = new Map(prev.map((r) => [r.id, r]));
      return sorted.map((server) => {
        const draft = toDraft(server);
        const existing = prevMap.get(server.id);
        if (!existing) return draft;
        // Prioritize server numeric values (quantity, rate, tax) whenever updated from DB or estimator sync
        const serverQtyStr = String(server.quantity ?? "");
        const serverRateStr =
          server.unit_price != null && Number(server.unit_price) !== 0
            ? String(server.unit_price)
            : "";
        return {
          ...draft,
          quantity: serverQtyStr,
          unit_price: serverRateStr,
          description: existing.description.trim() ? existing.description : draft.description,
          notes: existing.notes !== "" ? existing.notes : draft.notes,
          hsn_sac: existing.hsn_sac !== "" ? existing.hsn_sac : draft.hsn_sac,
          tax_pct: existing.tax_pct !== "" ? existing.tax_pct : draft.tax_pct,
        };
      });
    });
  }, [itemsQuery.data]);

  // Auto-sync sort_order in database if existing items are out of categorical order
  const lastReorderedSigRef = useRef<string>("");
  useEffect(() => {
    if (!itemsQuery.data || itemsQuery.data.length <= 1) return;
    const sorted = sortQuoteItemsCategorically(itemsQuery.data);
    const currentSig = itemsQuery.data.map((it) => it.id).join(",");
    const sortedSig = sorted.map((it) => it.id).join(",");
    if (currentSig !== sortedSig && lastReorderedSigRef.current !== sortedSig) {
      lastReorderedSigRef.current = sortedSig;
      reorderQuoteItems(sorted.map((it) => it.id))
        .then(() => {
          qc.invalidateQueries({ queryKey: qk.quotes.items(quoteId) });
        })
        .catch((err) => {
          console.warn("[quotes] Auto-reorder failed:", err);
        });
    }
  }, [itemsQuery.data, quoteId, qc]);

  const [uploadingRowId, setUploadingRowId] = useState<string | null>(null);

  const invalidate = () => {
    invalidateQuote(qc, quoteId);
    qc.invalidateQueries({ queryKey: qk.quotes.items(quoteId) });
    qc.invalidateQueries({ queryKey: ["quotes", "images", quoteId] });
  };

  const updateImgMut = useMutation({
    mutationFn: async ({ id, url, desc }: { id: string; url: string | null; desc?: string }) => {
      return updateQuoteItemImage(quoteId, id, url, desc);
    },
    onSuccess: (res, vars) => {
      qc.setQueryData(["quotes", "images", quoteId], (prev: Map<string, string> | undefined) => {
        const next = new Map(prev ?? []);
        next.delete(vars.id);
        next.delete(`${vars.id}_all`);
        if (vars.desc) {
          next.delete(vars.desc.trim().toLowerCase());
          next.delete(`${vars.desc.trim().toLowerCase()}_all`);
        }
        return next;
      });
      if (res?.workflow_state) {
        qc.setQueryData(qk.quotes.byId(quoteId), (old: unknown) => {
          if (!old || typeof old !== "object") return old;
          return { ...old, workflow_state: res.workflow_state };
        });
      }
      invalidate();
      if (!vars.url) {
        toast.success("Photo removed from line item");
      } else {
        toast.success("Product photo updated");
      }
    },
    onError: (e) => toast.error(toUserMessage(e)),
  });

  const handleImageUpload = async (rowId: string, files: File[]) => {
    const validFiles = files.filter(
      (f) => f.type.startsWith("image/") && f.size <= 15 * 1024 * 1024,
    );
    if (validFiles.length === 0) {
      toast.error("Please upload valid image file(s) under 15MB");
      return;
    }

    setUploadingRowId(rowId);
    const toastId = toast.loading(
      `Compressing and attaching ${validFiles.length} photo${validFiles.length > 1 ? "s" : ""}…`,
    );

    try {
      const processedUrls: string[] = [];
      for (const file of validFiles) {
        // Ultra-high-definition compression (2400px, 0.92 quality) preserving fine text, CAD diagrams, and relief textures for crisp zoom
        const compressedDataUrl = await compressImageToDataUrl(file, 2400, 0.92);
        let finalUrl = compressedDataUrl;

        try {
          const res = await fetch(compressedDataUrl);
          const blob = await res.blob();
          const safeExt = file.name.split(".").pop()?.toLowerCase() || "jpg";
          const storagePath = `quotes/${quoteId}/line_items/${rowId}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}.${safeExt}`;

          const { data: upData, error: upErr } = await supabase.storage
            .from(FILES_BUCKET)
            .upload(storagePath, blob, {
              contentType: "image/jpeg",
              upsert: true,
            });

          if (!upErr && upData) {
            const { data: pubData } = supabase.storage.from(FILES_BUCKET).getPublicUrl(storagePath);
            if (pubData?.publicUrl) {
              finalUrl = pubData.publicUrl;
            }
          }
        } catch (storageErr) {
          console.warn("[quotes] Storage upload fallback to compressed dataUrl:", storageErr);
        }
        processedUrls.push(finalUrl);
      }

      const currentRow = rows.find((r) => r.id === rowId);
      const existing = getLineItemImages(
        currentRow ?? { id: rowId },
        quoteImages.data ?? new Map(),
      );
      const mergedUrls = Array.from(new Set([...processedUrls, ...existing]));

      const res = await updateQuoteItemImage(quoteId, rowId, mergedUrls, currentRow?.description);

      // Immediately set the image into the quoteImages cache so it displays without refreshing
      qc.setQueryData(["quotes", "images", quoteId], (prev: Map<string, string> | undefined) => {
        const next = new Map(prev ?? []);
        if (mergedUrls.length > 0) {
          next.set(rowId, mergedUrls[0]);
          next.set(`${rowId}_all`, JSON.stringify(mergedUrls));
          if (currentRow?.description) {
            next.set(currentRow.description.trim().toLowerCase(), mergedUrls[0]);
            next.set(
              `${currentRow.description.trim().toLowerCase()}_all`,
              JSON.stringify(mergedUrls),
            );
          }
        }
        return next;
      });

      if (res?.workflow_state) {
        qc.setQueryData(qk.quotes.byId(quoteId), (old: unknown) => {
          if (!old || typeof old !== "object") return old;
          return { ...old, workflow_state: res.workflow_state };
        });
      }

      invalidate();
      toast.success(
        `Attached ${validFiles.length} photo${validFiles.length > 1 ? "s" : ""} to item`,
        { id: toastId },
      );
    } catch (err) {
      toast.error(toUserMessage(err), { id: toastId });
    } finally {
      setUploadingRowId(null);
    }
  };

  const addMut = useMutation({
    mutationFn: async ({
      description = "New Stone Cladding Product",
      targetIndex,
      unit = "sq.ft",
      unitPrice = 0,
      quantity = 1,
      hsn = "68022190",
    }: {
      description?: string;
      targetIndex?: number;
      unit?: string;
      unitPrice?: number;
      quantity?: number;
      hsn?: string;
    } = {}) => {
      // 1. Add quote item
      const newItem = await addQuoteItem(quoteId, {
        description,
        quantity,
        unit,
        unit_price: unitPrice,
        tax_pct: saleMode === "cash" ? 0 : 0,
        hsn_sac: saleMode === "cash" ? null : hsn,
        fulfilment: defaultFulfilment,
      });

      // 2. Order items:
      // If targetIndex is specified (e.g. from "+ Insert line below") and not a stone product, use it.
      // Stone products are ALWAYS placed categorically under stone products at top (e.g. under 1 & 2, placed at 3).
      let insertAt = targetIndex;
      const isProduct = categorizeQuoteItem({ description, unit, hsn_sac: hsn }) === "product";
      if (insertAt !== undefined && !isProduct) {
        const curIds = rows.map((r) => r.id).filter((id) => id !== newItem.id);
        curIds.splice(insertAt, 0, newItem.id);
        await reorderQuoteItems(curIds);
      } else {
        const freshItems = await getQuoteItems(quoteId);
        const sorted = sortQuoteItemsCategorically(freshItems);
        await reorderQuoteItems(sorted.map((it) => it.id));
        const newPos = sorted.findIndex((it) => it.id === newItem.id);
        insertAt = newPos >= 0 ? newPos : 0;
      }
      return { newItem, insertAt };
    },
    onSuccess: ({ insertAt }) => {
      invalidate();
      toast.success(`Line item placed into category group at position #${insertAt + 1}`);
    },
    onError: (e) => toast.error(toUserMessage(e)),
  });

  const addCartingMut = useMutation({
    mutationFn: () =>
      addQuoteItem(quoteId, {
        description: "Local Carting & Transportation",
        quantity: 1,
        unit: "trip",
        unit_price: 1500,
        tax_pct: saleMode === "cash" ? 0 : 5,
        hsn_sac: saleMode === "cash" ? null : "9965",
        notes: "Site delivery via tempo / pickup from yard to site",
        fulfilment: defaultFulfilment,
        sort_order: rows.length + 1,
      }),
    onSuccess: () => {
      invalidate();
      toast.success("Local Carting added to quotation");
    },
    onError: (e) => toast.error(toUserMessage(e)),
  });

  const delMut = useMutation({
    mutationFn: (id: string) => deleteQuoteItem(id),
    onSuccess: () => invalidate(),
    onError: (e) => toast.error(toUserMessage(e)),
  });

  const patchMut = useMutation({
    mutationFn: async ({
      id,
      patch,
    }: {
      id: string;
      patch: Parameters<typeof updateQuoteItem>[1];
    }) => updateQuoteItem(id, patch),
    onSuccess: (updated) => {
      invalidate();
      if (updated) {
        setRows((current) => current.map((r) => (r.id === updated.id ? toDraft(updated) : r)));
      }
    },
    onError: (e) => toast.error(toUserMessage(e)),
  });

  const reorderMut = useMutation({
    mutationFn: (ids: string[]) => reorderQuoteItems(ids),
    onSuccess: () => invalidate(),
    onError: (e) => toast.error(toUserMessage(e)),
  });

  const updateRow = (id: string, key: keyof DraftRow, value: string | null) =>
    setRows((rs) => rs.map((r) => (r.id === id ? { ...r, [key]: value } : r)));

  const commit = (id: string, key: keyof DraftRow, original: QuoteItemRow | undefined) => {
    const row = rows.find((r) => r.id === id);
    if (!row || !original) return;
    if (key === "description") {
      const v = row.description.trim();
      if (!v) {
        toast.error("Description is required");
        setRows((rs) =>
          rs.map((r) => (r.id === id ? { ...r, description: original.description } : r)),
        );
        return;
      }
      if (v !== original.description) patchMut.mutate({ id, patch: { description: v } });
    } else if (key === "quantity") {
      const n = Number(row.quantity);
      if (!Number.isFinite(n) || n <= 0) {
        toast.error("Qty must be > 0");
        setRows((rs) =>
          rs.map((r) => (r.id === id ? { ...r, quantity: String(original.quantity) } : r)),
        );
        return;
      }
      if (n !== Number(original.quantity)) patchMut.mutate({ id, patch: { quantity: n } });
    } else if (key === "unit_price") {
      const n = row.unit_price === "" ? 0 : Number(row.unit_price);
      if (!Number.isFinite(n) || n < 0) {
        toast.error("Rate must be ≥ 0");
        setRows((rs) =>
          rs.map((r) =>
            r.id === id
              ? {
                  ...r,
                  unit_price:
                    original.unit_price != null && Number(original.unit_price) !== 0
                      ? String(original.unit_price)
                      : "",
                }
              : r,
          ),
        );
        return;
      }
      if (n !== Number(original.unit_price)) patchMut.mutate({ id, patch: { unit_price: n } });
    } else if (key === "tax_pct") {
      const n = Number(row.tax_pct);
      if (!Number.isFinite(n) || n < 0 || n > 100) {
        toast.error("GST must be between 0 and 100");
        setRows((rs) =>
          rs.map((r) => (r.id === id ? { ...r, tax_pct: String(original.tax_pct) } : r)),
        );
        return;
      }
      if (n !== Number(original.tax_pct)) patchMut.mutate({ id, patch: { tax_pct: n } });
    } else if (key === "unit") {
      const v = row.unit?.trim() || null;
      if (v !== (original.unit ?? null)) patchMut.mutate({ id, patch: { unit: v } });
    } else if (key === "hsn_sac") {
      const v = row.hsn_sac?.trim() || null;
      const orig = (original as unknown as { hsn_sac?: string | null }).hsn_sac ?? null;
      if (v !== orig) {
        if (v && !/^[0-9]{4,8}$/.test(v)) {
          toast.error("HSN must be 4 to 8 digits");
          setRows((rs) => rs.map((r) => (r.id === id ? { ...r, hsn_sac: orig ?? "" } : r)));
          return;
        }
        patchMut.mutate({ id, patch: { hsn_sac: v } });
      }
    } else if (key === "notes") {
      const v = row.notes.trim();
      const orig = ((original as unknown as { notes?: string | null }).notes ?? "").trim();
      if (v !== orig) {
        patchMut.mutate({ id, patch: { notes: v || null } });
      }
    }
  };

  const commitFulfilment = (
    id: string,
    value: string | null,
    original: QuoteItemRow | undefined,
  ) => {
    if (!original) return;
    const cur = (original as unknown as { fulfilment?: string | null }).fulfilment ?? null;
    if (value !== cur) patchMut.mutate({ id, patch: { fulfilment: value } });
  };

  const move = (id: string, dir: -1 | 1) => {
    const idx = rows.findIndex((r) => r.id === id);
    const next = idx + dir;
    if (idx < 0 || next < 0 || next >= rows.length) return;
    const copy = rows.slice();
    [copy[idx], copy[next]] = [copy[next]!, copy[idx]!];
    setRows(copy);
    reorderMut.mutate(copy.map((r) => r.id));
  };

  const originalsById = useMemo(() => {
    const map = new Map<string, QuoteItemRow>();
    (itemsQuery.data ?? []).forEach((it) => map.set(it.id, it));
    return map;
  }, [itemsQuery.data]);

  const totalStoneSqft = useMemo(() => {
    return rows
      .filter((r) => categorizeQuoteItem(r) === "product")
      .reduce((sum, r) => {
        const qty = Number(r.quantity) || 0;
        const u = (r.unit || "").toLowerCase().trim();
        if (u === "sqm") return sum + qty * 10.7639;
        return sum + qty;
      }, 0);
  }, [rows]);

  return (
    <Card className="mb-4 shadow-1">
      <CardHeader className="flex flex-row items-center justify-between space-y-0">
        <CardTitle className="text-sm flex items-center gap-2">
          <span>Line items</span>
          {defaultFulfilment && (
            <Badge variant="outline" className="text-[11px] font-normal text-muted-foreground">
              Scope:{" "}
              {QUOTE_CATEGORY_LABELS[defaultFulfilment as QuoteCategory] || defaultFulfilment}
            </Badge>
          )}
        </CardTitle>
        <div className="flex items-center gap-2 flex-wrap">
          <Button
            size="sm"
            variant="outline"
            onClick={async () => {
              const fresh = await getQuoteItems(quoteId);
              const sorted = sortQuoteItemsCategorically(fresh);
              await reorderQuoteItems(sorted.map((it) => it.id));
              invalidate();
              toast.success("Organized into Products → Labour → Adhesives → Sealers → Carting!");
            }}
            className="h-8 border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-xs font-medium cursor-pointer shadow-2xs"
            title="Club items: Products → Installation Labour → Adhesives → Sealers → Sealer Labour → Carting"
          >
            <Layers className="mr-1.5 h-3.5 w-3.5 text-slate-600" />
            Auto-Organize Categories
          </Button>

          {/* Add Stone Cladding Line */}
          <Button
            size="sm"
            variant="outline"
            onClick={() => addMut.mutate({ description: "New Stone Cladding Product" })}
            disabled={addMut.isPending}
            className="h-8 border-cyan-300 bg-cyan-50 text-cyan-900 hover:bg-cyan-100 hover:text-cyan-950 text-xs font-semibold cursor-pointer shadow-2xs"
            title="Add stone cladding product (placed under stone products at top)"
          >
            {addMut.isPending ? (
              <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
            ) : (
              <Plus className="mr-1.5 h-3.5 w-3.5 text-cyan-700" />
            )}
            + Add Stone Cladding Line
          </Button>

          {/* Add Installation Labour (Major Category) */}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                size="sm"
                variant="outline"
                disabled={addMut.isPending}
                className="h-8 border-blue-300 bg-blue-50 text-blue-900 hover:bg-blue-100 hover:text-blue-950 text-xs font-semibold cursor-pointer shadow-2xs"
                title="Add installation labour line (placed under stone products)"
              >
                <Hammer className="mr-1.5 h-3.5 w-3.5 text-blue-700" />
                + Add Labour
                <ChevronDown className="ml-1 h-3 w-3 opacity-60" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-80">
              <DropdownMenuLabel className="text-xs font-semibold text-slate-700">
                Installation &amp; Application Labour
              </DropdownMenuLabel>
              <DropdownMenuSeparator />
              {totalStoneSqft > 0 && totalStoneSqft < MIN_WALL_CLADDING_INSTALLATION_LABOUR_SQFT ? (
                <DropdownMenuItem
                  className="cursor-pointer flex flex-col items-start gap-0.5 py-1.5 bg-amber-50/70 focus:bg-amber-100/80 border-b border-amber-200"
                  onClick={() =>
                    addMut.mutate({
                      description: "Installation Labour (Lump Sum < 50 sq ft)",
                      unit: "lump sum",
                      unitPrice: MIN_WALL_CLADDING_INSTALLATION_LABOUR_LUMPSUM,
                      hsn: "9954",
                      quantity: 1,
                    })
                  }
                >
                  <div className="flex items-center justify-between w-full font-medium text-xs text-amber-950">
                    <span className="font-bold flex items-center gap-1">
                      <AlertTriangle className="h-3 w-3 text-amber-600" />
                      Min. Lumpsum Labour (&lt; 50 sq.ft)
                    </span>
                    <span className="text-emerald-700 font-bold">₹4,000</span>
                  </div>
                  <span className="text-[10px] text-amber-800">
                    Small area ({totalStoneSqft} sq.ft) requires ₹4,000 minimum lumpsum
                  </span>
                </DropdownMenuItem>
              ) : null}
              <DropdownMenuItem
                className="cursor-pointer flex flex-col items-start gap-0.5 py-1.5"
                onClick={() =>
                  addMut.mutate({
                    description: "Installation Labour",
                    unit: "sqft",
                    unitPrice: DEFAULT_INSTALLATION_LABOUR_RATE_PER_SQFT,
                    hsn: "9954",
                    quantity: totalStoneSqft > 0 ? totalStoneSqft : 1,
                  })
                }
              >
                <div className="flex items-center justify-between w-full font-medium text-xs">
                  <span>Standard Installation Labour</span>
                  <span className="text-emerald-700 font-semibold">₹80/sq.ft</span>
                </div>
                <span className="text-[10px] text-muted-foreground">
                  Full wall/surface fixing (
                  {totalStoneSqft > 0 ? `${totalStoneSqft} sq.ft` : "per sq.ft"})
                </span>
              </DropdownMenuItem>
              <DropdownMenuItem
                className="cursor-pointer flex flex-col items-start gap-0.5 py-1.5"
                onClick={() =>
                  addMut.mutate({
                    description: "Installation Labour (Lump Sum < 50 sq ft)",
                    unit: "lump sum",
                    unitPrice: MIN_WALL_CLADDING_INSTALLATION_LABOUR_LUMPSUM,
                    hsn: "9954",
                    quantity: 1,
                  })
                }
              >
                <div className="flex items-center justify-between w-full font-medium text-xs">
                  <span>Minimum Lumpsum Labour (Fixed)</span>
                  <span className="text-emerald-700 font-semibold">₹4,000</span>
                </div>
                <span className="text-[10px] text-muted-foreground">
                  Lump sum fixed charge for small surface areas &lt; 50 sq.ft
                </span>
              </DropdownMenuItem>
              <DropdownMenuItem
                className="cursor-pointer flex flex-col items-start gap-0.5 py-1.5"
                onClick={() =>
                  addMut.mutate({
                    description: "Sealer Application Labour",
                    unit: "sqft",
                    unitPrice: 10,
                    hsn: "9954",
                    quantity: totalStoneSqft > 0 ? totalStoneSqft : 1,
                  })
                }
              >
                <div className="flex items-center justify-between w-full font-medium text-xs">
                  <span>Sealer Application Labour</span>
                  <span className="text-emerald-700 font-semibold">₹10/sq.ft</span>
                </div>
                <span className="text-[10px] text-muted-foreground">
                  Dual-coat sealer wiping and surface treatment
                </span>
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>

          {/* Add Adhesive / Chemical Line (Major Category) */}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                size="sm"
                variant="outline"
                disabled={addMut.isPending}
                className="h-8 border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100 hover:text-amber-950 text-xs font-semibold cursor-pointer shadow-2xs"
                title="Add adhesive line (placed under the Adhesives & Chemicals category)"
              >
                <Package className="mr-1.5 h-3.5 w-3.5 text-amber-700" />
                + Add Adhesive
                <ChevronDown className="ml-1 h-3 w-3 opacity-60" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-80">
              <DropdownMenuLabel className="text-xs font-semibold text-slate-700">
                Adhesives & Chemicals (Major Category)
              </DropdownMenuLabel>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                className="cursor-pointer flex flex-col items-start gap-0.5 py-1.5"
                onClick={() =>
                  addMut.mutate({
                    description: "Standard Cement Based Stone Adhesive White",
                    unit: "bag",
                    unitPrice: 900,
                    hsn: "3506",
                    quantity: 1,
                  })
                }
              >
                <div className="flex items-center justify-between w-full font-medium text-xs">
                  <span>White Cement Adhesive</span>
                  <span className="text-emerald-700 font-semibold">₹900/bag</span>
                </div>
                <span className="text-[10px] text-muted-foreground">
                  Polymer-modified for light/white stones & mosaics
                </span>
              </DropdownMenuItem>
              <DropdownMenuItem
                className="cursor-pointer flex flex-col items-start gap-0.5 py-1.5"
                onClick={() =>
                  addMut.mutate({
                    description: "Standard Cementitious Stone Adhesive Grey",
                    unit: "bag",
                    unitPrice: 800,
                    hsn: "3506",
                    quantity: 1,
                  })
                }
              >
                <div className="flex items-center justify-between w-full font-medium text-xs">
                  <span>Grey Cement Adhesive</span>
                  <span className="text-emerald-700 font-semibold">₹800/bag</span>
                </div>
                <span className="text-[10px] text-muted-foreground">
                  High-strength standard for darker stone claddings
                </span>
              </DropdownMenuItem>
              <DropdownMenuItem
                className="cursor-pointer flex flex-col items-start gap-0.5 py-1.5"
                onClick={() =>
                  addMut.mutate({
                    description: "No-Limit Grey Adhesive",
                    unit: "bag",
                    unitPrice: 1650,
                    hsn: "3506",
                    quantity: 1,
                  })
                }
              >
                <div className="flex items-center justify-between w-full font-medium text-xs">
                  <span>No-Limit Grey Adhesive</span>
                  <span className="text-emerald-700 font-semibold">₹1,650/bag</span>
                </div>
                <span className="text-[10px] text-muted-foreground">
                  Zero vertical slip, extreme adhesion for facades
                </span>
              </DropdownMenuItem>
              <DropdownMenuItem
                className="cursor-pointer flex flex-col items-start gap-0.5 py-1.5"
                onClick={() =>
                  addMut.mutate({
                    description: "PU Based Adhesive",
                    unit: "bucket",
                    unitPrice: 1650,
                    hsn: "3506",
                    quantity: 1,
                  })
                }
              >
                <div className="flex items-center justify-between w-full font-medium text-xs">
                  <span>PU Based Adhesive (Bucket)</span>
                  <span className="text-emerald-700 font-semibold">₹1,650/bucket</span>
                </div>
                <span className="text-[10px] text-muted-foreground">
                  Polyurethane for metal, drywall, or timber substrates
                </span>
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                className="cursor-pointer text-xs font-medium text-amber-900"
                onClick={() =>
                  addMut.mutate({
                    description: "Adhesive — Cementitious Stone Adhesive",
                    unit: "bag",
                    unitPrice: 800,
                    hsn: "3506",
                    quantity: 1,
                  })
                }
              >
                <Plus className="mr-1.5 h-3.5 w-3.5 text-amber-700" />
                Custom Adhesive Line
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>

          {/* Add Sealer / Chemical Line (Major Category) */}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                size="sm"
                variant="outline"
                disabled={addMut.isPending}
                className="h-8 border-[#c9d1d4] bg-[#e0f1f5] text-[#015474] hover:bg-[#e0f1f5]/80 text-xs font-semibold cursor-pointer shadow-2xs"
                title="Add sealer line (placed under the Sealers & Repellents category)"
              >
                <ShieldCheck className="mr-1.5 h-3.5 w-3.5 text-[#006788]" />
                + Add Sealer
                <ChevronDown className="ml-1 h-3 w-3 opacity-60" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-80">
              <DropdownMenuLabel className="text-xs font-semibold text-slate-700">
                Sealers & Repellents (Major Category)
              </DropdownMenuLabel>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                className="cursor-pointer flex flex-col items-start gap-0.5 py-1.5"
                onClick={() =>
                  addMut.mutate({
                    description: "Sealer Chemical — Solvent Based Water Oil and Dust Repellent",
                    unit: "ltr",
                    unitPrice: 2500,
                    hsn: "38249900",
                    quantity: 1,
                  })
                }
              >
                <div className="flex items-center justify-between w-full font-medium text-xs">
                  <span>Solvent Based Oil & Dust Repellent</span>
                  <span className="text-emerald-700 font-semibold">₹2,500/ltr</span>
                </div>
                <span className="text-[10px] text-muted-foreground">
                  50 sq.ft coverage/ltr · Deep penetrating oleophobic
                </span>
              </DropdownMenuItem>
              <DropdownMenuItem
                className="cursor-pointer flex flex-col items-start gap-0.5 py-1.5"
                onClick={() =>
                  addMut.mutate({
                    description: "Sealer Chemical — Water Based Water Repellent",
                    unit: "ltr",
                    unitPrice: 1700,
                    hsn: "38249900",
                    quantity: 1,
                  })
                }
              >
                <div className="flex items-center justify-between w-full font-medium text-xs">
                  <span>Water Based Water Repellent</span>
                  <span className="text-emerald-700 font-semibold">₹1,700/ltr</span>
                </div>
                <span className="text-[10px] text-muted-foreground">
                  550 sq.ft coverage/ltr · Invisible breathable silicone
                </span>
              </DropdownMenuItem>
              <DropdownMenuItem
                className="cursor-pointer flex flex-col items-start gap-0.5 py-1.5"
                onClick={() =>
                  addMut.mutate({
                    description: "Wetlook Sealer (Gloss Finish)",
                    unit: "ltr",
                    unitPrice: 3000,
                    hsn: "38249900",
                    quantity: 1,
                  })
                }
              >
                <div className="flex items-center justify-between w-full font-medium text-xs">
                  <span>Wetlook Sealer (Gloss Finish)</span>
                  <span className="text-emerald-700 font-semibold">₹3,000/ltr</span>
                </div>
                <span className="text-[10px] text-muted-foreground">
                  60 sq.ft coverage/ltr · Color enhancing gloss
                </span>
              </DropdownMenuItem>
              <DropdownMenuItem
                className="cursor-pointer flex flex-col items-start gap-0.5 py-1.5"
                onClick={() =>
                  addMut.mutate({
                    description: "Back Coat Protective Sealer",
                    unit: "ltr",
                    unitPrice: 3000,
                    hsn: "38249900",
                    quantity: 1,
                  })
                }
              >
                <div className="flex items-center justify-between w-full font-medium text-xs">
                  <span>Back Coat Sealer</span>
                  <span className="text-emerald-700 font-semibold">₹3,000/ltr</span>
                </div>
                <span className="text-[10px] text-muted-foreground">
                  100 sq.ft coverage/ltr · Anti-efflorescence barrier
                </span>
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem
                className="cursor-pointer text-xs font-medium text-purple-900"
                onClick={() =>
                  addMut.mutate({
                    description: "Sealer Chemical",
                    unit: "ltr",
                    unitPrice: 1700,
                    hsn: "38249900",
                    quantity: 1,
                  })
                }
              >
                <Plus className="mr-1.5 h-3.5 w-3.5 text-purple-700" />
                Custom Sealer Line
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>

          {/* Add Local Carting */}
          <Button
            size="sm"
            variant="outline"
            onClick={() => addCartingMut.mutate()}
            disabled={addCartingMut.isPending}
            className="h-8 border-orange-300 bg-orange-50 text-orange-900 hover:bg-orange-100 hover:text-orange-950 text-xs font-medium cursor-pointer"
            title="Add optional local carting / transport charge"
          >
            {addCartingMut.isPending ? (
              <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
            ) : (
              <Truck className="mr-1.5 h-3.5 w-3.5 text-orange-700" />
            )}
            + Add Local Carting
          </Button>

          {/* Civil Work Quick-Add */}
          <Button
            size="sm"
            variant="outline"
            onClick={() =>
              addMut.mutate({
                description: "Civil Work",
                quantity: 1,
                unit: "lumpsum",
                unitPrice: 0,
              })
            }
            disabled={addMut.isPending}
            className="h-8 border-teal-300 bg-teal-50 text-teal-900 hover:bg-teal-100 hover:text-teal-950 text-xs font-medium cursor-pointer"
            title="Add Civil Work (waterwall pond, plumbing, etc.) with manual amount & client bifurcation"
          >
            + Add Civil Work
          </Button>

          {/* Generic Add Line */}
          <Button
            size="sm"
            variant="outline"
            onClick={() => addMut.mutate({ description: "New line" })}
            disabled={addMut.isPending}
            className="h-8 text-xs font-medium"
          >
            {addMut.isPending ? (
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            ) : (
              <Plus className="mr-2 h-4 w-4" />
            )}
            Add line
          </Button>
        </div>
      </CardHeader>
      <CardContent>
        {itemsQuery.isLoading ? (
          <LoadingBlock label="Loading items…" />
        ) : rows.length === 0 ? (
          <EmptyState title="No line items yet" message="Use “Add line” to add one." />
        ) : (
          <div className="space-y-3">
            {sortQuoteItemsCategorically(rows).map((r, i) => {
              const original = originalsById.get(r.id);
              const lineImg = getLineItemImage(r, quoteImages.data ?? new Map());
              const lineTaxPct = saleMode === "cash" ? 0 : Number(r.tax_pct) || 0;
              const lineTotal =
                (Number(r.quantity) || 0) * (Number(r.unit_price) || 0) * (1 + lineTaxPct / 100);
              return (
                <div key={r.id} className="rounded-md border border-border p-3">
                  <div className="grid grid-cols-2 gap-2.5 sm:gap-3 md:grid-cols-12">
                    {(() => {
                      const cat = categorizeQuoteItem(r);
                      if (cat !== "installation_labour") return null;
                      const isSmallArea =
                        totalStoneSqft > 0 &&
                        totalStoneSqft < MIN_WALL_CLADDING_INSTALLATION_LABOUR_SQFT;
                      const isLumpSumApplied =
                        Number(r.unit_price) === MIN_WALL_CLADDING_INSTALLATION_LABOUR_LUMPSUM &&
                        ((r.unit || "").toLowerCase().includes("lump") ||
                          (r.unit || "").toLowerCase().includes("job") ||
                          Number(r.quantity) === 1);

                      if (isSmallArea && !isLumpSumApplied) {
                        return (
                          <div className="col-span-2 md:col-span-12 mb-1 p-2.5 rounded-md border border-amber-300 bg-amber-50/90 dark:bg-amber-950/40 text-amber-950 dark:text-amber-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs shadow-2xs">
                            <div className="flex items-center gap-2">
                              <AlertTriangle className="h-4 w-4 text-amber-600 shrink-0" />
                              <div>
                                <span className="font-semibold text-amber-900">
                                  Small Area Lumpsum Required:
                                </span>{" "}
                                Total stone area is{" "}
                                <span className="font-bold underline">{totalStoneSqft} sq.ft</span>{" "}
                                (&lt; 50 sq.ft threshold). Standard installation labour charges{" "}
                                <span className="font-bold">₹4,000</span> minimum lumpsum instead of
                                per sq.ft rate.
                              </div>
                            </div>
                            <Button
                              type="button"
                              size="sm"
                              onClick={() => {
                                updateRow(r.id, "quantity", "1");
                                updateRow(r.id, "unit", "lump sum");
                                updateRow(
                                  r.id,
                                  "unit_price",
                                  String(MIN_WALL_CLADDING_INSTALLATION_LABOUR_LUMPSUM),
                                );
                                updateRow(
                                  r.id,
                                  "description",
                                  "Installation Labour (Lump Sum < 50 sq ft)",
                                );
                                patchMut.mutate({
                                  id: r.id,
                                  patch: {
                                    quantity: 1,
                                    unit: "lump sum",
                                    unit_price: MIN_WALL_CLADDING_INSTALLATION_LABOUR_LUMPSUM,
                                    description: "Installation Labour (Lump Sum < 50 sq ft)",
                                  },
                                });
                                toast.success("Applied ₹4,000 Minimum Lumpsum Labour (< 50 sq ft)");
                              }}
                              className="h-7 px-3 bg-amber-600 hover:bg-amber-700 text-white font-semibold text-xs cursor-pointer shrink-0 shadow-2xs"
                            >
                              ⚡ Apply ₹4,000 Lumpsum (&lt; 50 sq ft)
                            </Button>
                          </div>
                        );
                      }

                      if (isLumpSumApplied) {
                        return (
                          <div className="col-span-2 md:col-span-12 mb-1 p-2 rounded-md border border-emerald-300 bg-emerald-50/70 dark:bg-emerald-950/30 text-emerald-950 dark:text-emerald-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                            <div className="flex items-center gap-2">
                              <Check className="h-4 w-4 text-emerald-600 shrink-0" />
                              <div>
                                <span className="font-semibold text-emerald-900">
                                  ✓ Minimum Lumpsum Labour Active:
                                </span>{" "}
                                ₹4,000 fixed lump sum applied (stone area: {totalStoneSqft} sq.ft).
                              </div>
                            </div>
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              onClick={() => {
                                const perSqftQty = totalStoneSqft > 0 ? totalStoneSqft : 1;
                                updateRow(r.id, "quantity", String(perSqftQty));
                                updateRow(r.id, "unit", "sqft");
                                updateRow(
                                  r.id,
                                  "unit_price",
                                  String(DEFAULT_INSTALLATION_LABOUR_RATE_PER_SQFT),
                                );
                                updateRow(r.id, "description", "Installation Labour");
                                patchMut.mutate({
                                  id: r.id,
                                  patch: {
                                    quantity: perSqftQty,
                                    unit: "sqft",
                                    unit_price: DEFAULT_INSTALLATION_LABOUR_RATE_PER_SQFT,
                                    description: "Installation Labour",
                                  },
                                });
                                toast.success("Switched to Standard ₹80/sq.ft Labour Rate");
                              }}
                              className="h-6 px-2 text-[11px] border-emerald-300 text-emerald-800 hover:bg-emerald-100/60 cursor-pointer shrink-0"
                            >
                              Switch to ₹80/sq.ft
                            </Button>
                          </div>
                        );
                      }

                      return null;
                    })()}
                    <div
                      className={cn(
                        "col-span-2",
                        saleMode === "cash" ? "md:col-span-7" : "md:col-span-4",
                      )}
                    >
                      <div className="mb-1 flex items-center justify-between gap-1 flex-wrap">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          {(() => {
                            const cat = categorizeQuoteItem(r);
                            const isInstallationLabour = cat === "installation_labour";
                            const isSmallArea =
                              totalStoneSqft > 0 &&
                              totalStoneSqft < MIN_WALL_CLADDING_INSTALLATION_LABOUR_SQFT;
                            const isLumpSumApplied =
                              Number(r.unit_price) ===
                                MIN_WALL_CLADDING_INSTALLATION_LABOUR_LUMPSUM &&
                              ((r.unit || "").toLowerCase().includes("lump") ||
                                (r.unit || "").toLowerCase().includes("job") ||
                                Number(r.quantity) === 1);

                            return (
                              <>
                                <Badge
                                  variant="outline"
                                  className={cn(
                                    "text-[10px] font-semibold px-1.5 py-0 border",
                                    QUOTE_ITEM_CATEGORY_BADGE_CLASSES[cat],
                                  )}
                                >
                                  #{i + 1} · {QUOTE_ITEM_CATEGORY_LABELS[cat]}
                                </Badge>
                                {isInstallationLabour && (
                                  <>
                                    {isLumpSumApplied ? (
                                      <Badge className="bg-emerald-100 text-emerald-800 border-emerald-300 text-[10px] font-semibold px-1.5 py-0">
                                        ✓ Lumpsum ₹4,000 Active
                                      </Badge>
                                    ) : isSmallArea ? (
                                      <Badge className="bg-amber-100 text-amber-900 border-amber-300 text-[10px] font-semibold px-1.5 py-0">
                                        ⚠️ Small Area (&lt; 50 sq.ft)
                                      </Badge>
                                    ) : null}
                                    <Button
                                      type="button"
                                      variant="ghost"
                                      size="sm"
                                      onClick={() => {
                                        if (isLumpSumApplied) {
                                          const perSqftQty =
                                            totalStoneSqft > 0 ? totalStoneSqft : 1;
                                          updateRow(r.id, "quantity", String(perSqftQty));
                                          updateRow(r.id, "unit", "sqft");
                                          updateRow(
                                            r.id,
                                            "unit_price",
                                            String(DEFAULT_INSTALLATION_LABOUR_RATE_PER_SQFT),
                                          );
                                          updateRow(r.id, "description", "Installation Labour");
                                          patchMut.mutate({
                                            id: r.id,
                                            patch: {
                                              quantity: perSqftQty,
                                              unit: "sqft",
                                              unit_price: DEFAULT_INSTALLATION_LABOUR_RATE_PER_SQFT,
                                              description: "Installation Labour",
                                            },
                                          });
                                          toast.success(
                                            "Switched to Standard ₹80/sq.ft Labour Rate",
                                          );
                                        } else {
                                          updateRow(r.id, "quantity", "1");
                                          updateRow(r.id, "unit", "lump sum");
                                          updateRow(
                                            r.id,
                                            "unit_price",
                                            String(MIN_WALL_CLADDING_INSTALLATION_LABOUR_LUMPSUM),
                                          );
                                          updateRow(
                                            r.id,
                                            "description",
                                            "Installation Labour (Lump Sum < 50 sq ft)",
                                          );
                                          patchMut.mutate({
                                            id: r.id,
                                            patch: {
                                              quantity: 1,
                                              unit: "lump sum",
                                              unit_price:
                                                MIN_WALL_CLADDING_INSTALLATION_LABOUR_LUMPSUM,
                                              description:
                                                "Installation Labour (Lump Sum < 50 sq ft)",
                                            },
                                          });
                                          toast.success("Applied ₹4,000 Minimum Lumpsum Labour");
                                        }
                                      }}
                                      className="h-5 px-1.5 text-[10px] font-medium border border-dashed rounded text-blue-800 bg-blue-50/70 hover:bg-blue-100 cursor-pointer"
                                      title={
                                        isLumpSumApplied
                                          ? "Switch to standard per sq.ft rate (₹80/sq.ft)"
                                          : "Switch to fixed lumpsum (₹4,000)"
                                      }
                                    >
                                      {isLumpSumApplied
                                        ? "Switch to ₹80/sq.ft"
                                        : "Switch to ₹4,000 Lumpsum"}
                                    </Button>
                                  </>
                                )}
                              </>
                            );
                          })()}
                        </div>
                        {lineImg && (
                          <span className="flex items-center gap-1 text-[10px] font-medium text-primary">
                            <ImageIcon className="h-3 w-3" /> Photo attached
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-2">
                        {/* Hidden file input for this line item, usable for both initial attach and change photo */}
                        <input
                          id={`file-input-${r.id}`}
                          type="file"
                          accept="image/*"
                          multiple
                          className="hidden"
                          onChange={(e) => {
                            const files = Array.from(e.target.files ?? []);
                            if (files.length > 0) void handleImageUpload(r.id, files);
                            e.target.value = "";
                          }}
                        />

                        {uploadingRowId === r.id ? (
                          <div className="flex h-10 w-12 shrink-0 items-center justify-center rounded-md border border-primary/40 bg-primary/5">
                            <Loader2 className="h-4 w-4 animate-spin text-primary" />
                          </div>
                        ) : lineImg ? (
                          <div className="flex items-center gap-1 shrink-0">
                            {/* Thumbnail with click to change / replace */}
                            <div
                              onClick={() => document.getElementById(`file-input-${r.id}`)?.click()}
                              className="group relative h-10 w-12 shrink-0 overflow-hidden rounded-md border border-border bg-slate-50 cursor-pointer transition hover:ring-2 hover:ring-primary/40"
                              title="Click to add / replace photos (multiple supported)"
                            >
                              <img
                                src={lineImg}
                                alt={r.description}
                                className="h-full w-full object-cover"
                              />
                              <div className="absolute inset-0 flex items-center justify-center bg-black/60 text-white opacity-0 transition group-hover:opacity-100 text-[9px] font-semibold text-center px-0.5">
                                Change
                              </div>
                            </div>
                            {/* Explicit Remove Button */}
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon"
                              onClick={() =>
                                updateImgMut.mutate({
                                  id: r.id,
                                  desc: r.description,
                                  url: null,
                                })
                              }
                              className="h-7 w-7 text-muted-foreground hover:text-destructive hover:bg-destructive/10 cursor-pointer"
                              title="Remove photo from line item"
                            >
                              <XIcon className="h-3.5 w-3.5" />
                            </Button>
                          </div>
                        ) : (
                          <label
                            htmlFor={`file-input-${r.id}`}
                            className="flex h-10 w-10 shrink-0 cursor-pointer flex-col items-center justify-center rounded-md border border-dashed border-border bg-muted/20 text-muted-foreground transition hover:border-primary/50 hover:bg-muted/40 hover:text-primary"
                            title="Attach product photo"
                          >
                            <ImagePlus className="h-4 w-4" />
                          </label>
                        )}
                        <div className="min-w-0 flex-1">
                          <CatalogProductSelect
                            value={r.description}
                            onChange={(val) => {
                              updateRow(r.id, "description", val);
                              if (val.trim()) {
                                patchMut.mutate({ id: r.id, patch: { description: val.trim() } });
                              }
                            }}
                            onSelectCatalogItem={(prod) => {
                              const displayTitle = prod.code || prod.name;
                              updateRow(r.id, "description", displayTitle);
                              const patchObj: Parameters<typeof updateQuoteItem>[1] = {
                                description: displayTitle,
                              };
                              if (prod.defaultUnit) {
                                updateRow(r.id, "unit", prod.defaultUnit);
                                patchObj.unit = prod.defaultUnit;
                              }
                              if (saleMode === "cash") {
                                updateRow(r.id, "hsn_sac", "");
                                patchObj.hsn_sac = null;
                              } else if (prod.hsnCode) {
                                updateRow(r.id, "hsn_sac", prod.hsnCode);
                                patchObj.hsn_sac = prod.hsnCode;
                              }
                              if (prod.defaultPrice !== undefined && prod.defaultPrice !== null) {
                                updateRow(r.id, "unit_price", String(prod.defaultPrice));
                                patchObj.unit_price = prod.defaultPrice;
                              }
                              if (prod.category === "sealer" || prod.defaultUnit === "ltr") {
                                const currentQty = Number(r.quantity) || 0;
                                const convertedQty =
                                  currentQty > 10
                                    ? Math.ceil(currentQty / 50)
                                    : currentQty > 0
                                      ? currentQty
                                      : 1;
                                updateRow(r.id, "quantity", String(convertedQty));
                                patchObj.quantity = convertedQty;
                              }
                              if (prod.category === "carting" || prod.id.startsWith("cart_")) {
                                const currentQty = Number(r.quantity) || 0;
                                if (currentQty <= 0) {
                                  updateRow(r.id, "quantity", "1");
                                  patchObj.quantity = 1;
                                }
                              }
                              if (
                                prod.id === "srv_installation_labour_lumpsum" ||
                                prod.defaultUnit === "lump sum" ||
                                prod.name.toLowerCase().includes("lump sum")
                              ) {
                                updateRow(r.id, "quantity", "1");
                                patchObj.quantity = 1;
                              } else if (prod.id === "srv_installation_labour") {
                                const isSmallArea =
                                  totalStoneSqft > 0 &&
                                  totalStoneSqft < MIN_WALL_CLADDING_INSTALLATION_LABOUR_SQFT;
                                const labourQty = isSmallArea
                                  ? 1
                                  : totalStoneSqft > 0
                                    ? totalStoneSqft
                                    : 1;
                                updateRow(r.id, "quantity", String(labourQty));
                                patchObj.quantity = labourQty;
                              }
                              if (saleMode === "cash") {
                                updateRow(r.id, "tax_pct", "0");
                                patchObj.tax_pct = 0;
                              } else if (prod.defaultTaxPct !== undefined) {
                                updateRow(r.id, "tax_pct", String(prod.defaultTaxPct));
                                patchObj.tax_pct = prod.defaultTaxPct;
                              }
                              if (prod.code && displayTitle !== prod.code) {
                                const codeTag = `Catalog Code: ${prod.code}`;
                                if (!r.notes || !r.notes.includes("Catalog Code")) {
                                  const newNotes = r.notes ? `${r.notes}\n${codeTag}` : codeTag;
                                  updateRow(r.id, "notes", newNotes);
                                  patchObj.notes = newNotes;
                                }
                              }
                              patchMut.mutate({ id: r.id, patch: patchObj });
                              if (prod.image && !lineImg) {
                                void updateQuoteItemImage(
                                  quoteId,
                                  r.id,
                                  prod.image,
                                  prod.name,
                                ).then(() => {
                                  invalidate();
                                });
                              }
                            }}
                            placeholder="Search by code (e.g. 080, 80), stone, or adhesive…"
                          />
                        </div>
                      </div>
                    </div>
                    {saleMode !== "cash" && (
                      <div className="col-span-2 sm:col-span-1 md:col-span-2">
                        <label className="text-xs text-muted-foreground">HSN Code</label>
                        <Input
                          placeholder="4-8 digits"
                          value={r.hsn_sac}
                          onChange={(e) =>
                            updateRow(
                              r.id,
                              "hsn_sac",
                              e.target.value.replace(/\D/g, "").slice(0, 8),
                            )
                          }
                          onBlur={() => commit(r.id, "hsn_sac", original)}
                        />
                      </div>
                    )}
                    <div className="col-span-1 md:col-span-2">
                      <label className="text-xs text-muted-foreground">
                        Qty <span className="text-destructive font-bold">*</span>
                      </label>
                      <NumericInput
                        value={r.quantity}
                        onChange={(val) => updateRow(r.id, "quantity", val)}
                        onBlur={() => commit(r.id, "quantity", original)}
                        min={0}
                        allowDecimal
                      />
                    </div>
                    <div className="col-span-1 md:col-span-1">
                      <label className="text-xs text-muted-foreground">Unit</label>
                      <UnitPicker
                        value={r.unit}
                        onChange={(val) => {
                          updateRow(r.id, "unit", val);
                          commit(r.id, "unit", original);
                        }}
                      />
                    </div>
                    <div className="col-span-1 md:col-span-2">
                      <label className="text-xs text-muted-foreground">
                        Rate (₹) <span className="text-destructive font-bold">*</span>
                      </label>
                      <NumericInput
                        placeholder="0"
                        value={r.unit_price}
                        onChange={(val) => updateRow(r.id, "unit_price", val)}
                        onBlur={() => commit(r.id, "unit_price", original)}
                        min={0}
                        allowDecimal
                      />
                    </div>
                    {saleMode !== "cash" && (
                      <div className="col-span-1 md:col-span-1">
                        <label className="text-xs text-muted-foreground">GST %</label>
                        <PercentInput
                          value={r.tax_pct}
                          onChange={(val) => updateRow(r.id, "tax_pct", val)}
                          onBlur={() => commit(r.id, "tax_pct", original)}
                        />
                      </div>
                    )}
                    <div className="col-span-2 md:col-span-12 mt-1 pt-2 border-t border-dashed border-border/70">
                      <div className="flex items-center justify-between mb-1">
                        <label className="text-xs font-medium text-muted-foreground">
                          {(r.description ?? "").toLowerCase().includes("civil work")
                            ? "Civil Work Details & Client Bifurcation"
                            : "Item Notes & Specifications"}
                        </label>
                        <span className="text-[10px] text-muted-foreground">
                          {(r.description ?? "").toLowerCase().includes("civil work")
                            ? "Describe civil work scope (pond, plumbing, etc.) & bifurcation for the client."
                            : "Optional details for material, finish, or custom specifications."}
                        </span>
                      </div>
                      <Textarea
                        rows={2}
                        placeholder={
                          (r.description ?? "").toLowerCase().includes("civil work")
                            ? "Describe civil work details (e.g. waterwall pond, plumbing, waterproofing) and any bifurcation to convey to the client..."
                            : "Describe material, finish, colour, or custom specifications (if applicable)..."
                        }
                        value={r.notes ?? ""}
                        onChange={(e) => updateRow(r.id, "notes", e.target.value)}
                        onBlur={() => commit(r.id, "notes", original)}
                        className="text-xs resize-y bg-background"
                      />
                    </div>
                  </div>
                  <div className="mt-2 flex items-center justify-between text-xs text-muted-foreground">
                    <div className="flex items-center gap-1.5">
                      <Button
                        size="icon"
                        variant="ghost"
                        onClick={() => move(r.id, -1)}
                        disabled={i === 0 || reorderMut.isPending}
                        aria-label="Move up"
                        className="h-7 w-7"
                      >
                        <ArrowUp className="h-4 w-4" />
                      </Button>
                      <Button
                        size="icon"
                        variant="ghost"
                        onClick={() => move(r.id, 1)}
                        disabled={i === rows.length - 1 || reorderMut.isPending}
                        aria-label="Move down"
                        className="h-7 w-7"
                      >
                        <ArrowDown className="h-4 w-4" />
                      </Button>
                      {(() => {
                        const cat = categorizeQuoteItem(r);
                        const isAdhesive = cat === "adhesive";
                        const isWhite = (r.description || "").toLowerCase().includes("white");
                        const isGrey = (r.description || "").toLowerCase().includes("grey");

                        let nextDesc = "New line";
                        let nextUnit = "sq.ft";
                        let nextPrice = 0;
                        let nextHsn = "68022190";
                        let buttonLabel = `Insert line below (Place at #${i + 2})`;
                        let buttonBorder = "border-cyan-200 text-cyan-800 hover:bg-cyan-50";

                        if (isAdhesive) {
                          if (isWhite) {
                            nextDesc = "Standard Cementitious Stone Adhesive Grey";
                            nextUnit = "bag";
                            nextPrice = 800;
                            nextHsn = "3506";
                            buttonLabel = `+ Insert Grey Adhesive below (Place at #${i + 2})`;
                          } else if (isGrey) {
                            nextDesc = "Standard Cement Based Stone Adhesive White";
                            nextUnit = "bag";
                            nextPrice = 900;
                            nextHsn = "3506";
                            buttonLabel = `+ Insert White Adhesive below (Place at #${i + 2})`;
                          } else {
                            nextDesc = "Adhesive — Cementitious Stone Adhesive";
                            nextUnit = "bag";
                            nextPrice = 800;
                            nextHsn = "3506";
                            buttonLabel = `+ Insert another Adhesive below (Place at #${i + 2})`;
                          }
                          buttonBorder = "border-amber-300 text-amber-900 hover:bg-amber-50";
                        } else if (cat === "product") {
                          nextDesc = "New Stone Cladding Product";
                          nextUnit = "sq.ft";
                          nextPrice = 0;
                          nextHsn = "68022190";
                          buttonLabel = `+ Insert Stone Product below (Place at #${i + 2})`;
                          buttonBorder = "border-cyan-200 text-cyan-800 hover:bg-cyan-50";
                        } else if (cat === "sealer") {
                          nextDesc = "Sealer Chemical — Water Based Water Repellent";
                          nextUnit = "ltr";
                          nextPrice = 1700;
                          nextHsn = "38249900";
                          buttonLabel = `+ Insert Sealer line below (Place at #${i + 2})`;
                          buttonBorder = "border-[#c9d1d4] text-[#015474] hover:bg-[#e0f1f5]";
                        } else if (cat === "installation_labour" || cat === "sealer_labour") {
                          const isSmallArea =
                            totalStoneSqft > 0 &&
                            totalStoneSqft < MIN_WALL_CLADDING_INSTALLATION_LABOUR_SQFT;
                          nextDesc = isSmallArea
                            ? "Installation Labour (Lump Sum < 50 sq ft)"
                            : "Installation Labour";
                          nextUnit = isSmallArea ? "lump sum" : "sqft";
                          nextPrice = isSmallArea
                            ? MIN_WALL_CLADDING_INSTALLATION_LABOUR_LUMPSUM
                            : DEFAULT_INSTALLATION_LABOUR_RATE_PER_SQFT;
                          nextHsn = "9954";
                          buttonLabel = isSmallArea
                            ? `+ Insert Lumpsum Labour below (Place at #${i + 2})`
                            : `+ Insert Labour line below (Place at #${i + 2})`;
                          buttonBorder = isSmallArea
                            ? "border-amber-300 text-amber-900 hover:bg-amber-50"
                            : "border-blue-300 text-blue-900 hover:bg-blue-50";
                        } else if (cat === "carting") {
                          nextDesc = "Local Carting & Transportation";
                          nextUnit = "trip";
                          nextPrice = 1500;
                          nextHsn = "9965";
                          buttonLabel = `+ Insert Carting line below (Place at #${i + 2})`;
                          buttonBorder = "border-[#c9d1d4] text-[#015474] hover:bg-[#e0f1f5]";
                        }

                        return (
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            onClick={() =>
                              addMut.mutate({
                                targetIndex: i + 1,
                                description: nextDesc,
                                unit: nextUnit,
                                unitPrice: nextPrice,
                                hsn: nextHsn,
                              })
                            }
                            disabled={addMut.isPending}
                            className={cn(
                              "h-7 px-2 text-[11px] font-medium flex items-center gap-1 border border-dashed rounded cursor-pointer",
                              buttonBorder,
                            )}
                            title={`Insert item directly under #${i + 1}`}
                          >
                            <Plus className="h-3 w-3" />
                            <span>{buttonLabel}</span>
                          </Button>
                        );
                      })()}
                    </div>
                    <div className="flex items-center gap-3">
                      <span>Line total: {formatInr(lineTotal)}</span>
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => delMut.mutate(r.id)}
                        disabled={delMut.isPending}
                      >
                        <Trash2 className="mr-1 h-4 w-4" /> Remove
                      </Button>
                    </div>
                  </div>
                </div>
              );
            })}

            {!rows.some((it) => categorizeQuoteItem(it) === "installation_labour") &&
              rows.some((it) => categorizeQuoteItem(it) === "product") && (
                <div className="flex items-center justify-between rounded-md border border-dashed border-blue-300 bg-blue-50/60 p-2.5 text-xs">
                  <div className="flex items-center gap-2">
                    <Hammer className="h-4 w-4 text-blue-700 shrink-0" />
                    <div>
                      <span className="font-semibold text-blue-950">Installation Labour</span>
                      <span className="ml-1.5 text-[11px] text-blue-800">
                        {totalStoneSqft > 0 &&
                        totalStoneSqft < MIN_WALL_CLADDING_INSTALLATION_LABOUR_SQFT
                          ? `(Small area ${totalStoneSqft} sq.ft requires ₹4,000 minimum lumpsum)`
                          : `(Standard rate: ₹80/sq.ft for ${totalStoneSqft > 0 ? `${totalStoneSqft} sq.ft` : "stone area"})`}
                      </span>
                    </div>
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      const isSmallArea =
                        totalStoneSqft > 0 &&
                        totalStoneSqft < MIN_WALL_CLADDING_INSTALLATION_LABOUR_SQFT;
                      addMut.mutate({
                        description: isSmallArea
                          ? "Installation Labour (Lump Sum < 50 sq ft)"
                          : "Installation Labour",
                        unit: isSmallArea ? "lump sum" : "sqft",
                        unitPrice: isSmallArea
                          ? MIN_WALL_CLADDING_INSTALLATION_LABOUR_LUMPSUM
                          : DEFAULT_INSTALLATION_LABOUR_RATE_PER_SQFT,
                        hsn: "9954",
                        quantity: isSmallArea ? 1 : totalStoneSqft > 0 ? totalStoneSqft : 1,
                      });
                    }}
                    disabled={addMut.isPending}
                    className="h-7 border-blue-300 bg-white text-blue-900 hover:bg-blue-100 text-xs font-medium cursor-pointer"
                  >
                    {addMut.isPending ? (
                      <Loader2 className="mr-1.5 h-3 w-3 animate-spin" />
                    ) : (
                      <Plus className="mr-1 h-3 w-3" />
                    )}
                    {totalStoneSqft > 0 &&
                    totalStoneSqft < MIN_WALL_CLADDING_INSTALLATION_LABOUR_SQFT
                      ? "Add ₹4,000 Lumpsum Labour"
                      : "Add Installation Labour"}
                  </Button>
                </div>
              )}

            {!rows.some(
              (it) =>
                it.hsn_sac === "9965" ||
                it.description.toLowerCase().includes("carting") ||
                it.description.toLowerCase().includes("transport"),
            ) && (
              <div className="flex items-center justify-between rounded-md border border-dashed border-amber-300 bg-amber-50/50 p-2.5 text-xs">
                <div className="flex items-center gap-2">
                  <Truck className="h-4 w-4 text-amber-700" />
                  <div>
                    <span className="font-semibold text-amber-950">
                      Local Carting &amp; Transportation
                    </span>
                    <span className="ml-1 text-[11px] text-amber-700">
                      (Optional — site delivery via tempo/pickup)
                    </span>
                  </div>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => addCartingMut.mutate()}
                  disabled={addCartingMut.isPending}
                  className="h-7 border-amber-300 bg-white text-amber-900 hover:bg-amber-100 text-xs font-medium cursor-pointer"
                >
                  {addCartingMut.isPending ? (
                    <Loader2 className="mr-1.5 h-3 w-3 animate-spin" />
                  ) : (
                    <Plus className="mr-1 h-3 w-3" />
                  )}
                  Add Carting
                </Button>
              </div>
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
