import { dispatchSystemNotification } from "@/lib/notifications/systemNotifications.functions";
import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useDetailHotkeys } from "@/hooks/use-detail-hotkeys";
import { useState, useMemo, useEffect, useRef } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft,
  Loader2,
  ArrowRightCircle,
  Pencil,
  Trash2,
  ShoppingCart,
  Share2,
  FolderOpen,
  History,
  UserCheck,
  Copy,
  Check,
  CheckCircle2,
  Truck,
  Send,
  MessageCircle,
  Image as ImageIcon,
  ImagePlus,
  Eye,
  Boxes,
  Building2,
  PackageCheck,
  AlertTriangle,
  ShieldCheck,
  FileText,
  X,
  XCircle,
  RefreshCw,
  Sparkles,
  Layers,
  Tag,
  Plus,
} from "lucide-react";
import { useTranslation } from "react-i18next";
import { autoTranslate } from "@/lib/i18n/auto-translator";

import { QuoteTermsManager } from "@/components/quotes/QuoteTermsManager";
import {
  generateQuoteTerms,
  detectDealScopeFromItems,
  detectClientProvidedSlabFromItems,
  ADVANCE_PAYMENT_THRESHOLD_INR,
  hasEarlyPaymentDiscountDisclaimer,
  ensureTermsHaveEarlyPaymentOffer,
  stripEarlyPaymentOffer,
  type DealScope,
} from "@/lib/quotes/terms";

import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  resolveAllQuoteImages,
  getLineItemImage,
  getLineItemImages,
  getQuoteGalleryImages,
} from "@/lib/quotes/quote-images";

import { TransferOwnershipDialog } from "@/components/ownership/TransferOwnershipDialog";
import { ReassignCustomerDialog } from "@/components/quotes/ReassignCustomerDialog";
import { QuoteSendRfqDialog } from "@/components/rfqs/QuoteSendRfqDialog";
import { AskQuoteUpdateDialog } from "@/components/quotes/AskQuoteUpdateDialog";
import { EditQuoteDiscountDialog } from "@/components/quotes/EditQuoteDiscountDialog";
import { AssignQuoteVendorDialog } from "@/components/quotes/AssignQuoteVendorDialog";
import { getQuoteDiscount } from "@/lib/quotes/discount";
import { CustomerAssigneeSelect } from "@/components/customers/CustomerAssigneeSelect";
import { parseQuoteVendorAssignment } from "@/lib/quotes/vendor-assignment";
import { useRoles } from "@/hooks/use-roles";
import { DetailActionBar } from "@/components/entity/DetailActionBar";
import { toast } from "sonner";
import { PageHeader } from "@/components/layout/PageHeader";
import { EntityInsightPanel } from "@/components/insights/EntityInsightPanel";
import { GuidedNextStep } from "@/components/guided-workflow/GuidedNextStep";
import { LoadingBlock, ErrorBlock } from "@/components/layout/States";
import { Button } from "@/components/ui/button";
import { DocumentToolbar } from "@/components/documents/DocumentToolbar";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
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
import { ConfirmDialog } from "@/components/data/ConfirmDialog";
import { AttachmentsPanel, NotesPanel, TimelinePanel } from "@/components/entity/DetailPanels";
import { ScheduleFollowupPanel } from "@/components/followups/ScheduleFollowupPanel";
import { qk } from "@/lib/query-keys";
import { toUserMessage } from "@/lib/errors";
import {
  convertQuoteToInvoice,
  convertQuoteToSalesOrder,
  deleteQuote,
  getEstimateForQuote,
  getQuote,
  getQuoteItems,
  getSalesOrderForQuote,
  reviseQuote,
  setQuoteStatus,
  updateQuote,
  updateQuoteItemImage,
} from "@/lib/quotes/api";
import { compressImageToDataUrl } from "@/lib/images/compress";
import { FILES_BUCKET } from "@/lib/constants";
import { supabase } from "@/integrations/supabase/client";
import { formatInr } from "@/lib/format";
import { cn } from "@/lib/utils";
import { getQuoteSaleMode, getQuoteHybridSplit, SALE_MODE_CONFIG } from "@/lib/quotes/sale-mode";
import type { DbTable } from "@/lib/types";
import { invalidateQuote, invalidateInvoice, invalidateSalesOrder } from "@/lib/query-invalidation";
import { getDispatchesForQuotes, listDispatchItems } from "@/lib/dispatch/api";
import { compareQuoteAndDispatchItems, type ProductVarianceItem } from "@/lib/dispatch/variance";

type QuoteStatus = DbTable<"quotes">["status"];

export const Route = createFileRoute("/_authenticated/quotes/$quoteId/")({
  ssr: false,
  validateSearch: (s: Record<string, unknown>): { action?: string } => ({
    action: typeof s.action === "string" ? s.action : undefined,
  }),
  component: QuoteDetailPage,
});

