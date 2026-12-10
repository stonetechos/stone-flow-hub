import { useMemo, useState } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft,
  Pencil,
  FolderOpen,
  History,
  Calendar,
  Loader2,
  MessageSquare,
  CheckCircle2,
} from "lucide-react";
import { DetailActionBar } from "@/components/entity/DetailActionBar";
import { OrderTrackingWhatsappDialog } from "@/components/orders/OrderTrackingWhatsappDialog";
import { PageHeader } from "@/components/layout/PageHeader";
import { ErrorBlock, LoadingBlock } from "@/components/layout/States";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { DocumentToolbar } from "@/components/documents/DocumentToolbar";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { StatusPill } from "@/components/entity/StatusPill";
import { AttachmentsPanel, NotesPanel, TimelinePanel } from "@/components/entity/DetailPanels";
import { qk } from "@/lib/query-keys";
import { toUserMessage } from "@/lib/errors";
import { getDispatch, listDispatchItems, updateDispatch } from "@/lib/dispatch/api";
import { getQuoteItems, listQuotes, listAcceptedQuotesForDispatch } from "@/lib/quotes/api";
import { findBestQuoteForCustomer } from "@/lib/dispatch/matching";
import { mergeQuoteLists } from "@/lib/dispatch/quote-items";
import { invalidateDispatch } from "@/lib/query-invalidation";
import { formatInr } from "@/lib/format";
import { GuidedNextStep } from "@/components/guided-workflow/GuidedNextStep";
import { toast } from "sonner";

export const Route = createFileRoute("/_authenticated/dispatch/$id/")({
  ssr: false,
  component: DispatchDetailPage,
});

