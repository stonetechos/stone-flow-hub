import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState, useMemo } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Loader2, ArrowLeft, FileText } from "lucide-react";
import { toast } from "sonner";
import { PageHeader } from "@/components/layout/PageHeader";
import { ErrorBlock, LoadingBlock } from "@/components/layout/States";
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
import { Field } from "@/components/forms/Field";
import { FormLayout, FormSection, FormGrid, FormActions } from "@/components/forms/FormLayout";
import { qk } from "@/lib/query-keys";
import { toUserMessage } from "@/lib/errors";
import {
  getDispatch,
  getQuoteDeliveryStatus,
  listDispatchItems,
  replaceDispatchItems,
  updateDispatch,
} from "@/lib/dispatch/api";
import {
  DISPATCH_STATUSES,
  type DispatchCreateInput,
  type DispatchItemInput,
} from "@/lib/dispatch/schema";
import { listSalesOrdersForPicker } from "@/lib/sales-orders/api";
import { invalidateDispatch } from "@/lib/query-invalidation";
import { allowedNextDispatchStatuses } from "@/lib/status-transitions";
import { DispatchItemsEditor } from "@/components/dispatch/DispatchItemsEditor";
import { CartingAgencySelect } from "@/components/dispatch/CartingAgencySelect";

import {
  getQuote,
  getQuoteItems,
  listQuotes,
  listAcceptedQuotesForDispatch,
} from "@/lib/quotes/api";
import { findBestQuoteForCustomer } from "@/lib/dispatch/matching";
import { mapQuoteItemsToDispatchRows, mergeQuoteLists } from "@/lib/dispatch/quote-items";
import { formatInr } from "@/lib/format";
import { Badge } from "@/components/ui/badge";
import { EntityPicker } from "@/components/forms/EntityPicker";
import { dispatchSystemNotification } from "@/lib/notifications/systemNotifications.functions";
import { compareQuoteAndDispatchItems } from "@/lib/dispatch/variance";
import { recordConversion } from "@/lib/lineage/api";

export const Route = createFileRoute("/_authenticated/dispatch/$id/edit")({
  ssr: false,
  component: EditDispatchPage,
});