function QuoteDetailPage() {
  const { t, i18n } = useTranslation();
  const currentLang = i18n.language || "en";
  const { quoteId } = Route.useParams();
  const { action } = Route.useSearch();
  const handledActionRef = useRef<string | null>(null);
  const qc = useQueryClient();
  const nav = useNavigate();
  useDetailHotkeys({ onBack: () => nav({ to: "/quotes" }) });
  const [confirmDel, setConfirmDel] = useState(false);
  const [reassignOpen, setReassignOpen] = useState(false);
  const [transferOpen, setTransferOpen] = useState(false);
  const [rfqOpen, setRfqOpen] = useState(false);
  const [askUpdateOpen, setAskUpdateOpen] = useState(false);
  const [assignVendorOpen, setAssignVendorOpen] = useState(false);
  const [discountDialogOpen, setDiscountDialogOpen] = useState(false);
  const roles = useRoles();
  const canReassign = roles.isAdmin || roles.isSalesManager;

  const q = useQuery({
    queryKey: qk.quotes.byId(quoteId),
    queryFn: () => getQuote(quoteId),
    staleTime: 60_000,
    gcTime: 10 * 60_000,
  });

  useEffect(() => {
    if (
      action === "assign-fulfilment" &&
      q.data &&
      handledActionRef.current !== `${quoteId}:${action}`
    ) {
      handledActionRef.current = `${quoteId}:${action}`;
      setAssignVendorOpen(true);
    }
  }, [action, quoteId, q.data]);
  const items = useQuery({
    queryKey: qk.quotes.items(quoteId),
    queryFn: () => getQuoteItems(quoteId, q.data?.workflow_state),
    staleTime: 60_000,
    gcTime: 10 * 60_000,
  });
  const linkedSo = useQuery({
    queryKey: ["quotes", "linkedSalesOrder", quoteId],
    queryFn: () => getSalesOrderForQuote(quoteId),
    enabled: Boolean(q.data),
    staleTime: 60_000,
  });
  const sourceEstimateId = q.data?.estimate_id ?? null;
  const sourceEstimate = useQuery({
    queryKey: ["quotes", "sourceEstimate", sourceEstimateId ?? ""],
    queryFn: () => (sourceEstimateId ? getEstimateForQuote(sourceEstimateId) : null),
    enabled: !!sourceEstimateId,
    staleTime: 60_000,
  });

  const linkedDispatches = useQuery({
    queryKey: ["quotes", quoteId, "dispatches"],
    queryFn: async () => {
      const map = await getDispatchesForQuotes([quoteId]);
      return map[quoteId] ?? [];
    },
    enabled: Boolean(q.data),
    staleTime: 60_000,
  });
  const quoteDispatches = linkedDispatches.data ?? [];
  const primaryDispatch = quoteDispatches[0] ?? null;

  const dispatchItemsQ = useQuery({
    queryKey: ["dispatch", primaryDispatch?.id, "items"],
    queryFn: () => (primaryDispatch ? listDispatchItems(primaryDispatch.id) : []),
    enabled: !!primaryDispatch?.id,
    staleTime: 60_000,
  });

  const varianceReport = useMemo(() => {
    if (!items.data || !dispatchItemsQ.data || dispatchItemsQ.data.length === 0) return null;
    return compareQuoteAndDispatchItems(items.data, dispatchItemsQ.data);
  }, [items.data, dispatchItemsQ.data]);

  const [previewImage, setPreviewImage] = useState<{ url: string; title: string } | null>(null);
  const [uploadingRowId, setUploadingRowId] = useState<string | null>(null);

  const handleImageUpload = async (rowId: string, files: File[]) => {
    const validFiles = files.filter(
      (f) => f.type.startsWith("image/") && f.size <= 15 * 1024 * 1024,
    );
    if (validFiles.length === 0) {
      toast.error("Please select valid image file(s) under 15MB");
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

      const currentRow = (items.data ?? []).find((r) => r.id === rowId);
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

      invalidateQuote(qc, quoteId);
      qc.invalidateQueries({ queryKey: qk.quotes.items(quoteId) });
      qc.invalidateQueries({ queryKey: ["quotes", "images", quoteId] });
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

  const handleRemovePhoto = async (rowId: string, desc?: string) => {
    try {
      const res = await updateQuoteItemImage(quoteId, rowId, null, desc);
      qc.setQueryData(["quotes", "images", quoteId], (prev: Map<string, string> | undefined) => {
        const next = new Map(prev ?? []);
        next.delete(rowId);
        next.delete(`${rowId}_all`);
        if (desc) {
          next.delete(desc.trim().toLowerCase());
          next.delete(`${desc.trim().toLowerCase()}_all`);
        }
        return next;
      });
      if (res?.workflow_state) {
        qc.setQueryData(qk.quotes.byId(quoteId), (old: unknown) => {
          if (!old || typeof old !== "object") return old;
          return { ...old, workflow_state: res.workflow_state };
        });
      }
      invalidateQuote(qc, quoteId);
      qc.invalidateQueries({ queryKey: qk.quotes.items(quoteId) });
      qc.invalidateQueries({ queryKey: ["quotes", "images", quoteId] });
      toast.success("Photo removed from line item");
    } catch (err) {
      toast.error(toUserMessage(err));
    }
  };

  const [termsDialogOpen, setTermsDialogOpen] = useState(false);
  const [editingTerms, setEditingTerms] = useState("");
  const [editingScope, setEditingScope] = useState<DealScope>("supply_only");
  const [editingOffer, setEditingOffer] = useState(true);

  const detectedScope: DealScope = useMemo(() => {
    if (q.data?.category === "supply_and_installation") return "supply_and_installation";
    return detectDealScopeFromItems(items.data ?? []);
  }, [q.data?.category, items.data]);

  const quoteWf = useMemo(
    () => (q.data?.workflow_state as Record<string, unknown> | null) ?? {},
    [q.data?.workflow_state],
  );

  const isOfferActive = useMemo(() => {
    if (quoteWf.include_prepayment_offer !== undefined) {
      return Boolean(quoteWf.include_prepayment_offer);
    }
    return q.data?.terms ? hasEarlyPaymentDiscountDisclaimer(q.data.terms) : true;
  }, [quoteWf.include_prepayment_offer, q.data?.terms]);

  const updateTermsMut = useMutation({
    mutationFn: ({ newTerms, includeOffer }: { newTerms: string; includeOffer: boolean }) =>
      updateQuote(quoteId, {
        terms: newTerms,
        include_prepayment_offer: includeOffer,
      }),
    onSuccess: () => {
      toast.success("Quotation terms updated");
      invalidateQuote(qc, quoteId);
      setTermsDialogOpen(false);
    },
    onError: (err) => toast.error(toUserMessage(err)),
  });

  const toggleOfferMut = useMutation({
    mutationFn: async (enable: boolean) => {
      const currentTerms = q.data?.terms || "";
      const nextTerms = currentTerms.trim()
        ? enable
          ? ensureTermsHaveEarlyPaymentOffer(currentTerms)
          : stripEarlyPaymentOffer(currentTerms)
        : null;
      return updateQuote(quoteId, {
        terms: nextTerms,
        include_prepayment_offer: enable,
      });
    },
    onSuccess: (_, enable) => {
      toast.success(
        enable
          ? "Prepayment offer (5% discount + Shree Yantra) enabled"
          : "Prepayment offer removed from quotation and PDF",
      );
      invalidateQuote(qc, quoteId);
    },
    onError: (err) => toast.error(toUserMessage(err)),
  });

  const openTermsDialog = () => {
    setEditingScope(detectedScope);
    setEditingTerms(q.data?.terms && q.data.terms.trim() ? q.data.terms.trim() : "");
    setEditingOffer(isOfferActive);
    setTermsDialogOpen(true);
  };

  const quoteImages = useQuery({
    queryKey: ["quotes", "images", quoteId],
    queryFn: () => resolveAllQuoteImages(q.data, items.data ?? []),
    enabled: Boolean(q.data && items.data),
    staleTime: 5 * 60_000,
    gcTime: 10 * 60_000,
  });

  const statusMut = useMutation({
    mutationFn: (s: QuoteStatus) => setQuoteStatus(quoteId, s),
    onSuccess: (_, s) => {
      const label =
        s === "rejected"
          ? "Quotation marked as Declined"
          : s === "accepted"
            ? "Quotation approved"
            : `Status updated to ${s}`;
      toast.success(label);
      if (s === "accepted") {
        void dispatchSystemNotification({
          scope: "broadcast",
          tier: "important",
          title: "Quotation Approved",
          body: `A quotation has been approved: ${q.data?.quote_no ?? "Quotation"} for ${q.data?.customer?.name ?? "Customer"}.`,
          entityType: "quote",
          entityId: quoteId,
          linkPath: `/quotes/${quoteId}`,
        });
      }
      invalidateQuote(qc, quoteId);
      qc.invalidateQueries({ queryKey: ["dash"] });
      qc.invalidateQueries({ queryKey: ["profitability"] });
      qc.invalidateQueries({ queryKey: ["salesperson-profitability"] });
    },
    onError: (err) => toast.error(toUserMessage(err)),
  });

  const convertMut = useMutation({
    mutationFn: () => convertQuoteToInvoice({ quote_id: quoteId }),
    onSuccess: (inv) => {
      toast.success(`Invoice ${inv.invoice_no} created`);
      invalidateQuote(qc, quoteId);
      invalidateInvoice(qc);
      nav({ to: "/invoices/$invoiceId", params: { invoiceId: inv.id } });
    },
    onError: (err) => toast.error(toUserMessage(err)),
  });

  const delMut = useMutation({
    mutationFn: () => deleteQuote(quoteId),
    onSuccess: () => {
      toast.success("Quote deleted");
      qc.invalidateQueries({ queryKey: qk.quotes.all });
      nav({ to: "/quotes" });
    },
    onError: (err) => toast.error(toUserMessage(err)),
  });

  const reviseMut = useMutation({
    mutationFn: () => reviseQuote(quoteId),
    onSuccess: (rev) => {
      toast.success(`Revision ${rev.quote_no} created as draft`);
      qc.invalidateQueries({ queryKey: qk.quotes.all });
      nav({ to: "/quotes/$quoteId/edit", params: { quoteId: rev.id } });
    },
    onError: (err) => toast.error(toUserMessage(err)),
  });

  const soMut = useMutation({
    mutationFn: () => convertQuoteToSalesOrder(quoteId),
    onSuccess: (so) => {
      toast.success(`Sales order ${so.so_no} created`);
      invalidateSalesOrder(qc, so.id);
      qc.invalidateQueries({ queryKey: ["quotes", "linkedSalesOrder", quoteId] });
      nav({ to: "/sales-orders/$id", params: { id: so.id } });
    },
    onError: (err) => toast.error(toUserMessage(err)),
  });

  if (q.isLoading) return <LoadingBlock />;
  if (q.error) return <ErrorBlock message={toUserMessage(q.error)} onRetry={() => q.refetch()} />;
  if (!q.data) return <ErrorBlock message="Quote not found." />;

  const quote = q.data;
  const canConvert = quote.status === "accepted";
  const isDraft = quote.status === "draft";
  const isAccepted = quote.status === "accepted";
  const saleMode = getQuoteSaleMode(quote);
  const hybridSplit = getQuoteHybridSplit(quote);
  const assignment = parseQuoteVendorAssignment(quote, linkedSo.data);
  const discountAmount = getQuoteDiscount(quote);
  const isJobworkQuote =
    Boolean(quoteWf.client_provided_slab) ||
    detectClientProvidedSlabFromItems(items.data, quote.wall_estimate, quote.terms);

  return (
    <div>
      <div className="mb-2">
        <Link
          to="/quotes"
          className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="h-3 w-3" /> Back to quotes
        </Link>
      </div>

      <PageHeader
        title={quote.quote_no}
        subtitle={
          <div className="flex items-center gap-2 flex-wrap">
            <span>{`${quote.project?.name ?? "—"} • ${quote.customer?.name ?? "—"}`}</span>
            {quote.customer?.id && (
              <CustomerAssigneeSelect
                customerId={quote.customer.id}
                customerName={quote.customer.name}
                workflowState={quote.customer.workflow_state}
                externalRef={(quote.customer as { external_ref?: unknown })?.external_ref}
                size="sm"
              />
            )}
            {saleMode !== "invoiced" && (
              <span
                className={cn(
                  "inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold border",
                  SALE_MODE_CONFIG[saleMode].badgeTone,
                )}
              >
                <span
                  className={cn("h-1.5 w-1.5 rounded-full", SALE_MODE_CONFIG[saleMode].dotColor)}
                />
                {SALE_MODE_CONFIG[saleMode].label}
              </span>
            )}
            {isJobworkQuote && (
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-800 border border-emerald-300 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800">
                Quote for Jobwork · Client Slabs
              </span>
            )}
            {assignment.fulfilmentType === "in_stock" ? (
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-[#e0f1f5] text-[#015474] border border-[#006788]/30 dark:bg-cyan-950/40 dark:text-cyan-300 dark:border-cyan-800">
                <Boxes className="h-3 w-3 text-[#006788]" /> Live Stock (
                {assignment.stockLocation || "Main Yard"})
              </span>
            ) : assignment.isAssigned ? (
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-cyan-50 text-[#00597b] border border-cyan-300 dark:bg-cyan-950/40 dark:text-cyan-300 dark:border-cyan-800">
                <Building2 className="h-3 w-3 text-[#00597b]" /> Vendor: {assignment.vendorName}
              </span>
            ) : null}
          </div>
        }
        actions={
          <DetailActionBar
            pin={{ entityType: "quote", entityId: quoteId, label: quote.quote_no }}
            primary={
              <>
                <Button
                  size="sm"
                  variant={isDraft ? "default" : "outline"}
                  onClick={() => nav({ to: "/quotes/$quoteId/edit", params: { quoteId } })}
                >
                  <Pencil className="mr-1.5 h-4 w-4" /> Edit
                </Button>

                {!isAccepted && (
                  <Button
                    size="sm"
                    className="bg-[#006788] hover:bg-[#00597b] text-white shadow-xs font-semibold"
                    onClick={() => statusMut.mutate("accepted")}
                    disabled={statusMut.isPending}
                  >
                    {statusMut.isPending ? (
                      <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
                    ) : (
                      <Check className="mr-1.5 h-4 w-4" />
                    )}
                    Approve
                  </Button>
                )}

                {!isAccepted && quote.status !== "rejected" && (
                  <Button
                    size="sm"
                    variant="outline"
                    className="border-rose-200 text-rose-700 hover:bg-rose-50 hover:text-rose-800 shadow-xs"
                    onClick={() => statusMut.mutate("rejected")}
                    disabled={statusMut.isPending}
                  >
                    <X className="mr-1.5 h-4 w-4 text-rose-600" />
                    Decline
                  </Button>
                )}

                {quote.status === "rejected" && (
                  <Button
                    size="sm"
                    variant="outline"
                    className="border-[#c9d1d4] text-[#015474] hover:bg-[#e0f1f5] shadow-xs"
                    onClick={() => statusMut.mutate("sent")}
                    disabled={statusMut.isPending}
                  >
                    <RefreshCw className="mr-1.5 h-4 w-4 text-[#006788]" />
                    Reopen Quote
                  </Button>
                )}

                {isAccepted && (
                  <>
                    <Button
                      size="sm"
                      className={
                        primaryDispatch
                          ? "border-[#c9d1d4] text-[#015474] bg-[#e0f1f5]/60 hover:bg-[#e0f1f5] shadow-xs"
                          : "bg-[#006788] hover:bg-[#00597b] text-white shadow-xs font-semibold"
                      }
                      variant={primaryDispatch ? "outline" : "default"}
                      onClick={() => {
                        if (primaryDispatch) {
                          nav({ to: "/dispatch/$id", params: { id: primaryDispatch.id } });
                        } else {
                          nav({
                            to: "/dispatch/new",
                            search: {
                              quote: quoteId,
                              customer: quote.customer_id,
                              type: "material",
                              ...(linkedSo.data ? { so: linkedSo.data.id } : {}),
                            },
                          });
                        }
                      }}
                      title={
                        primaryDispatch
                          ? `View Delivery Challan ${primaryDispatch.dispatch_no}`
                          : saleMode === "cash"
                            ? "Issue Delivery Challan for cash transaction (no tax invoice)"
                            : "Raise Delivery Challan before generating tax invoice"
                      }
                    >
                      <Truck className="mr-1.5 h-4 w-4" />
                      <span className="hidden sm:inline">
                        {primaryDispatch
                          ? `Challan (${primaryDispatch.dispatch_no})`
                          : saleMode === "cash"
                            ? "Issue Delivery Challan"
                            : "Raise Delivery Challan"}
                      </span>
                      <span className="sm:hidden">
                        {primaryDispatch ? primaryDispatch.dispatch_no : "Challan"}
                      </span>
                    </Button>

                    {primaryDispatch && (
                      <Button
                        size="sm"
                        variant="outline"
                        className="hidden sm:inline-flex border-[#c9d1d4] text-[#015474] hover:bg-[#e0f1f5] shadow-xs"
                        onClick={() =>
                          nav({
                            to: "/dispatch/new",
                            search: {
                              quote: quoteId,
                              customer: quote.customer_id,
                              type: "material",
                              ...(linkedSo.data ? { so: linkedSo.data.id } : {}),
                            },
                          })
                        }
                        title="Create subsequent delivery challan for remaining materials or sealers"
                      >
                        <Plus className="mr-1 h-3.5 w-3.5 text-amber-600" />
                        <span>Delivery Challan</span>
                      </Button>
                    )}

                    <Button
                      size="sm"
                      className={
                        primaryDispatch
                          ? "bg-emerald-700 hover:bg-emerald-800 text-white shadow-xs font-semibold"
                          : "hidden sm:inline-flex border-emerald-600/40 text-emerald-700 hover:bg-emerald-50 dark:hover:bg-emerald-950/40 font-medium shadow-xs"
                      }
                      variant={primaryDispatch ? "default" : "outline"}
                      onClick={() =>
                        nav({
                          to: "/dispatch/new",
                          search: {
                            quote: quoteId,
                            customer: quote.customer_id,
                            type: "work_completion",
                            ...(linkedSo.data ? { so: linkedSo.data.id } : {}),
                          },
                        })
                      }
                      title="Create Work Completion Challan (with customer verification and feedback request)"
                    >
                      <CheckCircle2
                        className={cn(
                          "mr-1.5 h-4 w-4",
                          primaryDispatch ? "text-emerald-200" : "text-emerald-600",
                        )}
                      />
                      <span className="hidden sm:inline">Work Completion Challan</span>
                      <span className="sm:hidden">Completion</span>
                    </Button>
                  </>
                )}

                {/* Secondary buttons visible inline on md+ screens, accessible in ⋮ on mobile */}
                <Button
                  size="sm"
                  variant="outline"
                  className={cn(
                    "hidden md:inline-flex font-medium shadow-xs",
                    assignment.isAssigned
                      ? assignment.fulfilmentType === "in_stock"
                        ? "border-emerald-300 text-emerald-800 bg-emerald-50/60 hover:bg-emerald-100 dark:border-emerald-700/60 dark:text-emerald-300"
                        : "border-cyan-300 text-cyan-800 bg-cyan-50/60 hover:bg-cyan-100 dark:border-cyan-700/60 dark:text-cyan-300"
                      : "border-slate-300 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300",
                  )}
                  onClick={() => setAssignVendorOpen(true)}
                  title="Assign order fulfilment to Live Stock on-hand or Outsource to Vendor"
                >
                  {isJobworkQuote && (
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-800 border border-emerald-300 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800">
                      Quote for Jobwork · Client Slabs
                    </span>
                  )}
                  {assignment.fulfilmentType === "in_stock" ? (
                    <>
                      <Boxes className="mr-1.5 h-4 w-4 text-emerald-600" />
                      Live Stock (Yard)
                    </>
                  ) : assignment.isAssigned ? (
                    <>
                      <Building2 className="mr-1.5 h-4 w-4 text-cyan-600" />
                      {assignment.vendorName}
                    </>
                  ) : (
                    <>
                      <Boxes className="mr-1.5 h-4 w-4 text-emerald-600" />
                      Assign Live Stock / Partner
                    </>
                  )}
                </Button>

                <Button
                  size="sm"
                  variant="outline"
                  className="hidden sm:inline-flex text-[#015474] hover:bg-[#e0f1f5] border-[#c9d1d4] font-semibold shadow-xs"
                  onClick={() => setAskUpdateOpen(true)}
                  title="Ask for status update via WhatsApp with quotation details & negotiation options"
                >
                  <MessageCircle className="mr-1.5 h-4 w-4 text-[#006788]" />
                  Ask for Update
                </Button>

                <Button
                  size="sm"
                  variant="outline"
                  className={cn(
                    "hidden sm:inline-flex font-semibold shadow-xs",
                    discountAmount > 0
                      ? "text-[#015474] bg-[#e0f1f5] border-[#c9d1d4] hover:bg-[#e0f1f5]/80"
                      : "text-slate-700 hover:bg-slate-100 border-slate-300 dark:border-slate-700 dark:text-slate-300",
                  )}
                  onClick={() => setDiscountDialogOpen(true)}
                  title="Apply or adjust negotiated lumpsum discount"
                >
                  <Tag className="mr-1.5 h-4 w-4 text-[#006788]" />
                  {discountAmount > 0 ? `Discount: -${formatInr(discountAmount)}` : "Discount"}
                </Button>

                <Button
                  size="sm"
                  className="hidden lg:inline-flex bg-[#006788] hover:bg-[#00597b] text-white font-medium shadow-xs"
                  onClick={() => setRfqOpen(true)}
                  title="Send WhatsApp RFQ to category partners with product images & assign order"
                >
                  <MessageCircle className="mr-1.5 h-4 w-4" />
                  WhatsApp RFQ
                </Button>

                {isAccepted && (
                  <Button
                    size="sm"
                    variant="outline"
                    className="hidden lg:inline-flex"
                    onClick={() => reviseMut.mutate()}
                    disabled={reviseMut.isPending}
                  >
                    {reviseMut.isPending ? (
                      <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
                    ) : (
                      <Copy className="mr-1.5 h-4 w-4" />
                    )}
                    Revision
                  </Button>
                )}

                <Button
                  size="sm"
                  variant="outline"
                  className="hidden md:inline-flex"
                  onClick={() => soMut.mutate()}
                  disabled={soMut.isPending}
                  title={
                    linkedSo.data
                      ? `Already linked to ${linkedSo.data.so_no}`
                      : "Create a sales order from this quote"
                  }
                >
                  {soMut.isPending ? (
                    <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />
                  ) : (
                    <ShoppingCart className="mr-1.5 h-4 w-4" />
                  )}
                  {linkedSo.data ? "Sales Order" : "Convert to SO"}
                </Button>

                {saleMode !== "cash" && (
                  <Button
                    size="sm"
                    className={cn(
                      "hidden md:inline-flex font-medium shadow-xs",
                      primaryDispatch
                        ? "bg-emerald-600 hover:bg-emerald-700 text-white"
                        : "border-slate-300 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300",
                    )}
                    variant={primaryDispatch ? "default" : "outline"}
                    onClick={() => convertMut.mutate()}
                    disabled={!canConvert || convertMut.isPending}
                    title={
                      primaryDispatch
                        ? `Generate Tax Invoice for Challan ${primaryDispatch.dispatch_no}`
                        : "Generate Tax Invoice (Delivery challan recommended first)"
                    }
                  >
                    {convertMut.isPending && <Loader2 className="mr-1.5 h-4 w-4 animate-spin" />}
                    <ArrowRightCircle className="mr-1.5 h-4 w-4" />
                    {primaryDispatch ? "Convert to Invoice" : "Convert to Invoice"}
                  </Button>
                )}

                <DocumentToolbar entity="quote" entityId={quoteId} />
              </>
            }
            overflow={[
              ...(!isAccepted
                ? [
                    {
                      label: "Approve Quote",
                      icon: <Check className="h-4 w-4 text-[#006788]" />,
                      onSelect: () => statusMut.mutate("accepted"),
                    },
                  ]
                : []),
              ...(quote.status !== "rejected"
                ? [
                    {
                      label: "Decline Quote",
                      icon: <X className="h-4 w-4 text-rose-600" />,
                      onSelect: () => statusMut.mutate("rejected"),
                    },
                  ]
                : [
                    {
                      label: "Reopen (Mark as Sent)",
                      icon: <RefreshCw className="h-4 w-4 text-[#006788]" />,
                      onSelect: () => statusMut.mutate("sent"),
                    },
                  ]),
              {
                label: assignment.isAssigned
                  ? `Partner: ${assignment.vendorName}`
                  : "Assign Live Stock / Partner",
                icon: <Boxes className="h-4 w-4 text-emerald-600" />,
                onSelect: () => setAssignVendorOpen(true),
              },
              {
                label: "Ask for Update (WhatsApp)",
                icon: <MessageCircle className="h-4 w-4 text-emerald-600" />,
                onSelect: () => setAskUpdateOpen(true),
              },
              {
                label:
                  discountAmount > 0
                    ? `Edit Discount (-${formatInr(discountAmount)})`
                    : "Add Negotiated Discount",
                icon: <Tag className="h-4 w-4 text-emerald-600" />,
                onSelect: () => setDiscountDialogOpen(true),
              },
              {
                label: "WhatsApp RFQ to Partners",
                icon: <MessageCircle className="h-4 w-4 text-emerald-600" />,
                onSelect: () => setRfqOpen(true),
              },
              {
                label: linkedSo.data ? "Open sales order" : "Convert to Sales Order",
                icon: <ShoppingCart className="h-4 w-4" />,
                onSelect: () => soMut.mutate(),
              },
              ...(saleMode !== "cash" && canConvert
                ? [
                    {
                      label: "Convert to invoice",
                      icon: <ArrowRightCircle className="h-4 w-4 text-primary" />,
                      onSelect: () => convertMut.mutate(),
                    },
                  ]
                : []),
              ...(isAccepted
                ? [
                    ...(primaryDispatch
                      ? [
                          {
                            label: `View Challan #${primaryDispatch.dispatch_no}`,
                            icon: <Truck className="h-4 w-4 text-primary" />,
                            onSelect: () =>
                              nav({ to: "/dispatch/$id", params: { id: primaryDispatch.id } }),
                          },
                        ]
                      : []),
                    {
                      label: primaryDispatch
                        ? "New Delivery Challan (Materials / Sealers)"
                        : saleMode === "cash"
                          ? "Issue Delivery Challan"
                          : "Delivery Challan",
                      icon: <Truck className="h-4 w-4 text-amber-600" />,
                      onSelect: () =>
                        nav({
                          to: "/dispatch/new",
                          search: {
                            quote: quoteId,
                            customer: quote.customer_id,
                            type: "material",
                            ...(linkedSo.data ? { so: linkedSo.data.id } : {}),
                          },
                        }),
                    },
                    {
                      label: "New Work Completion Challan",
                      icon: <CheckCircle2 className="h-4 w-4 text-emerald-600" />,
                      onSelect: () =>
                        nav({
                          to: "/dispatch/new",
                          search: {
                            quote: quoteId,
                            customer: quote.customer_id,
                            type: "work_completion",
                            ...(linkedSo.data ? { so: linkedSo.data.id } : {}),
                          },
                        }),
                    },
                    {
                      label: "Create revision",
                      icon: <Copy className="h-4 w-4" />,
                      onSelect: () => reviseMut.mutate(),
                    },
                  ]
                : []),
              {
                label: "Share link",
                icon: <Share2 className="h-4 w-4" />,
                onSelect: async () => {
                  await navigator.clipboard.writeText(window.location.href);
                  toast.success("Quote link copied to clipboard");
                },
                separatorBefore: true,
              },
              {
                label: "Documents",
                icon: <FolderOpen className="h-4 w-4" />,
                onSelect: () =>
                  document
                    .getElementById("quote-documents")
                    ?.scrollIntoView({ behavior: "smooth", block: "start" }),
              },
              {
                label: "Timeline",
                icon: <History className="h-4 w-4" />,
                onSelect: () =>
                  document
                    .getElementById("quote-timeline")
                    ?.scrollIntoView({ behavior: "smooth", block: "start" }),
              },
              ...(canReassign
                ? [
                    {
                      label: "Change customer",
                      icon: <UserCheck className="h-4 w-4" />,
                      onSelect: () => setReassignOpen(true),
                      separatorBefore: true,
                    },
                    {
                      label: "Transfer ownership (wizard)",
                      icon: <UserCheck className="h-4 w-4" />,
                      onSelect: () => setTransferOpen(true),
                    },
                  ]
                : []),
              {
                label: "Delete quote",
                icon: <Trash2 className="h-4 w-4" />,
                onSelect: () => setConfirmDel(true),
                destructive: true,
                separatorBefore: true,
              },
            ]}
          />
        }
      />

      <EntityInsightPanel entityType="quote" entityId={quoteId} />

      <GuidedNextStep
        entity="quote"
        entityId={quoteId}
        ctx={{ customer_id: quote.customer_id, project_id: quote.project_id, quote_id: quoteId }}
      />

      {/* Material Discrepancy Alert Banner */}
      {varianceReport?.hasVariance && primaryDispatch && (
        <div className="mb-4 rounded-xl border border-rose-300 bg-rose-50/80 p-4 text-xs text-rose-950 shadow-xs red-flag-card">
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="h-5 w-5 text-rose-600 shrink-0 mt-0.5" />
            <div className="space-y-1.5 flex-1">
              <div className="font-bold text-sm flex items-center justify-between flex-wrap gap-2">
                <span>Delivery Challan Product Discrepancy Flagged</span>
                <Link
                  to="/dispatch/$id"
                  params={{ id: primaryDispatch.id }}
                  className="font-mono font-semibold text-rose-800 hover:underline text-xs flex items-center gap-1"
                >
                  <Truck className="h-3.5 w-3.5 text-rose-600" />
                  View Challan #{primaryDispatch.dispatch_no} →
                </Link>
              </div>
              <p className="text-rose-900/80">
                The line items dispatched on Delivery Challan{" "}
                <strong>{primaryDispatch.dispatch_no}</strong> differ from this Quotation
                specification ({varianceReport.summaryText}). Super admins have been flagged on the
                dashboard.
              </p>
              <div className="space-y-1 pt-1">
                {varianceReport.variances.map((v: ProductVarianceItem, i: number) => (
                  <div key={i} className="flex items-center gap-1.5 font-medium">
                    <span className="h-1.5 w-1.5 rounded-full bg-rose-600 shrink-0" />
                    <span>{v.message}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      <div className="grid gap-4 md:grid-cols-3">
        <div className="space-y-4 md:col-span-2">
          {/* Wall & Floor Specifications Summary Card if quote has wall_estimate with surfaces (or mural wall) */}
          {quote.wall_estimate &&
            typeof quote.wall_estimate === "object" &&
            (() => {
              const we = quote.wall_estimate as Record<string, unknown>;
              type SurfaceItem = {
                id: string;
                name: string;
                surfaceType?: "wall" | "floor";
                height: number;
                length: number;
                unit: string;
                sqft: number;
              };
              const explicitWalls = Array.isArray(we.walls) ? (we.walls as SurfaceItem[]) : [];
              const singularWall =
                explicitWalls.length === 0 && we.wall && typeof we.wall === "object"
                  ? (we.wall as { height?: number; length?: number; sqft?: number })
                  : null;
              const surfacesList: SurfaceItem[] =
                explicitWalls.length > 0
                  ? explicitWalls
                  : singularWall && Number(singularWall.sqft || 0) > 0
                    ? [
                        {
                          id: "mural-wall-1",
                          name: "Mural Wall 1",
                          surfaceType: "wall",
                          height: Number(singularWall.height || 0),
                          length: Number(singularWall.length || 0),
                          unit: typeof we.unit === "string" ? we.unit : "ft",
                          sqft: Number(singularWall.sqft || 0),
                        },
                      ]
                    : [];
              if (surfacesList.length === 0) return null;

              const floorCount = surfacesList.filter(
                (w) => w.surfaceType === "floor" || w.name.toLowerCase().includes("floor"),
              ).length;
              const wallCount = surfacesList.length - floorCount;

              return (
                <Card className="shadow-1 border-teal-200/80 bg-teal-50/20">
                  <CardHeader className="flex flex-row items-center justify-between space-y-0 py-3 px-4 bg-teal-50/50 border-b border-teal-100">
                    <div className="flex items-center gap-2 flex-wrap">
                      <Layers className="h-4 w-4 text-teal-800" />
                      <CardTitle className="text-xs sm:text-sm font-semibold text-teal-950">
                        Wall & Floor Specifications &amp; Dimensions
                      </CardTitle>
                      <Badge
                        variant="outline"
                        className="text-[10px] border-teal-200 bg-white text-teal-900"
                      >
                        {floorCount > 0 && wallCount > 0
                          ? `${wallCount} Walls · ${floorCount} Floors`
                          : floorCount > 0
                            ? `${floorCount} ${floorCount === 1 ? "Floor" : "Floors"}`
                            : `${wallCount} ${wallCount === 1 ? "Wall" : "Walls"}`}
                      </Badge>
                    </div>
                    <Button
                      size="sm"
                      variant="outline"
                      className="h-7 text-[11px] border-teal-300 text-teal-900 bg-white hover:bg-teal-50"
                      onClick={() => nav({ to: "/quotes/$quoteId/edit", params: { quoteId } })}
                    >
                      <Pencil className="mr-1 h-3 w-3" /> Edit surfaces
                    </Button>
                  </CardHeader>
                  <CardContent className="p-3 sm:p-4">
                    <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2.5">
                      {surfacesList.map((w, idx) => {
                        const isFloor =
                          w.surfaceType === "floor" || w.name.toLowerCase().includes("floor");
                        return (
                          <div
                            key={w.id || idx}
                            className={cn(
                              "rounded-md border p-2.5 shadow-2xs",
                              isFloor ? "border-sky-200 bg-sky-50/30" : "border-teal-100 bg-white",
                            )}
                          >
                            <div className="flex items-center justify-between pb-1 mb-1.5 border-b border-slate-100">
                              <span className="font-semibold text-xs text-slate-800 flex items-center gap-1.5 truncate">
                                <span>{isFloor ? "🏠" : "🧱"}</span>
                                <span className="truncate">{w.name}</span>
                              </span>
                              <div className="flex items-center gap-1 shrink-0">
                                <span
                                  className={cn(
                                    "text-[9px] font-bold px-1.5 py-0.5 rounded uppercase tracking-wider",
                                    isFloor
                                      ? "bg-sky-100 text-sky-800 border border-sky-200"
                                      : "bg-teal-50 text-teal-800 border border-teal-200",
                                  )}
                                >
                                  {isFloor ? "Floor" : "Wall"}
                                </span>
                                <span className="text-[10px] font-bold text-teal-700 bg-teal-50 px-1.5 py-0.5 rounded">
                                  {Number(w.sqft).toFixed(1)} sq.ft
                                </span>
                              </div>
                            </div>
                            <div className="text-[11px] text-muted-foreground flex items-center justify-between">
                              <span>Dimensions:</span>
                              <span className="font-medium text-slate-700">
                                {isFloor
                                  ? `${w.length} × ${w.height} ${w.unit} (L × W)`
                                  : `${w.height} × ${w.length} ${w.unit} (H × L)`}
                              </span>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </CardContent>
                </Card>
              );
            })()}

          <Card className="shadow-1">
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-3">
              <CardTitle className="text-sm">Line items</CardTitle>
              <Button
                size="sm"
                variant="outline"
                className="h-8 text-xs"
                onClick={() => nav({ to: "/quotes/$quoteId/edit", params: { quoteId } })}
              >
                <Pencil className="mr-1.5 h-3.5 w-3.5" /> Edit items
              </Button>
            </CardHeader>
            <CardContent className="p-3 sm:p-6">
              {/* Mobile Responsive Line Items Card View (< sm) */}
              <div className="sm:hidden space-y-3">
                {(items.data ?? []).map((it) => {
                  const img = getLineItemImage(it, quoteImages.data ?? new Map());
                  const multiImgs = getLineItemImages(it, quoteImages.data ?? new Map());
                  const linePreTax = Number(it.quantity ?? 0) * Number(it.unit_price ?? 0);
                  const itemNotes = (it as { notes?: string | null }).notes;
                  return (
                    <div
                      key={it.id}
                      className="rounded-lg border border-border bg-card p-3 shadow-2xs space-y-2.5"
                    >
                      <div className="flex items-start gap-3">
                        {uploadingRowId === it.id ? (
                          <div className="flex h-16 w-16 shrink-0 flex-col items-center justify-center rounded-lg border border-primary/30 bg-primary/5 text-primary">
                            <Loader2 className="h-5 w-5 animate-spin" />
                            <span className="text-[9px] mt-1 font-medium">Saving…</span>
                          </div>
                        ) : img ? (
                          <div className="flex flex-col items-center gap-1 shrink-0">
                            <div className="group relative h-16 w-16 overflow-hidden rounded-lg border border-border bg-muted/40 shadow-xs cursor-pointer">
                              <img
                                src={img}
                                alt={it.description}
                                className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-110"
                                onClick={() => setPreviewImage({ url: img, title: it.description })}
                              />
                              <button
                                type="button"
                                onClick={() => setPreviewImage({ url: img, title: it.description })}
                                className="absolute inset-0 flex items-center justify-center bg-black/35 text-white opacity-0 group-hover:opacity-100 transition-opacity"
                              >
                                <Eye className="h-4 w-4" />
                              </button>
                              {multiImgs.length > 1 && (
                                <span className="absolute bottom-1 right-1 bg-black/75 text-white text-[9px] font-mono px-1 rounded">
                                  +{multiImgs.length - 1}
                                </span>
                              )}
                            </div>
                            <div className="flex items-center gap-1.5">
                              <label
                                className="cursor-pointer text-[10px] text-primary hover:underline flex items-center gap-0.5"
                                title="Add another photo"
                              >
                                <ImagePlus className="h-2.5 w-2.5" />
                                <span>+Add</span>
                                <input
                                  type="file"
                                  multiple
                                  accept="image/*"
                                  className="hidden"
                                  onChange={(e) => {
                                    if (e.target.files?.length) {
                                      handleImageUpload(it.id, Array.from(e.target.files));
                                    }
                                    e.target.value = "";
                                  }}
                                />
                              </label>
                              <span className="text-muted-foreground/40 text-[9px]">·</span>
                              <button
                                type="button"
                                onClick={() => handleRemovePhoto(it.id, it.description)}
                                className="text-[10px] text-rose-500 hover:underline"
                                title="Remove photo"
                              >
                                Del
                              </button>
                            </div>
                          </div>
                        ) : (
                          <label
                            className="group flex h-16 w-16 shrink-0 flex-col cursor-pointer items-center justify-center rounded-lg border border-dashed border-primary/40 bg-muted/20 hover:bg-primary/5 hover:border-primary transition p-1 text-center"
                            title="Click to upload product photo(s)"
                          >
                            <ImagePlus className="h-4 w-4 text-muted-foreground group-hover:text-primary transition-colors" />
                            <span className="text-[9.5px] font-medium text-muted-foreground group-hover:text-primary transition-colors mt-0.5 leading-tight">
                              + Photo
                            </span>
                            <input
                              type="file"
                              multiple
                              accept="image/*"
                              className="hidden"
                              onChange={(e) => {
                                if (e.target.files?.length) {
                                  handleImageUpload(it.id, Array.from(e.target.files));
                                }
                                e.target.value = "";
                              }}
                            />
                          </label>
                        )}
                        <div className="min-w-0 flex-1">
                          <h4 className="font-semibold text-xs sm:text-sm text-foreground leading-snug">
                            {autoTranslate(it.description, currentLang)}
                          </h4>
                          {itemNotes && (
                            <p className="text-[11px] text-muted-foreground mt-0.5 line-clamp-2">
                              {autoTranslate(itemNotes, currentLang)}
                            </p>
                          )}
                          <div className="flex flex-wrap items-center gap-1.5 mt-1">
                            {saleMode !== "cash" &&
                              (it as unknown as { hsn_sac?: string | null }).hsn_sac && (
                                <span className="font-mono text-[10px] text-muted-foreground bg-muted/60 px-1.5 py-0.5 rounded">
                                  HSN: {(it as unknown as { hsn_sac?: string | null }).hsn_sac}
                                </span>
                              )}
                            {it.unit && (
                              <span className="text-[10px] text-muted-foreground bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 rounded">
                                {t("quotes.unit", "Unit")}: {autoTranslate(it.unit, currentLang)}
                              </span>
                            )}
                            {img && (
                              <span className="inline-flex items-center gap-0.5 text-[10px] text-primary">
                                {t("quotes.photo", "Photo")}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      {/* Financial Numbers Bar */}
                      <div className="grid grid-cols-3 gap-2 bg-muted/30 p-2 rounded-md text-xs border border-border/60">
                        <div>
                          <span className="text-[10px] uppercase text-muted-foreground block font-medium">
                            {t("quotes.qty", "Qty")}
                          </span>
                          <span className="font-semibold text-foreground">
                            {it.quantity} {it.unit ? autoTranslate(it.unit, currentLang) : ""}
                          </span>
                        </div>
                        <div>
                          <span className="text-[10px] uppercase text-muted-foreground block font-medium">
                            {t("quotes.rate", "Rate")}
                          </span>
                          <span className="font-semibold text-foreground">
                            {formatInr(it.unit_price)}
                          </span>
                        </div>
                        <div className="text-right">
                          <span className="text-[10px] uppercase text-muted-foreground block font-medium">
                            {t("quotes.amount", "Amount")}{" "}
                            {saleMode !== "cash" && it.tax_pct ? `(${it.tax_pct}% GST)` : ""}
                          </span>
                          <span className="font-bold text-primary">{formatInr(linePreTax)}</span>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Desktop / Tablet Table View (>= sm) */}
              <div className="hidden sm:block">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="w-20 text-center">
                        {t("quotes.photo", "Photo")}
                      </TableHead>
                      <TableHead>{t("quotes.description", "Description")}</TableHead>
                      {saleMode !== "cash" && <TableHead>{t("quotes.hsn", "HSN")}</TableHead>}
                      <TableHead className="text-right">{t("quotes.qty", "Qty")}</TableHead>
                      <TableHead>{t("quotes.unit", "Unit")}</TableHead>
                      <TableHead className="text-right">{t("quotes.rate", "Rate")}</TableHead>
                      {saleMode !== "cash" && (
                        <TableHead className="text-right">{t("quotes.taxPct", "Tax %")}</TableHead>
                      )}
                      <TableHead className="text-right">{t("quotes.amount", "Amount")}</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {(items.data ?? []).map((it) => {
                      const img = getLineItemImage(it, quoteImages.data ?? new Map());
                      const multiImgs = getLineItemImages(it, quoteImages.data ?? new Map());
                      const linePreTax = Number(it.quantity ?? 0) * Number(it.unit_price ?? 0);
                      const itemNotes = (it as { notes?: string | null }).notes;
                      return (
                        <TableRow key={it.id}>
                          <TableCell className="p-2 text-center align-middle">
                            {uploadingRowId === it.id ? (
                              <div className="inline-flex flex-col h-16 w-16 items-center justify-center rounded-lg border border-primary/30 bg-primary/5 text-primary">
                                <Loader2 className="h-5 w-5 animate-spin" />
                                <span className="text-[9px] mt-1 font-medium">Saving…</span>
                              </div>
                            ) : img ? (
                              <div className="inline-flex flex-col items-center gap-1">
                                <div className="group relative inline-block h-16 w-16 overflow-hidden rounded-lg border border-border bg-muted/40 shadow-xs hover:border-primary transition">
                                  <img
                                    src={img}
                                    alt={it.description}
                                    className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-110 cursor-pointer"
                                    onClick={() =>
                                      setPreviewImage({ url: img, title: it.description })
                                    }
                                  />
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setPreviewImage({ url: img, title: it.description })
                                    }
                                    className="absolute inset-0 flex items-center justify-center bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity text-white cursor-pointer"
                                    title="Click to view full photo"
                                  >
                                    <Eye className="h-4 w-4" />
                                  </button>
                                  {multiImgs.length > 1 && (
                                    <span className="absolute bottom-0.5 right-0.5 bg-black/75 text-white text-[9px] font-mono px-1 rounded">
                                      +{multiImgs.length - 1}
                                    </span>
                                  )}
                                </div>
                                <div className="flex items-center gap-1">
                                  <label
                                    className="cursor-pointer text-[10px] text-primary hover:underline flex items-center gap-0.5"
                                    title="Add another photo"
                                  >
                                    <ImagePlus className="h-2.5 w-2.5" />
                                    <span>Add</span>
                                    <input
                                      type="file"
                                      multiple
                                      accept="image/*"
                                      className="hidden"
                                      onChange={(e) => {
                                        if (e.target.files?.length) {
                                          handleImageUpload(it.id, Array.from(e.target.files));
                                        }
                                        e.target.value = "";
                                      }}
                                    />
                                  </label>
                                  <span className="text-muted-foreground/40 text-[9px]">·</span>
                                  <button
                                    type="button"
                                    onClick={() => handleRemovePhoto(it.id, it.description)}
                                    className="text-[10px] text-rose-500 hover:underline"
                                    title="Remove photo"
                                  >
                                    Delete
                                  </button>
                                </div>
                              </div>
                            ) : (
                              <label
                                className="group inline-flex flex-col h-16 w-16 cursor-pointer items-center justify-center rounded-lg border border-dashed border-primary/40 bg-muted/20 hover:bg-primary/5 hover:border-primary transition p-1 text-center"
                                title="Click to upload product photo(s)"
                              >
                                <ImagePlus className="h-4 w-4 text-muted-foreground group-hover:text-primary transition-colors" />
                                <span className="text-[9.5px] font-medium text-muted-foreground group-hover:text-primary transition-colors mt-0.5 leading-tight">
                                  + Photo
                                </span>
                                <input
                                  type="file"
                                  multiple
                                  accept="image/*"
                                  className="hidden"
                                  onChange={(e) => {
                                    if (e.target.files?.length) {
                                      handleImageUpload(it.id, Array.from(e.target.files));
                                    }
                                    e.target.value = "";
                                  }}
                                />
                              </label>
                            )}
                          </TableCell>
                          <TableCell className="font-medium">
                            <div className="flex flex-col">
                              <span>{autoTranslate(it.description, currentLang)}</span>
                              {itemNotes && (
                                <span className="text-xs text-muted-foreground font-normal mt-0.5 whitespace-pre-wrap">
                                  {autoTranslate(itemNotes, currentLang)}
                                </span>
                              )}
                              {img && (
                                <span className="inline-flex items-center gap-1 text-[11px] font-normal text-primary/80">
                                  {t("quotes.visualAttached", "Visual attached")}
                                </span>
                              )}
                            </div>
                          </TableCell>
                          {saleMode !== "cash" && (
                            <TableCell className="font-mono text-xs text-muted-foreground">
                              {(it as unknown as { hsn_sac?: string | null }).hsn_sac || "—"}
                            </TableCell>
                          )}
                          <TableCell className="text-right">{it.quantity}</TableCell>
                          <TableCell>
                            {it.unit ? autoTranslate(it.unit, currentLang) : "—"}
                          </TableCell>
                          <TableCell className="text-right">{formatInr(it.unit_price)}</TableCell>
                          {saleMode !== "cash" && (
                            <TableCell className="text-right">{it.tax_pct}%</TableCell>
                          )}
                          <TableCell className="text-right">{formatInr(linePreTax)}</TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              </div>

              {/* Responsive Quote Totals Card */}
              <div className="mt-4 rounded-lg bg-muted/30 border border-border/70 p-3.5 space-y-2 text-xs sm:text-sm">
                <div className="flex justify-between items-center text-muted-foreground">
                  <span>{t("quotes.subtotal", "Subtotal")}:</span>
                  <span className="font-medium text-foreground">{formatInr(quote.subtotal)}</span>
                </div>
                {saleMode !== "cash" && (
                  <div className="flex justify-between items-center text-muted-foreground">
                    <span>{t("quotes.gstTax", "GST Tax")}:</span>
                    <span className="font-medium text-foreground">
                      {formatInr(quote.tax_amount)}
                    </span>
                  </div>
                )}
                {discountAmount > 0 ? (
                  <div className="flex justify-between items-center text-emerald-600 dark:text-emerald-400 font-semibold">
                    <span className="flex items-center gap-1.5">
                      <Tag className="h-3.5 w-3.5" />
                      {t("quotes.discount", "Discount")}:
                    </span>
                    <div className="flex items-center gap-2">
                      <span className="tabular-nums font-bold">- {formatInr(discountAmount)}</span>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="h-6 px-1.5 text-xs text-muted-foreground hover:text-foreground cursor-pointer"
                        onClick={() => setDiscountDialogOpen(true)}
                        title="Edit negotiated discount"
                      >
                        <Pencil className="h-3 w-3 mr-1" /> Edit
                      </Button>
                    </div>
                  </div>
                ) : (
                  <div className="flex justify-between items-center pt-0.5">
                    <button
                      type="button"
                      onClick={() => setDiscountDialogOpen(true)}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-600 hover:text-emerald-700 dark:text-emerald-400 dark:hover:text-emerald-300 hover:underline cursor-pointer"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      {t("quotes.addDiscount", "Add Negotiated Discount")}
                    </button>
                    <span className="text-[11px] text-muted-foreground/70">
                      Lumpsum amount reduction
                    </span>
                  </div>
                )}
                <div className="border-t border-border pt-2 flex justify-between items-center text-sm sm:text-base font-bold text-foreground">
                  <span>{t("quotes.totalQuotation", "Total Quotation")}:</span>
                  <span className="text-primary font-black">{formatInr(quote.total)}</span>
                </div>
                {saleMode === "hybrid" && (
                  <div className="text-xs text-[#015474] bg-[#e0f1f5] px-2.5 py-1.5 rounded-md border border-[#c9d1d4] mt-2">
                    <span className="font-semibold">Hybrid Deal Split:</span> Cash{" "}
                    {formatInr(hybridSplit.cashAmount ?? 0)} · Invoiced{" "}
                    {formatInr(hybridSplit.invoicedAmount ?? 0)}
                  </div>
                )}
              </div>

              {quoteImages.data && quoteImages.data.size > 0 && (
                <div className="mt-6 border-t border-border pt-4">
                  <div className="mb-3 flex items-center justify-between">
                    <h4 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                      <ImageIcon className="h-3.5 w-3.5 text-primary" /> Product Visuals & Material
                      Samples ({getQuoteGalleryImages(items.data ?? [], quoteImages.data).length})
                    </h4>
                  </div>
                  <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4">
                    {getQuoteGalleryImages(items.data ?? [], quoteImages.data).map((gImg) => (
                      <div
                        key={gImg.id}
                        onClick={() => setPreviewImage({ url: gImg.url, title: gImg.label })}
                        className="group relative cursor-pointer overflow-hidden rounded-lg border border-border bg-card shadow-xs transition hover:border-primary/50 hover:shadow-md"
                      >
                        <div className="aspect-square w-full overflow-hidden bg-muted/20">
                          <img
                            src={gImg.url}
                            alt={gImg.label}
                            className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                          />
                        </div>
                        <div className="p-2">
                          <p className="truncate text-xs font-medium text-foreground group-hover:text-primary">
                            {gImg.label}
                          </p>
                          <p className="text-[10px] text-muted-foreground">{gImg.source}</p>
                        </div>
                        <div className="absolute top-2 right-2 rounded-full bg-black/60 p-1 text-white opacity-0 transition group-hover:opacity-100">
                          <Eye className="h-3 w-3" />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </CardContent>
          </Card>

          {/* Terms & Conditions Card */}
          <Card className="shadow-1 border-border">
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-3">
              <div className="flex items-center gap-2">
                <ShieldCheck className="h-4 w-4 text-emerald-600" />
                <CardTitle className="text-sm">
                  {t("quotes.termsAndConditions", "Terms & Conditions")}
                </CardTitle>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Badge
                  variant="outline"
                  className="bg-[#e0f1f5] text-[#015474] border-[#c9d1d4] text-[10px] font-semibold"
                >
                  {t("quotes.hundredPercentAdvance", "100% Advance: 5% Discount")}
                </Badge>
                {Number(quote.total) > 0 && Number(quote.total) < ADVANCE_PAYMENT_THRESHOLD_INR && (
                  <Badge
                    variant="outline"
                    className="bg-[#e0f1f5] text-[#015474] border-[#c9d1d4] text-[10px]"
                  >
                    {t("quotes.under50kAdvance", "< ₹50k: 100% Mandatory Payment")}
                  </Badge>
                )}
                <Badge variant="outline" className="text-[10px]">
                  {detectedScope === "supply_and_installation"
                    ? t("quotes.supplyAndInstallation", "Supply + Installation")
                    : t("quotes.supplyOnly", "Supply Only")}
                </Badge>
                <Button
                  size="sm"
                  variant="outline"
                  className="h-7 text-xs"
                  onClick={openTermsDialog}
                >
                  <Pencil className="mr-1 h-3 w-3" /> {t("quotes.editTerms", "Edit Terms")}
                </Button>
              </div>
            </CardHeader>
            <CardContent className="p-4 pt-1">
              {isOfferActive ? (
                <div className="mb-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 rounded-md border border-dashed border-emerald-500/70 bg-emerald-50/60 dark:bg-emerald-950/20 px-3 py-2 text-xs text-emerald-900 dark:text-emerald-200">
                  <div className="flex items-center gap-2">
                    <Sparkles className="h-4 w-4 text-emerald-600 shrink-0" />
                    <div>
                      <span className="font-semibold">
                        {t("quotes.specialPaymentIncentive", "Special Payment Incentive:")}{" "}
                      </span>
                      <span>
                        {t(
                          "quotes.specialPaymentIncentiveText",
                          "Premake 100% payment to avail 5% discount + free certified Shree Yantra worth ₹14,999 on stone product orders > ₹1 Lakh*.",
                        )}
                      </span>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 self-end sm:self-auto shrink-0">
                    <Badge className="bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-[10px] uppercase">
                      {t("quotes.fivePercentOff", "5% Off")}
                    </Badge>
                    <Button
                      size="sm"
                      variant="outline"
                      className="h-6 px-2 text-[11px] text-destructive hover:bg-destructive/10 border-destructive/30 shrink-0 gap-1 cursor-pointer"
                      onClick={() => toggleOfferMut.mutate(false)}
                      disabled={toggleOfferMut.isPending}
                      title="Remove the 5% prepayment discount and Shree Yantra offer from this quotation and PDF"
                    >
                      <Trash2 className="h-3 w-3" />
                      {t("quotes.removeOffer", "Remove Offer")}
                    </Button>
                  </div>
                </div>
              ) : (
                <div className="mb-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 rounded-md border border-dashed border-border/80 bg-muted/30 px-3 py-2 text-xs text-muted-foreground">
                  <div className="flex items-center gap-2">
                    <Sparkles className="h-4 w-4 text-muted-foreground/60 shrink-0" />
                    <div>
                      <span className="font-semibold text-foreground">
                        {t("quotes.prepaymentOfferDisabled", "Prepayment Offer Removed:")}{" "}
                      </span>
                      <span>
                        {t(
                          "quotes.prepaymentOfferDisabledDesc",
                          "No 5% advance discount or Shree Yantra will be offered on this quotation or its PDF.",
                        )}
                      </span>
                    </div>
                  </div>
                  <Button
                    size="sm"
                    variant="outline"
                    className="h-6 px-2 text-[11px] text-emerald-700 dark:text-emerald-300 border-emerald-500/40 hover:bg-emerald-50 dark:hover:bg-emerald-950/30 shrink-0 gap-1 cursor-pointer"
                    onClick={() => toggleOfferMut.mutate(true)}
                    disabled={toggleOfferMut.isPending}
                    title="Add the 5% prepayment discount and Shree Yantra offer back to this quotation and PDF"
                  >
                    <Sparkles className="h-3 w-3" />
                    {t("quotes.enableOffer", "Add Offer Back")}
                  </Button>
                </div>
              )}

              {quote.terms && quote.terms.trim() ? (
                <div className="rounded-md border border-border/70 bg-muted/20 p-3 text-xs font-mono leading-relaxed whitespace-pre-line text-slate-800 dark:text-slate-200">
                  {autoTranslate(quote.terms, currentLang)}
                </div>
              ) : (
                <div className="rounded-md border border-dashed border-[#c9d1d4] bg-[#e0f1f5]/50 p-3 text-xs text-[#015474] flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2">
                  <div>
                    <span className="font-semibold">
                      {t("quotes.standardTermsActive", "Standard Terms Active:")}{" "}
                    </span>
                    <span>
                      {t(
                        "quotes.noCustomTermsDesc",
                        "No custom terms stored. The polished standard terms are dynamically attached to PDF exports and WhatsApp messages.",
                      )}
                    </span>
                  </div>
                  <Button
                    size="sm"
                    variant="outline"
                    className="h-7 text-xs shrink-0 bg-white dark:bg-slate-900"
                    onClick={openTermsDialog}
                  >
                    {t("quotes.affixCustomizeTerms", "Affix / Customize Terms")}
                  </Button>
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        <Card className="shadow-1">
          <CardHeader>
            <CardTitle className="text-sm">Status</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <Badge
              variant="outline"
              className={
                quote.status === "rejected"
                  ? "border-rose-200 bg-rose-50 text-rose-700 font-medium"
                  : quote.status === "accepted"
                    ? "border-[#006788]/30 bg-[#e0f1f5] text-[#015474] font-medium"
                    : "capitalize"
              }
            >
              {quote.status === "rejected" ? "Declined" : quote.status}
            </Badge>
            <div>
              <label className="text-xs font-medium text-muted-foreground">Change status</label>
              <Select
                value={quote.status}
                onValueChange={(v) => statusMut.mutate(v as QuoteStatus)}
              >
                <SelectTrigger className="mt-1">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="draft">Draft</SelectItem>
                  <SelectItem value="sent">Sent</SelectItem>
                  <SelectItem value="accepted">Accepted</SelectItem>
                  <SelectItem value="rejected">Declined</SelectItem>
                  <SelectItem value="expired">Expired</SelectItem>
                  <SelectItem value="cancelled">Cancelled</SelectItem>
                </SelectContent>
              </Select>
              {!canConvert && (
                <p className="mt-2 text-xs text-muted-foreground">
                  Mark as <span className="font-medium">Accepted</span> to{" "}
                  {saleMode === "cash" ? "issue delivery challans." : "convert into an invoice."}
                </p>
              )}
            </div>
            <div className="border-t border-border pt-3 space-y-2">
              <div className="flex items-center justify-between">
                <label className="text-xs font-medium text-muted-foreground">
                  Order Fulfilment
                </label>
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-6 px-1.5 text-xs text-primary hover:underline"
                  onClick={() => setAssignVendorOpen(true)}
                >
                  {assignment.isAssigned ? "Change Vendor" : "Assign Vendor"}
                </Button>
              </div>
              <div>
                {assignment.fulfilmentType === "stock_lifted" || assignment.isOrderCompleted ? (
                  <div className="rounded-md bg-emerald-50/80 border border-emerald-200/80 p-2.5 text-xs text-emerald-900 dark:bg-emerald-950/20 dark:border-emerald-900/40">
                    <p className="font-semibold flex items-center gap-1.5 text-emerald-950 dark:text-emerald-100">
                      <PackageCheck className="h-4 w-4 text-emerald-600" /> Material Lifted from
                      Stock
                    </p>
                    <p className="text-[11px] text-emerald-800 dark:text-emerald-300 mt-1">
                      Status:{" "}
                      <span className="font-medium">
                        {assignment.isOrderCompleted
                          ? "Order Completed · No RFQ Needed"
                          : "Lifted from Stock · No RFQ Needed"}
                      </span>
                    </p>
                    {assignment.stockLocation && (
                      <p className="text-[11px] text-emerald-700 dark:text-emerald-400 mt-0.5">
                        Location: <span className="font-medium">{assignment.stockLocation}</span>
                      </p>
                    )}
                  </div>
                ) : assignment.fulfilmentType === "in_stock" ? (
                  <div className="rounded-md bg-emerald-50/80 border border-emerald-200/80 p-2.5 text-xs text-emerald-950 dark:bg-emerald-950/20 dark:border-emerald-900/40">
                    <p className="font-semibold flex items-center gap-1.5 text-emerald-950 dark:text-emerald-100">
                      <Boxes className="h-4 w-4 text-emerald-600" /> Fulfilled from Live Stock
                      (In-House Yard)
                    </p>
                    <p className="text-[11px] text-emerald-800 dark:text-emerald-300 mt-1">
                      Godown / Yard:{" "}
                      <span className="font-medium">
                        {assignment.stockLocation || "Main Yard / Slab Storage"}
                      </span>
                    </p>
                  </div>
                ) : assignment.isAssigned ? (
                  <div className="rounded-md bg-cyan-50/80 border border-cyan-200/80 p-2.5 text-xs text-cyan-950 dark:bg-cyan-950/20 dark:border-cyan-900/40">
                    <p className="font-semibold flex items-center gap-1.5 text-cyan-950 dark:text-cyan-100">
                      <Building2 className="h-4 w-4 text-cyan-600" /> Vendor Assigned
                    </p>
                    <p className="text-[11px] text-cyan-800 dark:text-cyan-300 mt-0.5 font-medium">
                      {assignment.vendorName}
                    </p>
                    {assignment.promisedDeliveryDate && (
                      <p className="text-[10px] text-cyan-700 dark:text-cyan-400 mt-0.5">
                        Promised Delivery: {assignment.promisedDeliveryDate.slice(0, 10)}
                      </p>
                    )}
                  </div>
                ) : (
                  <Button
                    size="sm"
                    variant="outline"
                    className="w-full text-xs border-dashed text-slate-700 hover:text-slate-900 hover:bg-slate-50 justify-start"
                    onClick={() => setAssignVendorOpen(true)}
                  >
                    <Boxes className="mr-1.5 h-3.5 w-3.5 text-[#006788]" />+ Assign Vendor or Live
                    Stock
                  </Button>
                )}
              </div>
            </div>
            <div className="border-t border-border pt-3 space-y-2">
              <Button
                size="sm"
                className="w-full bg-[#006788] hover:bg-[#00597b] text-white font-medium shadow-xs"
                onClick={() => setAskUpdateOpen(true)}
              >
                <MessageCircle className="mr-1.5 h-4 w-4" />
                Ask for Update via WhatsApp
              </Button>
              <Button
                size="sm"
                variant="outline"
                className="w-full text-[#015474] hover:bg-[#e0f1f5] border-[#c9d1d4] font-medium"
                onClick={() => setRfqOpen(true)}
              >
                <MessageCircle className="mr-1.5 h-4 w-4 text-[#006788]" />
                WhatsApp RFQ to Vendors (Optional)
              </Button>
            </div>
            {quote.status === "sent" && (
              <div className="border-t border-border pt-3">
                <label className="text-xs font-medium text-muted-foreground">
                  Approval pending — follow up
                </label>
                <div className="mt-1.5">
                  <ScheduleFollowupPanel entityType="quote" entityId={quoteId} />
                </div>
              </div>
            )}
            {(sourceEstimate.data || linkedSo.data || quoteDispatches.length > 0) && (
              <div className="space-y-1.5 border-t border-border pt-3 text-xs">
                {sourceEstimate.data && (
                  <div className="text-muted-foreground">
                    Created from Estimate{" "}
                    <Link
                      to="/estimates/$estimateId"
                      params={{ estimateId: sourceEstimate.data.id }}
                      className="text-primary hover:underline"
                    >
                      {sourceEstimate.data.estimate_no}
                    </Link>
                  </div>
                )}
                {linkedSo.data && (
                  <div className="text-muted-foreground">
                    Converted to Sales Order{" "}
                    <Link
                      to="/sales-orders/$id"
                      params={{ id: linkedSo.data.id }}
                      className="text-primary hover:underline"
                    >
                      {linkedSo.data.so_no}
                    </Link>
                  </div>
                )}
                {quoteDispatches.length > 0 && (
                  <div className="text-muted-foreground flex items-center gap-1.5 flex-wrap">
                    <span>Delivery Challan:</span>
                    {quoteDispatches.map((d) => (
                      <Link
                        key={d.id}
                        to="/dispatch/$id"
                        params={{ id: d.id }}
                        className="font-mono font-semibold text-primary hover:underline inline-flex items-center gap-1"
                      >
                        <Truck className="h-3 w-3 text-muted-foreground" />
                        {d.dispatch_no}
                      </Link>
                    ))}
                  </div>
                )}
              </div>
            )}
            <div className="border-t border-border pt-3 text-xs text-muted-foreground">
              <div>Valid until: {quote.valid_until ?? "—"}</div>
              {quote.notes && <div className="mt-2 whitespace-pre-line">{quote.notes}</div>}
            </div>
          </CardContent>
        </Card>
      </div>

      <div className="mt-4 grid gap-4 md:grid-cols-3">
        <NotesPanel
          table="quotes"
          id={quoteId}
          value={quote.notes ?? null}
          invalidateKey={qk.quotes.byId(quoteId)}
        />
        <div id="quote-documents">
          <AttachmentsPanel entityType="quote" entityId={quoteId} />
        </div>
        <div id="quote-timeline">
          <TimelinePanel entityType="quote" entityId={quoteId} />
        </div>
      </div>

      <ConfirmDialog
        open={confirmDel}
        onOpenChange={setConfirmDel}
        title="Delete quote?"
        description={`${quote.quote_no} will be removed.`}
        busy={delMut.isPending}
        onConfirm={() => delMut.mutate()}
      />

      {/* Terms & Conditions Dialog */}
      <Dialog open={termsDialogOpen} onOpenChange={setTermsDialogOpen}>
        <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="text-base font-semibold flex items-center gap-2">
              <ShieldCheck className="h-5 w-5 text-emerald-600" />
              Edit Terms &amp; Conditions — {quote.quote_no}
            </DialogTitle>
          </DialogHeader>
          <div className="py-2">
            <QuoteTermsManager
              terms={editingTerms}
              onChangeTerms={setEditingTerms}
              includePrepaymentOffer={editingOffer}
              onChangeIncludePrepaymentOffer={setEditingOffer}
              isCashDeal={saleMode === "cash"}
              isWallMural={
                (quote.wall_estimate as Record<string, unknown> | null)?.scenario === "stone_mural"
              }
              dealScope={editingScope}
              onChangeDealScope={setEditingScope}
              totalAmount={Number(quote.total) || 0}
              clientProvidedSlab={detectClientProvidedSlabFromItems(
                items.data,
                quote.wall_estimate,
              )}
            />
          </div>
          <div className="flex justify-end gap-2 pt-3 border-t">
            <Button
              type="button"
              variant="ghost"
              onClick={() => setTermsDialogOpen(false)}
              disabled={updateTermsMut.isPending}
            >
              Cancel
            </Button>
            <Button
              type="button"
              onClick={() =>
                updateTermsMut.mutate({ newTerms: editingTerms, includeOffer: editingOffer })
              }
              disabled={updateTermsMut.isPending}
            >
              {updateTermsMut.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Save Terms
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      {canReassign && (
        <ReassignCustomerDialog
          open={reassignOpen}
          onOpenChange={setReassignOpen}
          quoteId={quoteId}
          quoteNo={quote.quote_no}
          currentCustomerId={quote.customer_id}
        />
      )}

      {canReassign && quote.customer_id && (
        <TransferOwnershipDialog
          open={transferOpen}
          onOpenChange={setTransferOpen}
          sourceType="quote"
          sourceId={quoteId}
          sourceLabel={quote.quote_no}
          fromCustomerId={quote.customer_id}
        />
      )}

      <AssignQuoteVendorDialog
        open={assignVendorOpen}
        onOpenChange={setAssignVendorOpen}
        quoteId={quoteId}
        quoteNo={quote.quote_no}
        currentFulfilmentType={assignment.fulfilmentType}
        currentStockLocation={assignment.stockLocation}
        currentVendorId={assignment.vendorId}
        currentVendorName={assignment.vendorName}
        currentPromisedDate={assignment.promisedDeliveryDate}
        onSuccess={() => {
          invalidateQuote(qc, quoteId);
        }}
      />

      <QuoteSendRfqDialog
        open={rfqOpen}
        onOpenChange={setRfqOpen}
        quoteId={quoteId}
        quoteNo={quote.quote_no}
        customerName={quote.customer?.name}
        items={(items.data ?? []).map((it) => ({
          id: it.id,
          product_id: it.product_id,
          product_name: it.description,
          description: it.description,
          notes: (it as { notes?: string | null }).notes || null,
          quantity: it.quantity,
          uom: it.unit,
        }))}
        enquiryId={quote.enquiry_id}
        projectId={quote.project_id}
        customerId={quote.customer_id}
      />

      <AskQuoteUpdateDialog
        open={askUpdateOpen}
        onOpenChange={setAskUpdateOpen}
        quote={quote}
        isJobwork={isJobworkQuote}
        onSuccess={() => {
          invalidateQuote(qc, quoteId);
        }}
      />

      <EditQuoteDiscountDialog
        open={discountDialogOpen}
        onOpenChange={setDiscountDialogOpen}
        quoteId={quoteId}
        quoteNo={quote.quote_no}
        subtotal={quote.subtotal}
        taxAmount={quote.tax_amount}
        currentDiscount={discountAmount}
        saleMode={saleMode}
      />

      <Dialog open={Boolean(previewImage)} onOpenChange={(open) => !open && setPreviewImage(null)}>
        <DialogContent className="max-w-3xl p-4">
          <DialogHeader>
            <DialogTitle className="truncate text-base font-semibold">
              {previewImage?.title || "Product Visual"}
            </DialogTitle>
          </DialogHeader>
          {previewImage?.url && (
            <div className="flex items-center justify-center overflow-hidden rounded-lg bg-black/5 p-2">
              <img
                src={previewImage.url}
                alt={previewImage.title}
                className="max-h-[75vh] w-auto max-w-full rounded-md object-contain shadow-md"
              />
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