function DispatchDetailPage() {
  const { id } = Route.useParams();
  const nav = useNavigate();
  const qc = useQueryClient();
  const [editDateOpen, setEditDateOpen] = useState(false);
  const [newDate, setNewDate] = useState("");
  const [trackingWhatsappOpen, setTrackingWhatsappOpen] = useState(false);

  const query = useQuery({ queryKey: qk.dispatch.byId(id), queryFn: () => getDispatch(id) });
  const itemsQuery = useQuery({
    queryKey: qk.dispatch.items(id),
    queryFn: () => listDispatchItems(id),
  });
  const quotesList = useQuery({
    queryKey: qk.quotes.list(""),
    queryFn: () => listQuotes(""),
    staleTime: 60_000,
  });
  const approvedQuotesList = useQuery({
    queryKey: ["quotes", "accepted-for-dispatch"],
    queryFn: listAcceptedQuotesForDispatch,
    staleTime: 60_000,
  });
  const allQuotes = useMemo(
    () => mergeQuoteLists(quotesList.data, approvedQuotesList.data),
    [quotesList.data, approvedQuotesList.data],
  );

  const resolvedQuote = useMemo(() => {
    const r = query.data;
    if (!r || allQuotes.length === 0) return null;
    if (r.quote_id) {
      const exact = allQuotes.find((q) => q.id === r.quote_id);
      if (exact) return exact;
    }
    const byNotes = allQuotes.find(
      (q) => r.notes && (r.notes.includes(q.quote_no) || r.notes.includes(q.id)),
    );
    if (byNotes) return byNotes;
    if (r.customer_id) {
      return findBestQuoteForCustomer(r.customer_id, allQuotes, r.project_id);
    }
    return null;
  }, [query.data, allQuotes]);

  const fallbackQuoteItemsQuery = useQuery({
    queryKey: ["dispatch", "fallback-quote-items", resolvedQuote?.id ?? ""],
    queryFn: () => getQuoteItems(resolvedQuote!.id),
    enabled: !!resolvedQuote?.id,
  });

  const updateDateMut = useMutation({
    mutationFn: async (updatedDate: string) => {
      if (!query.data) return;
      const r = query.data;
      await updateDispatch(id, {
        sales_order_id: r.sales_order_id,
        customer_id: r.customer_id,
        project_id: r.project_id,
        status: r.status,
        dispatch_date: updatedDate,
        carrier: r.carrier,
        tracking_no: r.tracking_no,
        site_address: r.site_address,
        vehicle_no: r.vehicle_no,
        driver_name: r.driver_name,
        driver_phone: r.driver_phone,
        lr_no: r.lr_no,
        delivered_by: r.delivered_by,
        received_by: r.received_by,
        carting_charge: Number(r.carting_charge ?? 0),
        remarks: r.remarks,
        notes: r.notes,
      });
    },
    onSuccess: (_, updatedDate) => {
      toast.success(`Delivery date updated to ${updatedDate}`);
      invalidateDispatch(qc, id);
      setEditDateOpen(false);
    },
    onError: (e) => toast.error(toUserMessage(e)),
  });

  if (query.isLoading) return <LoadingBlock />;
  if (query.error)
    return <ErrorBlock message={toUserMessage(query.error)} onRetry={() => query.refetch()} />;
  if (!query.data) return <ErrorBlock message="Delivery challan not found." />;
  const r = query.data;
  const linkedQuote = resolvedQuote;
  const quoteTotal = linkedQuote ? Number(linkedQuote.total) : 0;
  const quoteItemsList = fallbackQuoteItemsQuery.data ?? [];
  const dispatchItemsList = itemsQuery.data ?? [];
  let dispatchedMaterialTotal = 0;
  if (dispatchItemsList.length > 0 && quoteItemsList.length > 0) {
    for (const di of dispatchItemsList) {
      const qty = Number(di.quantity) || 0;
      if (qty <= 0) continue;
      const normDesc = (di.description ?? "").trim().toLowerCase();
      const matchedQi =
        (di.product_id
          ? quoteItemsList.find((qi) => qi.product_id === di.product_id)
          : undefined) ||
        (normDesc
          ? quoteItemsList.find((qi) => (qi.description ?? "").trim().toLowerCase() === normDesc)
          : undefined);
      if (matchedQi) {
        dispatchedMaterialTotal += qty * (Number(matchedQi.unit_price) || 0);
      }
    }
  } else {
    dispatchedMaterialTotal = quoteTotal;
  }
  const cartingCharge = Number(r.carting_charge ?? 0);
  const quoteDiscount = linkedQuote
    ? Number((linkedQuote as { discount_total?: number | null }).discount_total ?? 0) ||
      Math.max(0, Number((linkedQuote as { subtotal?: number | null }).subtotal ?? 0) - quoteTotal)
    : 0;
  const quoteSubtotal = linkedQuote
    ? Number((linkedQuote as { subtotal?: number | null }).subtotal ?? 0) ||
      quoteTotal + quoteDiscount
    : 0;
  const appliedDiscount =
    quoteDiscount > 0 && quoteSubtotal > 0
      ? Math.round(dispatchedMaterialTotal * (quoteDiscount / quoteSubtotal))
      : 0;
  const netDispatchedMaterial = Math.max(0, dispatchedMaterialTotal - appliedDiscount);
  const totalAmount = netDispatchedMaterial + cartingCharge;

  return (
    <div>
      <div className="mb-2">
        <Button variant="ghost" size="sm" onClick={() => nav({ to: "/dispatch" })}>
          <ArrowLeft className="mr-2 h-4 w-4" /> Back
        </Button>
      </div>
      {(() => {
        const isWorkComp =
          Boolean(r.notes?.toLowerCase().includes("work completion")) ||
          Boolean(r.remarks?.toLowerCase().includes("work is finished"));
        return (
          <>
            <PageHeader
              eyebrow={
                isWorkComp ? (
                  <Badge className="bg-emerald-600 text-white hover:bg-emerald-700 text-xs font-semibold px-2.5 py-0.5 shadow-2xs">
                    Work Completion Challan
                  </Badge>
                ) : undefined
              }
              title={r.dispatch_no}
              subtitle={`${isWorkComp ? "Work completion challan" : "Delivery challan"} · ${r.dispatch_date}`}
              actions={
                <DetailActionBar
                  pin={{ entityType: "dispatch", entityId: id, label: r.dispatch_no }}
                  primary={
                    <>
                      <Button
                        size="sm"
                        onClick={() => nav({ to: "/dispatch/$id/edit", params: { id } })}
                      >
                        <Pencil className="mr-2 h-4 w-4" /> Edit
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        className="border-emerald-500/40 text-emerald-700 hover:bg-emerald-50 dark:text-emerald-400 dark:border-emerald-700/60 dark:hover:bg-emerald-950/30"
                        onClick={() => setTrackingWhatsappOpen(true)}
                        title="Send customer visual tracking link and AI status update via WhatsApp"
                      >
                        <MessageSquare className="mr-1.5 h-3.5 w-3.5 text-emerald-600 fill-current" />
                        WhatsApp Tracking
                      </Button>
                      <DocumentToolbar entity="delivery_challan" entityId={id} />
                    </>
                  }
                  overflow={[
                    {
                      label: "Documents",
                      icon: <FolderOpen className="h-4 w-4" />,
                      onSelect: () =>
                        document
                          .getElementById("dispatch-documents")
                          ?.scrollIntoView({ behavior: "smooth", block: "start" }),
                    },
                    {
                      label: "Timeline",
                      icon: <History className="h-4 w-4" />,
                      onSelect: () =>
                        document
                          .getElementById("dispatch-timeline")
                          ?.scrollIntoView({ behavior: "smooth", block: "start" }),
                    },
                  ]}
                />
              }
            />
            {isWorkComp && (
              <div className="mb-4 flex items-start gap-3 rounded-lg border border-emerald-500/40 bg-emerald-500/10 p-3.5 text-xs text-emerald-900 dark:text-emerald-200 shadow-2xs">
                <CheckCircle2 className="h-5 w-5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                <div className="space-y-1">
                  <div className="font-semibold text-sm">
                    Work Completion & Handover Verification
                  </div>
                  <p className="text-muted-foreground">
                    &ldquo;Work is finished from our end. We request you to kindly verify and if you
                    have any feedback regarding the same, do let us know.&rdquo;
                  </p>
                </div>
              </div>
            )}
          </>
        );
      })()}
      <GuidedNextStep
        entity="dispatch"
        entityId={id}
        ctx={{
          sales_order_id: r.sales_order_id,
          project_id: r.project_id,
          customer_id: r.customer_id,
        }}
      />
      <div className="grid gap-4 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          <Card>
            <CardHeader>
              <CardTitle className="text-sm">Overview</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-3 text-sm md:grid-cols-2">
              <Row label="Status">
                <StatusPill status={r.status} />
              </Row>
              <Row label="Total Amount">
                <div className="flex flex-col">
                  <span className="font-bold text-base font-mono text-emerald-600 dark:text-emerald-400">
                    {quotesList.isLoading || fallbackQuoteItemsQuery.isLoading
                      ? "Calculating…"
                      : formatInr(totalAmount)}
                  </span>
                  {linkedQuote ? (
                    <span className="text-[11px] text-muted-foreground">
                      Dispatched Material ({formatInr(dispatchedMaterialTotal)})
                      {appliedDiscount > 0 ? ` - Discount (${formatInr(appliedDiscount)})` : ""} +
                      Carting ({formatInr(cartingCharge)}) · Quote #{linkedQuote.quote_no}
                    </span>
                  ) : cartingCharge > 0 ? (
                    <span className="text-[11px] text-muted-foreground">
                      Carting: {formatInr(cartingCharge)}
                    </span>
                  ) : null}
                </div>
              </Row>
              <Row label="Delivery / Challan Date">
                <div className="flex items-center gap-2">
                  <span className="font-semibold text-foreground flex items-center gap-1.5 font-mono text-xs">
                    <Calendar className="h-3.5 w-3.5 text-primary" />
                    {r.dispatch_date || "—"}
                  </span>
                  <Button
                    size="sm"
                    variant="outline"
                    className="h-6 text-[11px] px-2 cursor-pointer text-slate-700 hover:text-primary"
                    onClick={() => {
                      setNewDate(r.dispatch_date || "");
                      setEditDateOpen(true);
                    }}
                    title="Change delivery date at any stage"
                  >
                    <Pencil className="mr-1 h-3 w-3" /> Change date
                  </Button>
                </div>
              </Row>
              <Row label="Sales order">{r.sales_order?.so_no ?? "—"}</Row>
              <Row label="Customer">{r.customer?.name ?? "—"}</Row>
              <Row label="Project">{r.project?.name ?? "—"}</Row>
              <Row label="Site address" className="md:col-span-2">
                {r.site_address ?? "—"}
              </Row>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-sm">Transport</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-3 text-sm md:grid-cols-2">
              <Row label="Vehicle no.">{r.vehicle_no ?? "—"}</Row>
              <Row label="LR / Consignment #">{r.lr_no ?? "—"}</Row>
              <Row label="Driver">{r.driver_name ?? "—"}</Row>
              <Row label="Driver phone">{r.driver_phone ?? "—"}</Row>
              <Row label="Carrier">{r.carrier ?? "—"}</Row>
              <Row label="Tracking #">{r.tracking_no ?? "—"}</Row>
              <Row label="Delivered by">{r.delivered_by ?? "—"}</Row>
              <Row label="Received by">{r.received_by ?? "—"}</Row>
              <Row label="Carting charge">{formatInr(r.carting_charge ?? 0)}</Row>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-sm">Material</CardTitle>
            </CardHeader>
            <CardContent className="p-0">
              {itemsQuery.isLoading ? (
                <p className="p-4 text-sm text-muted-foreground">Loading…</p>
              ) : (itemsQuery.data ?? []).length === 0 ? (
                (fallbackQuoteItemsQuery.data ?? []).length > 0 && linkedQuote ? (
                  <div className="divide-y">
                    <div className="flex flex-wrap items-center justify-between gap-2 bg-amber-50/70 dark:bg-amber-950/20 px-4 py-2.5 text-xs">
                      <span className="font-medium text-amber-900 dark:text-amber-200">
                        Showing items from linked Quotation #{linkedQuote.quote_no} (edit challan to
                        save/adjust delivered quantities):
                      </span>
                      <Button
                        size="sm"
                        variant="outline"
                        className="h-7 text-xs"
                        onClick={() => nav({ to: "/dispatch/$id/edit", params: { id } })}
                      >
                        <Pencil className="mr-1.5 h-3 w-3" /> Edit &amp; Save Items
                      </Button>
                    </div>
                    <div className="overflow-x-auto">
                      <table className="w-full text-sm">
                        <thead className="bg-muted/50 text-xs uppercase text-muted-foreground">
                          <tr>
                            <th className="px-3 py-2 text-left">#</th>
                            <th className="px-3 py-2 text-left">Item</th>
                            <th className="px-3 py-2 text-right">Qty</th>
                            <th className="px-3 py-2 text-left">Unit</th>
                          </tr>
                        </thead>
                        <tbody>
                          {(fallbackQuoteItemsQuery.data ?? []).map((it, idx) => (
                            <tr key={it.id} className="border-t">
                              <td className="px-3 py-2 align-top text-muted-foreground">
                                {idx + 1}
                              </td>
                              <td className="px-3 py-2 align-top">
                                <div className="font-medium">{it.description}</div>
                              </td>
                              <td className="px-3 py-2 text-right align-top font-medium">
                                {Number(it.quantity)}
                              </td>
                              <td className="px-3 py-2 align-top">{it.unit ?? "—"}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                ) : (
                  <p className="p-4 text-sm text-muted-foreground">
                    No line items recorded on this challan.
                  </p>
                )
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead className="bg-muted/50 text-xs uppercase text-muted-foreground">
                      <tr>
                        <th className="px-3 py-2 text-left">#</th>
                        <th className="px-3 py-2 text-left">Item</th>
                        <th className="px-3 py-2 text-right">Qty</th>
                        <th className="px-3 py-2 text-left">Unit</th>
                      </tr>
                    </thead>
                    <tbody>
                      {(itemsQuery.data ?? []).map((it, idx) => (
                        <tr key={it.id} className="border-t">
                          <td className="px-3 py-2 align-top text-muted-foreground">{idx + 1}</td>
                          <td className="px-3 py-2 align-top">
                            <div className="font-medium">{it.product_name ?? it.description}</div>
                            {it.product_name && it.description !== it.product_name && (
                              <div className="text-xs text-muted-foreground">{it.description}</div>
                            )}
                          </td>
                          <td className="px-3 py-2 text-right align-top font-medium">
                            {Number(it.quantity)}
                          </td>
                          <td className="px-3 py-2 align-top">{it.unit ?? "—"}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-sm">Remarks</CardTitle>
            </CardHeader>
            <CardContent className="text-sm whitespace-pre-wrap">
              {r.remarks?.trim() ? r.remarks : "—"}
            </CardContent>
          </Card>

          <NotesPanel
            table="dispatches"
            id={r.id}
            value={r.notes}
            invalidateKey={qk.dispatch.byId(r.id)}
          />
          <div id="dispatch-documents">
            <AttachmentsPanel entityType="dispatch" entityId={r.id} />
          </div>
        </div>
        <div className="space-y-4" id="dispatch-timeline">
          <TimelinePanel entityType="dispatch" entityId={r.id} />
        </div>
      </div>

      <Dialog open={editDateOpen} onOpenChange={setEditDateOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>Change Delivery Date</DialogTitle>
            <DialogDescription>
              Update the delivery date for challan{" "}
              <span className="font-semibold text-foreground font-mono">{r.dispatch_no}</span>. This
              can be updated at any stage.
            </DialogDescription>
          </DialogHeader>
          <div className="py-4 space-y-3">
            <label className="text-xs font-semibold text-slate-700 block">
              Delivery / Challan Date
            </label>
            <Input
              type="date"
              value={newDate}
              onChange={(e) => setNewDate(e.target.value)}
              className="w-full"
              required
            />
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setEditDateOpen(false)}
              disabled={updateDateMut.isPending}
            >
              Cancel
            </Button>
            <Button
              onClick={() => updateDateMut.mutate(newDate)}
              disabled={!newDate || updateDateMut.isPending}
            >
              {updateDateMut.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Save Delivery Date
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <OrderTrackingWhatsappDialog
        open={trackingWhatsappOpen}
        onOpenChange={setTrackingWhatsappOpen}
        orderNo={r.sales_order?.so_no || r.dispatch_no}
        customerName={r.customer?.name}
        customerPhone={r.customer?.primary_phone || r.customer?.whatsapp}
        orderDate={r.dispatch_date}
        deliveryDate={r.sales_order?.delivery_date || r.dispatch_date}
        status={r.status}
        dispatches={[
          {
            dispatch_no: r.dispatch_no,
            status: r.status,
            dispatch_date: r.dispatch_date,
            carrier: r.carrier,
            vehicle_no: r.vehicle_no,
          },
        ]}
        itemsSummary={(itemsQuery.data ?? []).map((it) => ({
          itemDescription: it.description || "Natural Stone Item",
          quantity: Number(it.quantity || 1),
          unit: it.unit || "sqft",
        }))}
      />
    </div>
  );
}

function Row({
  label,
  children,
  className,
}: {
  label: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={className}>
      <div className="text-xs text-muted-foreground">{label}</div>
      <div className="mt-0.5">{children}</div>
    </div>
  );
}