function EditDispatchPage() {
  const { id } = Route.useParams();
  const nav = useNavigate();
  const qc = useQueryClient();
  const query = useQuery({ queryKey: qk.dispatch.byId(id), queryFn: () => getDispatch(id) });
  const itemsQuery = useQuery({
    queryKey: qk.dispatch.items(id),
    queryFn: () => listDispatchItems(id),
  });
  const orders = useQuery({
    queryKey: qk.salesOrders.list("", ""),
    queryFn: listSalesOrdersForPicker,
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

  const [form, setForm] = useState<DispatchCreateInput | null>(null);
  const [items, setItems] = useState<DispatchItemInput[]>([]);
  const [selectedQuoteId, setSelectedQuoteId] = useState<string | null>(null);

  const customerQuotes = useMemo(() => {
    if (!form?.customer_id) return [];
    return allQuotes.filter((q) => q.customer_id === form.customer_id);
  }, [form?.customer_id, allQuotes]);

  const otherQuotes = useMemo(() => {
    if (!form?.customer_id) return allQuotes;
    return allQuotes.filter((q) => q.customer_id !== form.customer_id);
  }, [form?.customer_id, allQuotes]);

  useEffect(() => {
    if (query.data) {
      const r = query.data;
      setForm({
        sales_order_id: r.sales_order_id,
        customer_id: r.customer_id,
        project_id: r.project_id,
        status: r.status,
        dispatch_date: r.dispatch_date,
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
    }
  }, [query.data]);

  // Auto-detect linked quote from explicit quote_id, notes, or customer
  useEffect(() => {
    if (query.data && !selectedQuoteId) {
      if (query.data.quote_id) {
        setSelectedQuoteId(query.data.quote_id);
        return;
      }
      if (allQuotes.length > 0) {
        const notes = query.data.notes || "";
        const byNote = allQuotes.find((q) => notes.includes(q.quote_no) || notes.includes(q.id));
        if (byNote) {
          setSelectedQuoteId(byNote.id);
          return;
        }
        if (query.data.customer_id) {
          const best = findBestQuoteForCustomer(
            query.data.customer_id,
            allQuotes,
            query.data.project_id,
          );
          if (best) setSelectedQuoteId(best.id);
        }
      }
    }
  }, [allQuotes, query.data, selectedQuoteId]);

  const handleQuoteSelect = async (quoteId: string | null) => {
    setSelectedQuoteId(quoteId);
    if (!quoteId) return;
    try {
      const [quote, quoteItems, deliveryStatus] = await Promise.all([
        getQuote(quoteId),
        getQuoteItems(quoteId),
        getQuoteDeliveryStatus(quoteId, id).catch(() => null),
      ]);
      if (quote) {
        setForm((f) => {
          if (!f) return f;
          const cleanNotes = (f.notes ?? "")
            .replace(/\[Quote:[^\]]*\]/g, "")
            .replace(/Linked Quote:\s*#?\S+/gi, "")
            .replace(/Delivery challan for Quote\s*#?\S+/gi, "")
            .trim();
          return {
            ...f,
            customer_id: f.customer_id ?? quote.customer_id,
            project_id: f.project_id ?? quote.project_id,
            notes: cleanNotes
              ? `${cleanNotes}\nLinked Quote: #${quote.quote_no}`
              : `Delivery challan for Quote #${quote.quote_no}`,
          };
        });
        let mapped = mapQuoteItemsToDispatchRows(quoteItems, deliveryStatus, "material");
        if (mapped.length === 0 && quoteItems.length > 0) {
          mapped = mapQuoteItemsToDispatchRows(quoteItems, null, "material");
        }
        if (mapped.length > 0) {
          setItems(mapped);
          toast.success(`Loaded ${mapped.length} item(s) from Quote #${quote.quote_no}`);
        } else {
          toast.info(`Linked Quote #${quote.quote_no}`);
        }
      }
    } catch {
      toast.error("Failed to load quotation details");
    }
  };

  useEffect(() => {
    if (itemsQuery.data) {
      setItems(
        itemsQuery.data.map((it) => ({
          id: it.id,
          sales_order_item_id: it.sales_order_item_id,
          product_id: it.product_id,
          product_name: it.product_name,
          description: it.description,
          unit: it.unit,
          quantity: Number(it.quantity),
          sort_order: it.sort_order,
        })),
      );
    }
  }, [itemsQuery.data]);

  const mut = useMutation({
    mutationFn: async (payload: { form: DispatchCreateInput; items: DispatchItemInput[] }) => {
      let quoteObj: Awaited<ReturnType<typeof getQuote>> = null;
      let quoteItems: Awaited<ReturnType<typeof getQuoteItems>> = [];

      if (selectedQuoteId) {
        try {
          const [qRes, qiRes] = await Promise.all([
            getQuote(selectedQuoteId),
            getQuoteItems(selectedQuoteId),
          ]);
          quoteObj = qRes;
          quoteItems = qiRes;

          const tag = `[Quote: ${quoteObj?.quote_no || "Quotation"} | QUO_ID:${selectedQuoteId}]`;
          if (!payload.form.notes?.includes(tag)) {
            payload.form.notes = payload.form.notes ? `${payload.form.notes}\n${tag}` : tag;
          }
        } catch (e) {
          console.warn("[dispatch/edit] failed to load quote", e);
        }
      }

      await updateDispatch(id, { ...payload.form, quote_id: selectedQuoteId });
      await replaceDispatchItems(id, payload.items);

      let varianceReport: ReturnType<typeof compareQuoteAndDispatchItems> | null = null;
      if (selectedQuoteId && quoteObj) {
        void recordConversion({
          sourceType: "quote",
          sourceId: selectedQuoteId,
          targetType: "dispatch",
          targetId: id,
          customerId: payload.form.customer_id,
          projectId: payload.form.project_id,
          meta: { quote_no: quoteObj.quote_no, dispatch_no: query.data?.dispatch_no },
        }).catch((err) => console.warn("[lineage] recordConversion failed", err));

        varianceReport = compareQuoteAndDispatchItems(quoteItems, payload.items);
        if (varianceReport.hasVariance) {
          void dispatchSystemNotification({
            scope: "admin",
            tier: "critical",
            title: `⚠️ Challan Discrepancy: ${query.data?.dispatch_no || "Dispatch"} vs ${quoteObj.quote_no}`,
            body: `Delivery Challan ${query.data?.dispatch_no || "Dispatch"} has product discrepancies against Quote #${quoteObj.quote_no}: ${varianceReport.summaryText}. Flagged on dashboard.`,
            entityType: "dispatch",
            entityId: id,
            linkPath: `/dispatch/${id}`,
          });
        }
      }

      return { varianceReport, quoteNo: quoteObj?.quote_no };
    },
    onSuccess: ({ varianceReport, quoteNo }) => {
      if (varianceReport?.hasVariance) {
        toast.warning(
          `Delivery challan updated with ${varianceReport.varianceCount} product discrepancy(s) against Quote #${quoteNo}. Super admins flagged on dashboard.`,
          { duration: 7000 },
        );
      } else {
        toast.success("Delivery challan updated");
      }
      invalidateDispatch(qc, id);
      nav({ to: "/dispatch/$id", params: { id } });
    },
    onError: (e) => toast.error(toUserMessage(e)),
  });

  if (query.isLoading || !form || !query.data) return <LoadingBlock />;
  if (query.error) return <ErrorBlock message={toUserMessage(query.error)} />;

  const set = <K extends keyof DispatchCreateInput>(k: K, v: DispatchCreateInput[K]) =>
    setForm((f) => (f ? { ...f, [k]: v } : f));

  const linkedQuote = allQuotes.find(
    (q) =>
      q.id === selectedQuoteId ||
      q.id === query.data?.quote_id ||
      (form?.notes && form.notes.includes(q.quote_no)) ||
      (query.data?.notes && query.data.notes.includes(q.quote_no)),
  );
  const quoteTotal = linkedQuote ? Number(linkedQuote.total) : 0;
  const cartingCharge = Number(form?.carting_charge ?? 0);
  const totalAmount = quoteTotal + cartingCharge;

  return (
    <div>
      <PageHeader
        title={`Edit ${query.data?.dispatch_no ?? ""}`}
        subtitle="Update delivery details, challan date, transport, and line items."
        actions={
          <Button
            variant="ghost"
            size="sm"
            onClick={() => nav({ to: "/dispatch/$id", params: { id } })}
          >
            <ArrowLeft className="mr-2 h-4 w-4" /> Back
          </Button>
        }
      />

      <div className="mb-4 rounded-xl border border-primary/25 bg-primary/5 p-4 flex flex-wrap items-center justify-between gap-3 shadow-xs">
        <div>
          <div className="text-xs uppercase font-semibold text-muted-foreground tracking-wider">
            Total Dispatch Amount
          </div>
          <div className="text-2xl font-bold font-mono text-primary flex items-baseline gap-2">
            {formatInr(totalAmount)}
            {linkedQuote && (
              <span className="text-xs font-normal text-muted-foreground font-sans">
                (Quotation #{linkedQuote.quote_no}: {formatInr(linkedQuote.total)} + Carting:{" "}
                {formatInr(cartingCharge)})
              </span>
            )}
          </div>
        </div>
        <div className="flex items-center gap-2 text-xs">
          <span className="text-muted-foreground font-medium">Status:</span>
          <Badge variant="outline" className="font-semibold capitalize">
            {form.status === "in_transit"
              ? "Dispatched for delivery"
              : form.status === "planned"
                ? "Planned"
                : form.status === "delivered"
                  ? "Delivered"
                  : form.status}
          </Badge>
        </div>
      </div>

      <FormLayout
        onSubmit={(e) => {
          e.preventDefault();
          mut.mutate({ form, items });
        }}
        busy={mut.isPending}
      >
        <FormSection
          title="Challan Details"
          description="Verify quotation link, customer, order, and challan date."
        >
          <FormGrid>
            <Field label="Quotation (Link Quote / Pull items & value)">
              <Select
                value={selectedQuoteId ?? "none"}
                onValueChange={(v) => handleQuoteSelect(v === "none" ? null : v)}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Select quotation to pull items…" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">— None (Custom Challan) —</SelectItem>
                  {form.customer_id && customerQuotes.length > 0 && (
                    <>
                      <div className="px-2 py-1 text-[11px] font-bold text-primary uppercase tracking-wider bg-primary/5">
                        Quotes for this customer
                      </div>
                      {customerQuotes.map((q) => (
                        <SelectItem key={q.id} value={q.id}>
                          {q.quote_no} — {formatInr(q.total)} ({q.status})
                        </SelectItem>
                      ))}
                      <div className="px-2 py-1 text-[11px] font-bold text-muted-foreground uppercase tracking-wider bg-muted/40 mt-1">
                        Other quotes
                      </div>
                    </>
                  )}
                  {otherQuotes.map((q) => (
                    <SelectItem key={q.id} value={q.id}>
                      {q.quote_no} — {q.customer?.name ?? "Customer"} ({formatInr(q.total)})
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
            <Field label="Customer">
              <EntityPicker
                type="customer"
                value={form.customer_id ?? null}
                onChange={(cid) => set("customer_id", cid)}
                placeholder="Search customers…"
              />
            </Field>
            {form.customer_id && !selectedQuoteId && customerQuotes.length > 0 && (
              <div className="col-span-full rounded-lg border border-primary/30 bg-primary/5 p-3 text-xs flex flex-wrap items-center justify-between gap-2 shadow-2xs">
                <div className="flex items-center gap-2">
                  <FileText className="h-4 w-4 text-primary shrink-0" />
                  <span>
                    Customer has {customerQuotes.length} active quotation(s). Link one to pull items
                    & establish lineage:
                  </span>
                </div>
                <div className="flex items-center gap-1.5 flex-wrap">
                  {customerQuotes.map((cq) => (
                    <Button
                      key={cq.id}
                      type="button"
                      variant="outline"
                      size="sm"
                      className="h-7 text-xs border-primary/40 hover:bg-primary hover:text-primary-foreground"
                      onClick={() => handleQuoteSelect(cq.id)}
                    >
                      Link {cq.quote_no} ({formatInr(cq.total)})
                    </Button>
                  ))}
                </div>
              </div>
            )}
            <Field label="Sales order (optional)">
              <Select
                value={form.sales_order_id ?? "none"}
                onValueChange={(v) => set("sales_order_id", v === "none" ? null : v)}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Select SO (if applicable)" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">— None —</SelectItem>
                  {(orders.data ?? []).map((o) => (
                    <SelectItem key={o.id} value={o.id}>
                      {o.so_no}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </Field>
            <Field label="Delivery / Challan date" required>
              <Input
                type="date"
                value={form.dispatch_date}
                onChange={(e) => set("dispatch_date", e.target.value)}
                required
              />
            </Field>
            <Field label="Status">
              <Select
                value={form.status}
                onValueChange={(v) => set("status", v as DispatchCreateInput["status"])}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="planned">Planned</SelectItem>
                  <SelectItem value="in_transit">Dispatched for delivery</SelectItem>
                  <SelectItem value="delivered">Delivered</SelectItem>
                  <SelectItem value="cancelled">Cancelled</SelectItem>
                </SelectContent>
              </Select>
            </Field>
          </FormGrid>
        </FormSection>

        <FormSection
          title="Transport & Logistics"
          description="Carrier, vehicle, driver details, carting charges, and delivery site address."
        >
          <FormGrid>
            <Field label="Carting agency / Carrier">
              <CartingAgencySelect
                value={form.carrier}
                onChange={(c) => set("carrier", c)}
                onAgencyAutoFill={({ phone, contactPerson }) => {
                  if (!form.driver_phone && phone) set("driver_phone", phone);
                  if (!form.driver_name && contactPerson) set("driver_name", contactPerson);
                }}
              />
            </Field>
            <Field label="Vehicle no.">
              <Input
                value={form.vehicle_no ?? ""}
                onChange={(e) => set("vehicle_no", e.target.value || null)}
                placeholder="MH 12 AB 1234"
              />
            </Field>
            <Field label="LR / Consignment no.">
              <Input
                value={form.lr_no ?? ""}
                onChange={(e) => set("lr_no", e.target.value || null)}
                placeholder="LR / Bilty no."
              />
            </Field>
            <Field label="Driver name">
              <Input
                value={form.driver_name ?? ""}
                onChange={(e) => set("driver_name", e.target.value || null)}
              />
            </Field>
            <Field label="Driver phone">
              <Input
                value={form.driver_phone ?? ""}
                onChange={(e) => set("driver_phone", e.target.value || null)}
              />
            </Field>
            <Field label="Tracking #">
              <Input
                value={form.tracking_no ?? ""}
                onChange={(e) => set("tracking_no", e.target.value || null)}
              />
            </Field>
            <Field label="Delivered by">
              <Input
                value={form.delivered_by ?? ""}
                onChange={(e) => set("delivered_by", e.target.value || null)}
              />
            </Field>
            <Field label="Received by">
              <Input
                value={form.received_by ?? ""}
                onChange={(e) => set("received_by", e.target.value || null)}
              />
            </Field>
            <Field label="Carting charge (₹)">
              <Input
                type="number"
                min={0}
                step="0.01"
                value={form.carting_charge === 0 ? "" : form.carting_charge}
                placeholder="0"
                onChange={(e) => set("carting_charge", Number(e.target.value || 0))}
              />
            </Field>
          </FormGrid>
          <div className="mt-4">
            <Field label="Site address">
              <Textarea
                rows={2}
                value={form.site_address ?? ""}
                onChange={(e) => set("site_address", e.target.value || null)}
                placeholder="Delivery location or site address"
              />
            </Field>
          </div>
        </FormSection>

        <FormSection
          title="Delivery Challan Line Items (Products, Adhesives & Sealers)"
          description="Specify natural stone products, adhesives, and sealers to accompany this delivery."
        >
          <DispatchItemsEditor
            salesOrderId={form.sales_order_id ?? null}
            quoteId={selectedQuoteId ?? null}
            value={items}
            onChange={setItems}
            excludeDispatchId={id}
          />
        </FormSection>

        <FormSection
          title="Remarks & Internal Notes"
          description="Additional dispatch instructions or internal references."
        >
          <FormGrid>
            <Field label="Remarks">
              <Textarea
                rows={2}
                value={form.remarks ?? ""}
                onChange={(e) => set("remarks", e.target.value || null)}
                placeholder="Remarks visible on challan"
              />
            </Field>
            <Field label="Internal notes">
              <Textarea
                rows={2}
                value={form.notes ?? ""}
                onChange={(e) => set("notes", e.target.value || null)}
                placeholder="Internal team notes"
              />
            </Field>
          </FormGrid>
        </FormSection>

        <FormActions
          busy={mut.isPending}
          secondary={
            <Button
              type="button"
              variant="ghost"
              onClick={() => nav({ to: "/dispatch/$id", params: { id } })}
            >
              Cancel
            </Button>
          }
          primary={
            <Button type="submit" disabled={mut.isPending}>
              {mut.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />} Save
            </Button>
          }
        />
      </FormLayout>
    </div>
  );
}
