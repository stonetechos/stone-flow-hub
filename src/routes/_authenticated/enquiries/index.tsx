import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { Plus, Loader2, ClipboardList, ExternalLink, Phone, MessageSquare } from "lucide-react";
import { toast } from "sonner";
import { PageHeader } from "@/components/layout/PageHeader";
import { EmptyState, ErrorBlock, SkeletonTable } from "@/components/layout/States";
import { DEMO_COMPANY_NAME, isDemoModeClient } from "@/lib/demo/brand";
import { useDebouncedValue } from "@/hooks/use-debounced-value";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { PhoneInput, EmailInput, NumericInput } from "@/components/forms/inputs/SmartInputs";
import { confirmCloseIfDirty } from "@/hooks/use-unsaved-changes";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { QuickForm } from "@/components/forms/QuickForm";
import { Field } from "@/components/forms/Field";
import { EntityPicker } from "@/components/forms/EntityPicker";
import { RowActions } from "@/components/data/RowActions";
import { transliterateName } from "@/lib/i18n/transliterate";
import { SafeDeleteDialog } from "@/components/mdm/SafeDeleteDialog";
import { DataToolbar } from "@/components/data/DataToolbar";
import { DataTableShell } from "@/components/data/DataTableShell";
import { TablePagination } from "@/components/data/Pagination";
import { ColumnsMenu, type ColumnDef } from "@/components/data/ColumnsMenu";
import { DensityMenu } from "@/components/data/DensityMenu";
import { useTablePrefs } from "@/hooks/use-table-prefs";
import { qk } from "@/lib/query-keys";
import { LostReasonDialog } from "@/components/enquiry/LostReasonDialog";
import { ShareInquiryDialog } from "@/components/enquiry/ShareInquiryDialog";
import { PhonebookPickerButton } from "@/components/customers/PhonebookPickerButton";
import { invalidateCustomer, invalidateEnquiry } from "@/lib/query-invalidation";
import { toUserMessage } from "@/lib/errors";
import {
  createEnquiry,
  deleteEnquiry,
  listEnquiries,
  updateEnquiry,
  updateEnquiryStage,
  type EnquiryListItem,
} from "@/lib/enquiries/api";
import {
  enquiryCreateSchema,
  enquiryUpdateSchema,
  type EnquiryCreateInput,
  type EnquiryUpdateInput,
} from "@/lib/enquiries/schema";
import {
  LEAD_STAGES,
  LEAD_UMBRELLAS,
  LOST_REASONS,
  STAGE_TO_UMBRELLA,
  UMBRELLA_BY_ID,
  stageToUmbrella,
  type LeadUmbrellaId,
} from "@/lib/constants";
import type { LeadStage } from "@/lib/types";
import { computeLeadHealth, daysSince } from "@/lib/lead-stage/health";
import { listEnquirySignals } from "@/lib/lead-stage/signals";
import { LeadHealthBadge } from "@/components/enquiry/LeadHealthBadge";
import { StageAgeChip } from "@/components/enquiry/StageAgeChip";
import { NextFollowupChip } from "@/components/enquiry/NextFollowupChip";
import { cn } from "@/lib/utils";

const UMBRELLA_IDS = LEAD_UMBRELLAS.map((u) => u.id) as ReadonlyArray<LeadUmbrellaId>;

export const Route = createFileRoute("/_authenticated/enquiries/")({
  ssr: false,
  component: EnquiriesPage,
  validateSearch: (
    s: Record<string, unknown>,
  ): {
    edit?: string;
    umbrella?: LeadUmbrellaId;
    new?: string;
    customer?: string;
    web_only?: boolean;
  } => {
    const out: {
      edit?: string;
      umbrella?: LeadUmbrellaId;
      new?: string;
      customer?: string;
      web_only?: boolean;
    } = {};
    if (typeof s.edit === "string") out.edit = s.edit;
    if (typeof s.umbrella === "string" && (UMBRELLA_IDS as readonly string[]).includes(s.umbrella))
      out.umbrella = s.umbrella as LeadUmbrellaId;
    if (typeof s.new === "string") out.new = s.new;
    if (typeof s.customer === "string") out.customer = s.customer;
    if (s.web_only === true || s.web_only === "true" || s.web_only === "1") out.web_only = true;
    return out;
  },
});

function EnquiriesPage() {
  const { t, i18n } = useTranslation();
  const qc = useQueryClient();
  const nav = useNavigate();
  const { edit, umbrella, new: newParam, customer: customerParam, web_only } = Route.useSearch();
  const [q, setQ] = useState("");
  const dq = useDebouncedValue(q, 250);
  const [newOpen, setNewOpen] = useState(false);
  const [editing, setEditing] = useState<EnquiryListItem | null>(null);
  const [toDelete, setToDelete] = useState<EnquiryListItem | null>(null);
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(25);
  const { prefs, setDensity, toggleColumn, isHidden } = useTablePrefs("enquiries");

  const columnDefs: ColumnDef[] = useMemo(
    () => [
      { key: "no", label: "Enquiry / Customer", required: true },
      { key: "customer", label: "Customer" },
      { key: "requirement", label: "Requirement" },
      { key: "project", label: "Project" },
      { key: "stage", label: "Lead Stage" },
      { key: "health", label: "Health" },
      { key: "followup", label: "Next follow-up" },
      { key: "priority", label: "Priority" },
      { key: "budget", label: "Budget (INR)" },
    ],
    [],
  );

  const query = useQuery({
    queryKey: qk.enquiries.list(dq),
    queryFn: () => listEnquiries(dq),
    staleTime: 60_000,
    gcTime: 10 * 60_000,
    placeholderData: (previousData) => previousData,
  });
  useEffect(() => setPage(1), [dq, umbrella, web_only]);

  useEffect(() => {
    import("@/integrations/supabase/client").then(({ supabase }) => {
      const sub = supabase
        .channel("public:enquiries:list")
        .on("postgres_changes", { event: "*", schema: "public", table: "enquiries" }, () => {
          void qc.invalidateQueries({ queryKey: qk.enquiries.all });
        })
        .subscribe();
      return () => {
        supabase.removeChannel(sub);
      };
    });
  }, [qc]);

  useEffect(() => {
    if (!edit) return;
    const row = (query.data ?? []).find((r) => r.id === edit);
    if (row) {
      setEditing(row);
      nav({
        to: "/enquiries",
        search: (s: Record<string, unknown>) => ({ ...s, edit: undefined }),
        replace: true,
      });
    }
  }, [edit, query.data, nav]);

  // Auto-open create dialog when arriving via `?new=1` (guided workflow or
  // customer hub deep link). The customer prefill happens inside the dialog.
  useEffect(() => {
    if (newParam) {
      setNewOpen(true);
      nav({
        to: "/enquiries",
        search: (s: Record<string, unknown>) => ({ ...s, new: undefined }),
        replace: true,
      });
    }
  }, [newParam, nav]);

  const delMut = useMutation({
    mutationFn: (id: string) => deleteEnquiry(id),
    onSuccess: () => {
      toast.success("Enquiry deleted");
      invalidateEnquiry(qc);
      setToDelete(null);
    },
    onError: (err) => toast.error(toUserMessage(err)),
  });

  const stageMut = useMutation({
    mutationFn: ({
      id,
      stage,
      lost_reason,
      lost_notes,
    }: {
      id: string;
      stage: LeadStage;
      lost_reason?: string | null;
      lost_notes?: string | null;
    }) => updateEnquiryStage(id, stage, { lost_reason, lost_notes }),
    onSuccess: () => {
      toast.success("Stage updated");
      qc.invalidateQueries({ queryKey: qk.enquiries.all });
      qc.invalidateQueries({ queryKey: qk.enquiries.pipeline });
      qc.invalidateQueries({ queryKey: qk.dashboard });
    },
    onError: (err) => toast.error(toUserMessage(err)),
  });

  const [lostFor, setLostFor] = useState<{ id: string; stage: LeadStage } | null>(null);

  const webLeadsCount = useMemo(
    () =>
      (query.data ?? []).filter(
        (r) =>
          r.source === "Shareable Web Link" ||
          r.source?.toLowerCase().includes("web") ||
          r.source?.toLowerCase().includes("stonetech") ||
          r.notes?.toLowerCase().includes("whatsapp"),
      ).length,
    [query.data],
  );

  const rows = (query.data ?? []).filter((r) => {
    if (web_only) {
      const isWeb =
        r.source === "Shareable Web Link" ||
        r.source?.toLowerCase().includes("web") ||
        r.source?.toLowerCase().includes("stonetech") ||
        r.notes?.toLowerCase().includes("whatsapp");
      if (!isWeb) return false;
    }
    return umbrella ? STAGE_TO_UMBRELLA[r.stage] === umbrella : true;
  });
  const pageRows = rows.slice((page - 1) * pageSize, page * pageSize);

  const rowIds = pageRows.map((r) => r.id);
  const signalsQ = useQuery({
    queryKey: ["enquiry-signals-batch", rowIds.join(",")],
    queryFn: () =>
      listEnquirySignals(
        rowIds,
        Object.fromEntries(
          pageRows.map((r) => [
            r.id,
            { stage: r.stage, updated_at: r.updated_at ?? r.created_at ?? null },
          ]),
        ),
      ),
    enabled: rowIds.length > 0,
    staleTime: 60_000,
    gcTime: 10 * 60_000,
  });
  const signals = signalsQ.data ?? {};

  const umbrellaFilter = (
    <div className="flex flex-wrap items-center gap-1.5">
      <button
        type="button"
        onClick={() =>
          nav({
            to: "/enquiries",
            search: (s: Record<string, unknown>) => ({
              ...s,
              web_only: undefined,
              umbrella: undefined,
            }),
            replace: true,
          })
        }
        className={cn(
          "rounded-full border px-2.5 py-1 text-xs transition-colors",
          !umbrella && !web_only
            ? "border-primary bg-primary/10 text-primary font-bold"
            : "border-border hover:bg-accent",
        )}
      >
        {t("enquiries.all", "All")}
      </button>

      <button
        type="button"
        onClick={() =>
          nav({
            to: "/enquiries",
            search: (s: Record<string, unknown>) => ({
              ...s,
              web_only: web_only ? undefined : true,
            }),
            replace: true,
          })
        }
        className={cn(
          "inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold transition-all",
          web_only
            ? "border-cyan-600 bg-cyan-700 text-white shadow-xs font-bold"
            : "border-cyan-300 bg-cyan-50/70 text-cyan-900 hover:bg-cyan-100",
        )}
      >
        <span>🌐 {t("enquiries.webLeads", "stonetech.in Leads")}</span>
        {webLeadsCount > 0 && (
          <span
            className={cn(
              "rounded-full px-1.5 py-0.2 font-mono text-[10px] font-bold",
              web_only ? "bg-white/20 text-white" : "bg-cyan-200 text-cyan-900",
            )}
          >
            {webLeadsCount}
          </span>
        )}
      </button>

      {LEAD_UMBRELLAS.map((u) => (
        <button
          key={u.id}
          type="button"
          onClick={() =>
            nav({
              to: "/enquiries",
              search: (s: Record<string, unknown>) => ({ ...s, umbrella: u.id }),
              replace: true,
            })
          }
          className={cn(
            "rounded-full border px-2.5 py-1 text-xs transition-colors",
            umbrella === u.id && !web_only
              ? "border-primary bg-primary/10 text-primary font-bold"
              : "border-border hover:bg-accent",
          )}
        >
          {t(`umbrella.${u.id}`, u.label)}
        </button>
      ))}
    </div>
  );

  return (
    <div>
      <PageHeader
        title="Enquiries"
        subtitle="Every lead in the pipeline — capture first, qualify later."
        actions={<ShareInquiryDialog />}
      />

      <DataToolbar
        count={rows.length}
        search={q}
        onSearchChange={setQ}
        searchPlaceholder={t(
          "enquiries.searchPlaceholder",
          "Search by enquiry no, requirement, or notes…",
        )}
        primaryFilter={umbrellaFilter}
        columns={<ColumnsMenu columns={columnDefs} isHidden={isHidden} onToggle={toggleColumn} />}
        density={<DensityMenu density={prefs.density} onChange={setDensity} />}
        action={
          <Button size="sm" className="h-8" onClick={() => setNewOpen(true)}>
            <Plus className="mr-1.5 h-3.5 w-3.5" /> {t("enquiries.newEnquiry", "New enquiry")}
          </Button>
        }
      />

      {query.isLoading ? (
        <SkeletonTable rows={6} columns={9} />
      ) : query.error ? (
        <ErrorBlock message={toUserMessage(query.error)} onRetry={() => query.refetch()} />
      ) : rows.length === 0 ? (
        <EmptyState
          icon={<ClipboardList className="h-6 w-6" />}
          title={
            umbrella
              ? t("enquiries.noInStage", "No enquiries in this stage")
              : t("enquiries.noYet", "No enquiries yet")
          }
          message={
            umbrella
              ? t("enquiries.tryDifferent", "Try a different stage or clear the filter.")
              : t(
                  "enquiries.logFirstLead",
                  "Log your first lead — you can convert it into a project later.",
                )
          }
          action={
            <Button onClick={() => setNewOpen(true)}>
              <Plus className="mr-2 h-4 w-4" /> {t("enquiries.newEnquiry", "New enquiry")}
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
              total={rows.length}
              onPageChange={setPage}
              onPageSizeChange={(s) => {
                setPageSize(s);
                setPage(1);
              }}
            />
          }
        >
          {/* Mobile Cards View (< sm) */}
          <div className="sm:hidden divide-y divide-border/60">
            {pageRows.map((e) => {
              const sig = signals[e.id] ?? null;
              const daysInStage = daysSince(sig?.stage_entered_at ?? e.updated_at ?? e.created_at);
              const nextFup = sig?.next_followup ?? null;
              const followupOverdue =
                !!nextFup && new Date(nextFup.scheduled_at).getTime() < Date.now();
              const daysSinceLast = sig?.last_followup_at ? daysSince(sig.last_followup_at) : null;
              const health = computeLeadHealth({
                stage: e.stage,
                daysInStage,
                daysSinceFollowup: daysSinceLast,
                followupOverdue,
                isTerminalLost: e.stage === "lost" || e.stage === "cancelled",
              });
              const ext =
                typeof e.external_ref === "object" && e.external_ref !== null
                  ? (e.external_ref as Record<string, unknown>)
                  : {};
              const rawPhone =
                (typeof ext.client_whatsapp === "string" ? ext.client_whatsapp : null) ||
                e.notes?.match(/Customer WhatsApp:\s*([^\s|]+)/)?.[1];
              const cleanDigits = rawPhone ? rawPhone.replace(/\D/g, "") : "";
              const waUrl = cleanDigits
                ? `https://wa.me/${cleanDigits}?text=${encodeURIComponent(
                    `Hello ${e.customer?.name || "there"}! Regarding your ${isDemoModeClient() ? DEMO_COMPANY_NAME : "Stone Tech"} inquiry ${e.enquiry_no}:`,
                  )}`
                : null;

              return (
                <div key={e.id} className="p-3.5 space-y-2.5 bg-card/50">
                  {/* Top Bar: Enquiry No & Action */}
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <Link
                        to="/enquiries/$enquiryId"
                        params={{ enquiryId: e.id }}
                        className="font-mono text-xs font-bold text-primary hover:underline"
                      >
                        {e.enquiry_no}
                      </Link>
                      {(e.source === "Shareable Web Link" ||
                        e.source?.toLowerCase().includes("web") ||
                        e.source?.toLowerCase().includes("stonetech")) && (
                        <span className="inline-flex items-center gap-1 rounded bg-cyan-50 px-1.5 py-0.5 font-mono text-[9px] font-bold text-cyan-800 border border-cyan-200">
                          🌐 Web Lead
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <LeadHealthBadge health={health} compact />
                      <RowActions onEdit={() => setEditing(e)} onDelete={() => setToDelete(e)} />
                    </div>
                  </div>

                  {/* Customer & Requirement */}
                  <div>
                    <div className="text-xs font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-1.5 flex-wrap">
                      <span>
                        {e.customer?.name
                          ? transliterateName(e.customer.name, i18n.language)
                          : "Direct Lead"}
                      </span>
                      {e.customer?.customer_code && (
                        <span className="font-mono text-[10px] text-muted-foreground font-normal">
                          ({e.customer.customer_code})
                        </span>
                      )}
                    </div>
                    {e.requirement && (
                      <p className="text-[11px] text-muted-foreground line-clamp-2 mt-0.5">
                        {e.requirement}
                      </p>
                    )}
                  </div>

                  {/* Stage & Details */}
                  <div className="space-y-1.5 text-xs bg-muted/30 rounded-md p-2 border border-border/50">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] text-muted-foreground font-medium shrink-0">
                        Stage:
                      </span>
                      <Select
                        value={e.stage}
                        onValueChange={(v) => {
                          const target = v as LeadStage;
                          if (target === "lost" || target === "cancelled") {
                            setLostFor({ id: e.id, stage: target });
                            return;
                          }
                          stageMut.mutate({ id: e.id, stage: target });
                        }}
                      >
                        <SelectTrigger className="h-7 text-[11px] w-48 max-w-full">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {LEAD_STAGES.map((s) => (
                            <SelectItem key={s.value} value={s.value} className="text-xs">
                              {t(`leadStages.${s.value}`, s.label)}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>

                    {nextFup && (
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] text-muted-foreground font-medium">
                          Follow-up:
                        </span>
                        <NextFollowupChip next={nextFup} compact />
                      </div>
                    )}

                    {e.budget_inr != null && (
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] text-muted-foreground font-medium">
                          Budget:
                        </span>
                        <span className="font-semibold text-primary">
                          ₹{e.budget_inr.toLocaleString("en-IN")}
                        </span>
                      </div>
                    )}
                  </div>

                  {/* Action Bar */}
                  <div className="flex items-center justify-between pt-1 border-t border-border/50 text-xs">
                    <div className="flex items-center gap-1.5">
                      {cleanDigits ? (
                        <a
                          href={`tel:${cleanDigits}`}
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold rounded-md border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 transition-colors"
                        >
                          <Phone className="h-3 w-3 text-slate-600" />
                          <span>Call</span>
                        </a>
                      ) : null}
                      {waUrl ? (
                        <a
                          href={waUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold rounded-md border border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100 transition-colors"
                        >
                          <MessageSquare className="h-3 w-3 text-emerald-600" />
                          <span>WhatsApp</span>
                        </a>
                      ) : null}
                    </div>

                    <Link
                      to="/enquiries/$enquiryId"
                      params={{ enquiryId: e.id }}
                      className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold rounded-md bg-primary/10 text-primary hover:bg-primary/20 transition-colors"
                    >
                      <span>View</span>
                      <ExternalLink className="h-3 w-3" />
                    </Link>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Desktop Table View (>= sm) */}
          <div className="hidden sm:block">
            <Table>
              <TableHeader>
                <TableRow>
                  {!isHidden("no") && <TableHead>Enquiry / Customer</TableHead>}
                  {!isHidden("customer") && <TableHead>Customer</TableHead>}
                  {!isHidden("requirement") && <TableHead>Requirement</TableHead>}
                  {!isHidden("project") && <TableHead>Project</TableHead>}
                  {!isHidden("stage") && (
                    <TableHead className="min-w-[200px]">Lead Stage</TableHead>
                  )}
                  {!isHidden("health") && <TableHead>Health</TableHead>}
                  {!isHidden("followup") && (
                    <TableHead className="min-w-[140px]">Next follow-up</TableHead>
                  )}
                  {!isHidden("priority") && <TableHead>Priority</TableHead>}
                  {!isHidden("budget") && <TableHead>Budget (INR)</TableHead>}
                  <TableHead className="w-12" />
                </TableRow>
              </TableHeader>
              <TableBody>
                {pageRows.map((e) => {
                  const currentUmbrella = stageToUmbrella(e.stage);
                  const sig = signals[e.id] ?? null;
                  const daysInStage = daysSince(
                    sig?.stage_entered_at ?? e.updated_at ?? e.created_at,
                  );
                  const nextFup = sig?.next_followup ?? null;
                  const followupOverdue =
                    !!nextFup && new Date(nextFup.scheduled_at).getTime() < Date.now();
                  const daysSinceLast = sig?.last_followup_at
                    ? daysSince(sig.last_followup_at)
                    : null;
                  const health = computeLeadHealth({
                    stage: e.stage,
                    daysInStage,
                    daysSinceFollowup: daysSinceLast,
                    followupOverdue,
                    isTerminalLost: e.stage === "lost" || e.stage === "cancelled",
                  });
                  return (
                    <TableRow key={e.id}>
                      {!isHidden("no") && (
                        <TableCell className="text-xs">
                          <div className="flex flex-col gap-1 min-w-0">
                            <span className="font-semibold text-foreground text-xs truncate max-w-[160px] sm:max-w-none">
                              {e.customer?.name
                                ? transliterateName(e.customer.name, i18n.language)
                                : "—"}
                            </span>
                            <Link
                              to="/enquiries/$enquiryId"
                              params={{ enquiryId: e.id }}
                              className="text-primary hover:underline font-mono text-[11px] font-bold truncate"
                            >
                              {e.enquiry_no}
                            </Link>
                            {(e.source === "Shareable Web Link" ||
                              e.source?.toLowerCase().includes("web") ||
                              e.source?.toLowerCase().includes("stonetech")) && (
                              <span className="inline-flex items-center gap-1 rounded bg-cyan-50 px-1.5 py-0.5 font-mono text-[9px] font-bold text-cyan-800 border border-cyan-200 w-fit">
                                🌐 stonetech.in
                              </span>
                            )}
                          </div>
                        </TableCell>
                      )}
                      {!isHidden("customer") && (
                        <TableCell className="font-medium">
                          <div className="flex flex-col gap-0.5">
                            <span>
                              {e.customer?.name
                                ? transliterateName(e.customer.name, i18n.language)
                                : "—"}
                            </span>
                            {(() => {
                              const ext =
                                typeof e.external_ref === "object" && e.external_ref !== null
                                  ? (e.external_ref as Record<string, unknown>)
                                  : {};
                              const rawPhone =
                                (typeof ext.client_whatsapp === "string"
                                  ? ext.client_whatsapp
                                  : null) || e.notes?.match(/Customer WhatsApp:\s*([^\s|]+)/)?.[1];
                              const cleanDigits = rawPhone ? rawPhone.replace(/\D/g, "") : "";
                              if (!cleanDigits) return null;
                              return (
                                <a
                                  href={`https://wa.me/${cleanDigits}?text=${encodeURIComponent(
                                    `Hello ${e.customer?.name || "there"}! Regarding your ${isDemoModeClient() ? DEMO_COMPANY_NAME : "Stone Tech"} inquiry ${e.enquiry_no}:`,
                                  )}`}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700 hover:underline w-fit"
                                  title="Click to chat on WhatsApp"
                                >
                                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                                  <span>WhatsApp: {rawPhone}</span>
                                </a>
                              );
                            })()}
                          </div>
                        </TableCell>
                      )}
                      {!isHidden("requirement") && (
                        <TableCell className="max-w-xs truncate">{e.requirement ?? "—"}</TableCell>
                      )}
                      {!isHidden("project") && (
                        <TableCell>
                          {e.project ? (
                            e.project.name
                          ) : (
                            <span className="text-xs text-muted-foreground">Unassigned</span>
                          )}
                        </TableCell>
                      )}
                      {!isHidden("stage") && (
                        <TableCell>
                          <div className="space-y-1">
                            <Select
                              value={currentUmbrella.id}
                              onValueChange={(v) => {
                                const target = UMBRELLA_BY_ID[v as LeadUmbrellaId];
                                const primary = target.stages[0];
                                if (target.stages.includes(e.stage)) return;
                                if (primary === "lost" || primary === "cancelled") {
                                  setLostFor({ id: e.id, stage: primary });
                                  return;
                                }
                                stageMut.mutate({ id: e.id, stage: primary });
                              }}
                            >
                              <SelectTrigger className="h-8 w-full text-xs">
                                <SelectValue />
                              </SelectTrigger>
                              <SelectContent>
                                {LEAD_UMBRELLAS.map((u) => (
                                  <SelectItem key={u.id} value={u.id}>
                                    {u.label}
                                  </SelectItem>
                                ))}
                              </SelectContent>
                            </Select>
                            <StageAgeChip stage={e.stage} days={daysInStage} compact />
                          </div>
                        </TableCell>
                      )}
                      {!isHidden("health") && (
                        <TableCell>
                          <LeadHealthBadge health={health} compact />
                        </TableCell>
                      )}
                      {!isHidden("followup") && (
                        <TableCell>
                          <NextFollowupChip next={nextFup} compact />
                        </TableCell>
                      )}
                      {!isHidden("priority") && (
                        <TableCell className="capitalize">{e.priority}</TableCell>
                      )}
                      {!isHidden("budget") && (
                        <TableCell className="tabular-nums">
                          {e.budget_inr != null ? e.budget_inr.toLocaleString("en-IN") : "—"}
                        </TableCell>
                      )}
                      <TableCell>
                        <RowActions onEdit={() => setEditing(e)} onDelete={() => setToDelete(e)} />
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
        </DataTableShell>
      )}

      <NewEnquiryDialog
        open={newOpen}
        onOpenChange={setNewOpen}
        presetCustomerId={customerParam ?? null}
      />
      <EditEnquiryDialog
        open={!!editing}
        onOpenChange={(o) => !o && setEditing(null)}
        editing={editing}
      />
      <SafeDeleteDialog
        open={!!toDelete}
        onOpenChange={(o) => !o && setToDelete(null)}
        entityType="enquiry"
        entityId={toDelete?.id ?? null}
        entityLabel={toDelete ? toDelete.enquiry_no : ""}
        busy={delMut.isPending}
        onConfirmDelete={() => toDelete && delMut.mutate(toDelete.id)}
      />
      <LostReasonDialog
        open={!!lostFor}
        onOpenChange={(o) => !o && setLostFor(null)}
        onConfirm={(reason, notes) => {
          if (!lostFor) return;
          stageMut.mutate({
            id: lostFor.id,
            stage: lostFor.stage,
            lost_reason: reason,
            lost_notes: notes,
          });
          setLostFor(null);
        }}
        stage={lostFor?.stage ?? "lost"}
      />
    </div>
  );
}

function emptyNew(): EnquiryCreateInput {
  return {
    customer_id: null,
    customer_name: "",
    mobile: "",
    email: null,
    source: "",
    requirement: "",
    budget_inr: null,
    notes: null,
    priority: "normal",
    required_delivery_date: null,
  };
}

function NewEnquiryDialog({
  open,
  onOpenChange,
  presetCustomerId,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  presetCustomerId?: string | null;
}) {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const nav = useNavigate();
  const [form, setForm] = useState<EnquiryCreateInput>(emptyNew);
  const [baseline, setBaseline] = useState<string>(() => JSON.stringify(emptyNew()));
  const dirty = JSON.stringify(form) !== baseline;

  useEffect(() => {
    if (!open) return;
    const next = { ...emptyNew(), customer_id: presetCustomerId ?? null };
    setForm(next);
    setBaseline(JSON.stringify(next));
  }, [open, presetCustomerId]);

  const mutation = useMutation({
    mutationFn: (input: EnquiryCreateInput) => createEnquiry(input),
    onSuccess: (row) => {
      toast.success(`Enquiry ${row.enquiry_no} created`, {
        description: "Open the enquiry to qualify it, or jump straight into project creation.",
        action: {
          label: "Open enquiry",
          onClick: () => nav({ to: "/enquiries/$enquiryId", params: { enquiryId: row.id } }),
        },
      });
      invalidateEnquiry(qc, row.id);
      // createEnquiry auto-creates a customer when the phone is new — refresh every picker.
      invalidateCustomer(qc, row.customer_id ?? undefined);
      onOpenChange(false);
    },
    onError: (err) => toast.error(toUserMessage(err)),
  });

  function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    const parsed = enquiryCreateSchema.safeParse(form);
    if (!parsed.success) return toast.error(parsed.error.issues.map((i) => i.message).join(" • "));
    mutation.mutate(parsed.data);
  }
  const set = <K extends keyof EnquiryCreateInput>(k: K, v: EnquiryCreateInput[K]) =>
    setForm((f) => ({ ...f, [k]: v }));

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        if (!o && mutation.isPending) return;
        if (confirmCloseIfDirty(o, dirty)) onOpenChange(o);
      }}
    >
      <DialogContent className="max-w-2xl">
        <DialogHeader className="flex flex-row items-center justify-between space-y-0 pr-8">
          <DialogTitle>{t("enquiries.newEnquiry", "New enquiry")}</DialogTitle>
          <PhonebookPickerButton
            size="xs"
            onContactSelected={(contact) => {
              if (contact.name) set("customer_name", contact.name);
              if (contact.mobile) set("mobile", contact.mobile);
              if (contact.email) set("email", contact.email);
            }}
          />
        </DialogHeader>
        <QuickForm onSubmit={onSubmit} busy={mutation.isPending} dirty={dirty}>
          <QuickForm.QuickFill>
            <Field
              label="Customer"
              required
              className="md:col-span-2"
              hint="Pick an existing customer or create a new one."
            >
              <EntityPicker
                type="customer"
                value={form.customer_id ?? null}
                onChange={(id) => {
                  set("customer_id", id);
                  if (id) {
                    // Selected an existing customer — clear inline-create fields.
                    set("customer_name", "");
                    set("mobile", "");
                    set("email", null);
                  }
                }}
                allowCreate
                placeholder="Search customer by name, code, phone…"
              />
            </Field>
            {!form.customer_id ? (
              <>
                <Field label="Customer name" required>
                  <Input
                    value={form.customer_name}
                    onChange={(e) => set("customer_name", e.target.value)}
                    required
                  />
                </Field>
                <Field label="Mobile number" required hint="New number → new customer created">
                  <PhoneInput value={form.mobile} onChange={(v) => set("mobile", v)} required />
                </Field>
                <Field label="Email">
                  <EmailInput value={form.email ?? ""} onChange={(v) => set("email", v || null)} />
                </Field>
              </>
            ) : null}
            <Field label="Lead source" required hint="e.g. walk-in, referral, website">
              <Input
                value={form.source ?? ""}
                onChange={(e) => set("source", e.target.value)}
                required
              />
            </Field>
            <Field label="Requirement" required className="md:col-span-2">
              <div className="flex items-center gap-1.5 mb-1.5">
                <span className="text-[11px] text-muted-foreground mr-1">Scope:</span>
                <button
                  type="button"
                  className="inline-flex items-center gap-1 text-[11px] font-medium px-2 py-0.5 rounded border border-border bg-muted/40 hover:bg-muted cursor-pointer transition-colors"
                  onClick={() => {
                    const prefix = "[Supply Only] ";
                    set(
                      "requirement",
                      prefix +
                        (form.requirement?.replace(
                          /\[Supply \+ Installation\]\s*|\[Supply Only\]\s*/g,
                          "",
                        ) || ""),
                    );
                  }}
                >
                  📦 Supply Only
                </button>
                <button
                  type="button"
                  className="inline-flex items-center gap-1 text-[11px] font-medium px-2 py-0.5 rounded border border-border bg-muted/40 hover:bg-muted cursor-pointer transition-colors"
                  onClick={() => {
                    const prefix = "[Supply + Installation] ";
                    set(
                      "requirement",
                      prefix +
                        (form.requirement?.replace(
                          /\[Supply \+ Installation\]\s*|\[Supply Only\]\s*/g,
                          "",
                        ) || ""),
                    );
                  }}
                >
                  🛠️ Supply + Installation
                </button>
              </div>
              <Textarea
                rows={2}
                value={form.requirement ?? ""}
                onChange={(e) => set("requirement", e.target.value)}
                placeholder="What is the customer looking for? (e.g. Wall Cladding with pictures of the wall)"
                required
              />
            </Field>
            <Field label="Budget (INR)">
              <NumericInput
                value={
                  form.budget_inr === null || form.budget_inr === undefined
                    ? ""
                    : String(form.budget_inr)
                }
                onChange={(v) => set("budget_inr", v === "" ? null : Number(v))}
                min={0}
                inputMode="decimal"
              />
            </Field>
          </QuickForm.QuickFill>

          <QuickForm.MoreDetails>
            <Field label="Priority">
              <Select
                value={form.priority}
                onValueChange={(v) => set("priority", v as EnquiryCreateInput["priority"])}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="low">Low</SelectItem>
                  <SelectItem value="normal">Normal</SelectItem>
                  <SelectItem value="high">High</SelectItem>
                  <SelectItem value="urgent">Urgent</SelectItem>
                </SelectContent>
              </Select>
            </Field>
            <Field label="Required by">
              <Input
                type="date"
                value={form.required_delivery_date ?? ""}
                onChange={(e) => set("required_delivery_date", e.target.value || null)}
              />
            </Field>
          </QuickForm.MoreDetails>

          <QuickForm.Advanced>
            <Field label="Notes" className="md:col-span-2">
              <Textarea
                rows={3}
                value={form.notes ?? ""}
                onChange={(e) => set("notes", e.target.value)}
              />
            </Field>
          </QuickForm.Advanced>

          <QuickForm.Actions>
            <Button
              type="button"
              variant="ghost"
              disabled={mutation.isPending}
              onClick={() => confirmCloseIfDirty(false, dirty) && onOpenChange(false)}
            >
              {t("common.cancel", "Cancel")}
            </Button>
            <Button type="submit" disabled={mutation.isPending}>
              {mutation.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              {t("common.create", "Create")}
            </Button>
          </QuickForm.Actions>
        </QuickForm>
      </DialogContent>
    </Dialog>
  );
}

// ---------- Edit enquiry ----------

function fromRowForEdit(e: EnquiryListItem): EnquiryUpdateInput {
  return {
    source: e.source,
    requirement: e.requirement,
    priority: e.priority,
    budget_inr: e.budget_inr,
    required_delivery_date: e.required_delivery_date,
    notes: e.notes,
  };
}

function EditEnquiryDialog({
  open,
  onOpenChange,
  editing,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  editing: EnquiryListItem | null;
}) {
  const qc = useQueryClient();
  const [form, setForm] = useState<EnquiryUpdateInput>({
    source: null,
    requirement: null,
    priority: "normal",
    budget_inr: null,
    required_delivery_date: null,
    notes: null,
  });
  const [baseline, setBaseline] = useState<string>("");
  const dirty = baseline !== "" && JSON.stringify(form) !== baseline;

  useEffect(() => {
    if (open && editing) {
      const next = fromRowForEdit(editing);
      setForm(next);
      setBaseline(JSON.stringify(next));
    }
  }, [open, editing]);

  const mutation = useMutation({
    mutationFn: (input: EnquiryUpdateInput) => {
      if (!editing) throw new Error("no enquiry");
      return updateEnquiry(editing.id, input);
    },
    onSuccess: () => {
      toast.success("Enquiry updated");
      qc.invalidateQueries({ queryKey: qk.enquiries.all });
      onOpenChange(false);
    },
    onError: (err) => toast.error(toUserMessage(err)),
  });

  function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    const parsed = enquiryUpdateSchema.safeParse(form);
    if (!parsed.success) return toast.error(parsed.error.issues.map((i) => i.message).join(" • "));
    mutation.mutate(parsed.data);
  }
  const set = <K extends keyof EnquiryUpdateInput>(k: K, v: EnquiryUpdateInput[K]) =>
    setForm((f) => ({ ...f, [k]: v }));

  return (
    <Dialog
      open={open}
      onOpenChange={(o) => {
        if (!o && mutation.isPending) return;
        if (confirmCloseIfDirty(o, dirty)) onOpenChange(o);
      }}
    >
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>Edit {editing?.enquiry_no}</DialogTitle>
        </DialogHeader>
        <QuickForm onSubmit={onSubmit} busy={mutation.isPending} dirty={dirty}>
          <QuickForm.QuickFill>
            <Field label="Requirement" className="md:col-span-2">
              <Textarea
                rows={2}
                value={form.requirement ?? ""}
                onChange={(e) => set("requirement", e.target.value)}
              />
            </Field>
            <Field label="Lead source">
              <Input value={form.source ?? ""} onChange={(e) => set("source", e.target.value)} />
            </Field>
            <Field label="Budget (INR)">
              <NumericInput
                value={
                  form.budget_inr === null || form.budget_inr === undefined
                    ? ""
                    : String(form.budget_inr)
                }
                onChange={(v) => set("budget_inr", v === "" ? null : Number(v))}
                min={0}
                inputMode="decimal"
              />
            </Field>
          </QuickForm.QuickFill>

          <QuickForm.MoreDetails>
            <Field label="Priority">
              <Select
                value={form.priority}
                onValueChange={(v) => set("priority", v as EnquiryUpdateInput["priority"])}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="low">Low</SelectItem>
                  <SelectItem value="normal">Normal</SelectItem>
                  <SelectItem value="high">High</SelectItem>
                  <SelectItem value="urgent">Urgent</SelectItem>
                </SelectContent>
              </Select>
            </Field>
            <Field label="Required by">
              <Input
                type="date"
                value={form.required_delivery_date ?? ""}
                onChange={(e) => set("required_delivery_date", e.target.value || null)}
              />
            </Field>
          </QuickForm.MoreDetails>

          <QuickForm.Advanced>
            <Field label="Notes" className="md:col-span-2">
              <Textarea
                rows={3}
                value={form.notes ?? ""}
                onChange={(e) => set("notes", e.target.value)}
              />
            </Field>
          </QuickForm.Advanced>

          <QuickForm.Actions>
            <Button
              type="button"
              variant="ghost"
              disabled={mutation.isPending}
              onClick={() => confirmCloseIfDirty(false, dirty) && onOpenChange(false)}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={mutation.isPending}>
              {mutation.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Save
            </Button>
          </QuickForm.Actions>
        </QuickForm>
      </DialogContent>
    </Dialog>
  );
}
