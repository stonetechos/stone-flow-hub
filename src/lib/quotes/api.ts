/** Quotes data access — includes creation-with-items and convert-to-invoice. */
import { getDb } from "@/integrations/supabase/server-context";
import { AppError, mapDbError } from "@/lib/errors";
import type { DbTable } from "@/lib/types";
import { sanitizeSearch } from "@/lib/zod";
import { getProject, createProject } from "@/lib/projects/api";
import { getCustomer } from "@/lib/customers/api";
import {
  convertQuoteSchema,
  quoteCreateSchema,
  quoteUpdateSchema,
  type ConvertQuoteInput,
  type QuoteCreateInput,
  type QuoteUpdateInput,
} from "./schema";
import { sortQuoteItemsCategorically } from "./quoteCategories";

export type QuoteRow = DbTable<"quotes">;
export type QuoteItemRow = DbTable<"quote_items">;
export type QuoteListItem = QuoteRow & {
  customer: {
    id: string;
    name: string;
    customer_code: string;
    primary_phone?: string | null;
    whatsapp?: string | null;
    workflow_state?: unknown;
    external_ref?: unknown;
  } | null;
  project: { id: string; name: string; project_code: string } | null;
  invoices?: Array<{
    id: string;
    invoice_no: string;
    status: string;
    total: number;
  }> | null;
};

const SELECT_WITH_JOINS =
  "*, customer:customers!quotes_customer_id_fkey(id,name,customer_code,primary_phone,whatsapp,workflow_state,external_ref), project:projects!quotes_project_id_fkey(id,name,project_code), invoices:invoices!invoices_quote_id_fkey(id,invoice_no,status,total)";

/**
 * Lightweight projection for list views and picker dropdowns — excludes heavy
 * JSONB payloads like `wall_estimate`, `terms`, and base64 image blobs inside
 * `workflow_state` by extracting only the scalar workflow keys needed by list
 * badges, filters, discount calculation, and vendor assignment.
 */
const QUOTE_CORE_LIST_COLUMNS = [
  "id",
  "quote_no",
  "customer_id",
  "project_id",
  "enquiry_id",
  "status",
  "category",
  "valid_until",
  "issue_date",
  "created_at",
  "subtotal",
  "tax_amount",
  "total",
  "notes",
  "wf_sale_mode:workflow_state->>sale_mode",
  "wf_discount_amount:workflow_state->>discount_amount",
  "wf_discount:workflow_state->>discount",
  "wf_hybrid_cash_amount:workflow_state->>hybrid_cash_amount",
  "wf_hybrid_invoiced_amount:workflow_state->>hybrid_invoiced_amount",
  "wf_assigned_vendor_id:workflow_state->>assigned_vendor_id",
  "wf_assigned_vendor_name:workflow_state->>assigned_vendor_name",
  "wf_fulfilment_type:workflow_state->>fulfilment_type",
  "wf_stock_location:workflow_state->>stock_location",
  "wf_promised_delivery_date:workflow_state->>promised_delivery_date",
  "wf_quoted_rate_sqft:workflow_state->>quoted_rate_sqft",
  "wf_lead_time_days:workflow_state->>lead_time_days",
  "wf_rfq_not_required:workflow_state->>rfq_not_required",
].join(",");

const CUSTOMER_LIST_COLUMNS = [
  "id",
  "name",
  "customer_code",
  "primary_phone",
  "whatsapp",
  "wf_response_status:workflow_state->>response_status",
  "wf_assigned_to:workflow_state->>assigned_to",
  "wf_assigned_salesperson:workflow_state->>assigned_salesperson",
].join(",");

const SELECT_LIST_FIELDS = `${QUOTE_CORE_LIST_COLUMNS}, customer:customers!quotes_customer_id_fkey(${CUSTOMER_LIST_COLUMNS}), project:projects!quotes_project_id_fkey(id,name,project_code), invoices:invoices!invoices_quote_id_fkey(id,invoice_no,status,total)`;

function isQueryTimeoutError(err: { code?: string; message?: string } | null | undefined): boolean {
  if (!err) return false;
  return (
    err.code === "57014" ||
    /statement timeout|canceling statement|operation timed out/i.test(err.message ?? "")
  );
}

export function hydrateLightweightWorkflowState(raw: Record<string, unknown>): QuoteListItem {
  const quoteWfFromScalar: Record<string, unknown> = {};
  const assignIfPresent = (alias: string, targetKey: string, parser?: (v: unknown) => unknown) => {
    if (alias in raw) {
      const val = raw[alias];
      if (val !== null && val !== undefined && val !== "") {
        quoteWfFromScalar[targetKey] = parser ? parser(val) : val;
      }
      delete raw[alias];
    }
  };

  assignIfPresent("wf_sale_mode", "sale_mode");
  assignIfPresent("wf_discount_amount", "discount_amount", (v) => Number(v));
  assignIfPresent("wf_discount", "discount", (v) => Number(v));
  assignIfPresent("wf_hybrid_cash_amount", "hybrid_cash_amount", (v) => Number(v));
  assignIfPresent("wf_hybrid_invoiced_amount", "hybrid_invoiced_amount", (v) => Number(v));
  assignIfPresent("wf_assigned_vendor_id", "assigned_vendor_id");
  assignIfPresent("wf_assigned_vendor_name", "assigned_vendor_name");
  assignIfPresent("wf_fulfilment_type", "fulfilment_type");
  assignIfPresent("wf_stock_location", "stock_location");
  assignIfPresent("wf_promised_delivery_date", "promised_delivery_date");
  assignIfPresent("wf_quoted_rate_sqft", "quoted_rate_sqft", (v) => Number(v));
  assignIfPresent("wf_lead_time_days", "lead_time_days", (v) => Number(v));
  assignIfPresent("wf_rfq_not_required", "rfq_not_required", (v) => v === true || v === "true");

  if (!raw.workflow_state && Object.keys(quoteWfFromScalar).length > 0) {
    raw.workflow_state = quoteWfFromScalar;
  }

  const cust = raw.customer as Record<string, unknown> | null | undefined;
  if (cust && typeof cust === "object") {
    const custWf: Record<string, unknown> = {};
    for (const [alias, key] of [
      ["wf_response_status", "response_status"],
      ["wf_assigned_to", "assigned_to"],
      ["wf_assigned_salesperson", "assigned_salesperson"],
    ] as const) {
      if (alias in cust) {
        const v = cust[alias];
        if (v !== null && v !== undefined && v !== "") custWf[key] = v;
        delete cust[alias];
      }
    }
    if (!cust.workflow_state && Object.keys(custWf).length > 0) {
      cust.workflow_state = custWf;
    }
  }

  return raw as unknown as QuoteListItem;
}

function reconcileQuoteItem(rawQuote: QuoteListItem, persistHeal = false): QuoteListItem {
  const quote = hydrateLightweightWorkflowState(rawQuote as unknown as Record<string, unknown>);
  if (quote.workflow_state && typeof quote.workflow_state === "object") {
    const rawLen = JSON.stringify(quote.workflow_state).length;
    if (rawLen > 100_000) {
      quote.workflow_state = pruneOversizedDataUrls(quote.workflow_state, 80_000);
    }
  }

  // Auto-heal discount total reflection if database trigger recalculated total = subtotal + tax without discount
  const wf = (quote.workflow_state as Record<string, unknown> | null) ?? {};
  const discountVal = wf.discount_amount ?? wf.discount;
  if (discountVal !== undefined && discountVal !== null && discountVal !== "") {
    const discount = Number(discountVal);
    if (!isNaN(discount) && discount > 0) {
      const isCash = wf.sale_mode === "cash" || quote.notes?.includes("[CASH_SALE]");
      const effectiveTax = isCash ? 0 : (quote.tax_amount ?? 0);
      const expectedTotal = Math.max(
        0,
        Math.round(((quote.subtotal ?? 0) + effectiveTax - discount) * 100) / 100,
      );
      if (Math.abs((quote.total ?? 0) - expectedTotal) > 0.01) {
        quote.total = expectedTotal;
        if (persistHeal) {
          void getDb()
            .from("quotes")
            .update({ total: expectedTotal })
            .eq("id", quote.id)
            .then(
              () => {},
              (err) => console.warn("[quotes] auto-heal quote discount total failed", err),
            );
        }
      }
    }
  }

  if (quote.status === "converted") {
    const hasActiveInvoice =
      Array.isArray(quote.invoices) &&
      quote.invoices.some((inv) => inv && inv.status !== "cancelled");
    if (!hasActiveInvoice) {
      // Background heal the database record only when loading a single quote detail
      if (persistHeal) {
        void getDb()
          .from("quotes")
          .update({ status: "accepted" })
          .eq("id", quote.id)
          .then(
            () => {},
            (err) => console.warn("[quotes] auto-heal quote status failed", err),
          );
      }

      return {
        ...quote,
        status: "accepted",
      };
    }
  }
  return quote;
}

async function hydrateQuotesRelationsSplit(
  baseRows: Array<Record<string, unknown>>,
): Promise<QuoteListItem[]> {
  if (baseRows.length === 0) return [];
  const db = getDb();
  const quoteIds = Array.from(new Set(baseRows.map((r) => String(r.id)).filter(Boolean)));
  const customerIds = Array.from(
    new Set(baseRows.map((r) => (r.customer_id ? String(r.customer_id) : null)).filter(Boolean)),
  ) as string[];
  const projectIds = Array.from(
    new Set(baseRows.map((r) => (r.project_id ? String(r.project_id) : null)).filter(Boolean)),
  ) as string[];

  const [custRes, projRes, invRes] = await Promise.all([
    customerIds.length > 0
      ? db.from("customers").select(CUSTOMER_LIST_COLUMNS).in("id", customerIds)
      : Promise.resolve({ data: [], error: null }),
    projectIds.length > 0
      ? db.from("projects").select("id,name,project_code").in("id", projectIds)
      : Promise.resolve({ data: [], error: null }),
    quoteIds.length > 0
      ? db.from("invoices").select("id,quote_id,invoice_no,status,total").in("quote_id", quoteIds)
      : Promise.resolve({ data: [], error: null }),
  ]);

  const custMap = new Map<string, Record<string, unknown>>();
  for (const c of (custRes.data ?? []) as unknown as Array<Record<string, unknown>>) {
    custMap.set(String(c.id), c);
  }
  const projMap = new Map<string, { id: string; name: string; project_code: string }>();
  for (const p of (projRes.data ?? []) as Array<{
    id: string;
    name: string;
    project_code: string;
  }>) {
    projMap.set(p.id, p);
  }
  const invMap = new Map<
    string,
    Array<{ id: string; invoice_no: string; status: string; total: number }>
  >();
  for (const inv of (invRes.data ?? []) as Array<{
    id: string;
    quote_id?: string | null;
    invoice_no: string;
    status: string;
    total: number;
  }>) {
    if (!inv.quote_id) continue;
    const list = invMap.get(inv.quote_id) ?? [];
    list.push({ id: inv.id, invoice_no: inv.invoice_no, status: inv.status, total: inv.total });
    invMap.set(inv.quote_id, list);
  }

  return baseRows.map((r) => {
    const id = String(r.id);
    const cid = r.customer_id ? String(r.customer_id) : null;
    const pid = r.project_id ? String(r.project_id) : null;
    const hydrated = {
      ...r,
      customer: cid ? (custMap.get(cid) ?? null) : null,
      project: pid ? (projMap.get(pid) ?? null) : null,
      invoices: invMap.get(id) ?? [],
    } as unknown as QuoteListItem;
    return reconcileQuoteItem(hydrated, false);
  });
}

export async function listQuotes(query = ""): Promise<QuoteListItem[]> {
  const s = sanitizeSearch(query).toLowerCase();
  const q = getDb()
    .from("quotes")
    .select(SELECT_LIST_FIELDS)
    .order("created_at", { ascending: false })
    .limit(s ? 200 : 60);
  const { data, error } = await q;

  const filterByQuery = (items: QuoteListItem[]) => {
    if (!s) return items;
    return items.filter(
      (it) =>
        (it.quote_no ?? "").toLowerCase().includes(s) ||
        (it.notes ?? "").toLowerCase().includes(s) ||
        (it.customer?.name ?? "").toLowerCase().includes(s) ||
        (it.project?.name ?? "").toLowerCase().includes(s),
    );
  };

  if (!error) {
    return filterByQuery(
      ((data ?? []) as unknown as QuoteListItem[]).map((item) => reconcileQuoteItem(item, false)),
    );
  }

  if (isQueryTimeoutError(error)) {
    console.warn("[quotes] listQuotes hit statement timeout; using split hydration fallback");
    const baseQ = getDb()
      .from("quotes")
      .select(QUOTE_CORE_LIST_COLUMNS)
      .order("created_at", { ascending: false })
      .limit(s ? 200 : 60);
    const { data: baseData, error: baseErr } = await baseQ;
    if (baseErr) throw new AppError(mapDbError(baseErr));
    return filterByQuery(
      await hydrateQuotesRelationsSplit(
        (baseData ?? []) as unknown as Array<Record<string, unknown>>,
      ),
    );
  }

  throw new AppError(mapDbError(error));
}

export async function listAcceptedQuotesForDispatch(): Promise<QuoteListItem[]> {
  const { data, error } = await getDb()
    .from("quotes")
    .select(SELECT_LIST_FIELDS)
    .in("status", ["accepted", "converted", "sent"])
    .order("created_at", { ascending: false })
    .limit(60);

  if (!error) {
    return ((data ?? []) as unknown as QuoteListItem[]).map((item) =>
      reconcileQuoteItem(item, false),
    );
  }

  if (isQueryTimeoutError(error)) {
    const { data: baseData, error: baseErr } = await getDb()
      .from("quotes")
      .select(QUOTE_CORE_LIST_COLUMNS)
      .in("status", ["accepted", "converted", "sent"])
      .order("created_at", { ascending: false })
      .limit(60);
    if (baseErr) throw new AppError(mapDbError(baseErr));
    return hydrateQuotesRelationsSplit(
      (baseData ?? []) as unknown as Array<Record<string, unknown>>,
    );
  }

  throw new AppError(mapDbError(error));
}

export async function listQuotesForProject(projectId: string): Promise<QuoteListItem[]> {
  const { data, error } = await getDb()
    .from("quotes")
    .select(SELECT_LIST_FIELDS)
    .eq("project_id", projectId)
    .order("created_at", { ascending: false });

  if (!error) {
    return ((data ?? []) as unknown as QuoteListItem[]).map((item) =>
      reconcileQuoteItem(item, false),
    );
  }

  if (isQueryTimeoutError(error)) {
    const { data: baseData, error: baseErr } = await getDb()
      .from("quotes")
      .select(QUOTE_CORE_LIST_COLUMNS)
      .eq("project_id", projectId)
      .order("created_at", { ascending: false });
    if (baseErr) throw new AppError(mapDbError(baseErr));
    return hydrateQuotesRelationsSplit(
      (baseData ?? []) as unknown as Array<Record<string, unknown>>,
    );
  }

  throw new AppError(mapDbError(error));
}

export async function getQuote(id: string): Promise<QuoteListItem | null> {
  const { data, error } = await getDb()
    .from("quotes")
    .select(SELECT_WITH_JOINS)
    .eq("id", id)
    .maybeSingle();
  if (error) throw new AppError(mapDbError(error));
  if (!data) return null;

  // Auto-heal historical oversized workflow_state (e.g. from uncompressed image uploads)
  // to ensure fast client-side performance and prevent database write timeouts on edit
  if (data.workflow_state && typeof data.workflow_state === "object") {
    const rawLen = JSON.stringify(data.workflow_state).length;
    if (rawLen > 250_000) {
      const sanitized = pruneOversizedDataUrls(data.workflow_state, 120_000);
      data.workflow_state = sanitized;
      void getDb()
        .from("quotes")
        .update({ workflow_state: sanitized } as never)
        .eq("id", id)
        .then(
          () => console.info(`[quotes] Auto-healed oversized workflow_state for quote ${id}`),
          (err) => console.warn(`[quotes] Auto-heal workflow_state skipped:`, err),
        );
    }
  }

  return reconcileQuoteItem(data as QuoteListItem, true);
}

export async function getQuoteItems(
  quoteId: string,
  workflowState?: unknown,
): Promise<QuoteItemRow[]> {
  const { data, error } = await getDb()
    .from("quote_items")
    .select("*")
    .eq("quote_id", quoteId)
    .order("sort_order", { ascending: true });
  if (error) throw new AppError(mapDbError(error));

  let wf: Record<string, unknown> = {};
  if (workflowState && typeof workflowState === "object") {
    wf = workflowState as Record<string, unknown>;
  } else {
    const { data: q } = await getDb()
      .from("quotes")
      .select("workflow_state")
      .eq("id", quoteId)
      .maybeSingle();
    wf = (q?.workflow_state as Record<string, unknown> | null) ?? {};
  }
  const notesMap = (wf.line_item_notes as Record<string, string> | null) ?? {};

  const items = (data ?? []).map((it, idx) => {
    const serverNote = (it as { notes?: string | null }).notes;
    const wfNote =
      notesMap[it.id] ??
      notesMap[String(idx)] ??
      notesMap[it.description?.trim().toLowerCase()] ??
      null;
    return {
      ...it,
      notes: serverNote || wfNote || null,
    };
  });

  return sortQuoteItemsCategorically(items);
}

export function pruneOversizedDataUrls<T>(obj: T, maxChars = 200_000): T {
  if (!obj || typeof obj !== "object") return obj;
  if (Array.isArray(obj)) {
    return obj.map((item) => pruneOversizedDataUrls(item, maxChars)) as unknown as T;
  }
  const result: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(obj as Record<string, unknown>)) {
    if (typeof value === "string" && value.startsWith("data:") && value.length > maxChars) {
      console.warn(
        `[quotes/api] Truncating oversized base64 data URL on key "${key}" (${value.length} chars)`,
      );
      result[key] = undefined;
    } else if (typeof value === "object" && value !== null) {
      result[key] = pruneOversizedDataUrls(value, maxChars);
    } else {
      result[key] = value;
    }
  }
  return result as T;
}

export async function getNextQuoteNumber(): Promise<string> {
  try {
    const [{ data: byNo }, { data: byDate }] = await Promise.all([
      getDb().from("quotes").select("quote_no").order("quote_no", { ascending: false }).limit(50),
      getDb().from("quotes").select("quote_no").order("created_at", { ascending: false }).limit(50),
    ]);

    let maxNum = 0;
    const rows = [...(byNo ?? []), ...(byDate ?? [])];
    for (const row of rows) {
      const match = /QUO-(\d+)/i.exec(row.quote_no || "");
      if (match) {
        const n = parseInt(match[1], 10);
        if (n > maxNum) maxNum = n;
      }
    }
    return `QUO-${String(maxNum + 1).padStart(6, "0")}`;
  } catch (e) {
    console.warn("[getNextQuoteNumber] Failed to query existing quotes, using fallback code:", e);
    return `QUO-${String(Date.now()).slice(-6)}`;
  }
}

export async function createQuote(input: QuoteCreateInput): Promise<QuoteRow> {
  const parsed = quoteCreateSchema.parse(input);

  let projectId: string;
  let customerId: string;
  if (parsed.project_id) {
    const project = await getProject(parsed.project_id);
    if (!project) throw new AppError("Selected project not found", "NOT_FOUND", 404);
    projectId = project.id;
    customerId = project.customer_id;
  } else {
    // Customer-first flow: reuse customer's existing project if one exists,
    // otherwise auto-create a lightweight project behind the scenes so
    // quotes.project_id (still NOT NULL) and downstream SO/Invoice chains work.
    const customer = await getCustomer(parsed.customer_id!);
    if (!customer) throw new AppError("Selected customer not found", "NOT_FOUND", 404);

    const { data: existingProjects } = await getDb()
      .from("projects")
      .select("id")
      .eq("customer_id", customer.id)
      .order("created_at", { ascending: false })
      .limit(1);

    if (existingProjects && existingProjects.length > 0 && existingProjects[0]?.id) {
      projectId = existingProjects[0].id;
    } else {
      const project = await createProject({
        customer_id: customer.id,
        name: customer.name?.trim() || "General Project",
        city: customer.city?.trim() || "Not specified",
        project_type: "other",
      });
      projectId = project.id;
    }
    customerId = customer.id;
  }
  const lineItemImages: Record<string, string> = {};
  if (parsed.wall_estimate && typeof parsed.wall_estimate === "object") {
    const we = parsed.wall_estimate as {
      products?: Array<{ productName?: string; imageDataUrl?: string }>;
    };
    if (Array.isArray(we.products)) {
      for (const p of we.products) {
        if (p.productName && p.imageDataUrl) {
          lineItemImages[p.productName.trim().toLowerCase()] = p.imageDataUrl;
        }
      }
    }
  }
  for (const it of parsed.items) {
    if (it.image_url) {
      lineItemImages[it.description.trim().toLowerCase()] = it.image_url;
    }
  }

  const lineItemNotes: Record<string, string> = {};
  parsed.items.forEach((it, idx) => {
    if (it.notes && it.notes.trim()) {
      lineItemNotes[it.description.trim().toLowerCase()] = it.notes.trim();
      lineItemNotes[String(idx)] = it.notes.trim();
    }
  });

  const rawWorkflowState = {
    sale_mode: parsed.sale_mode ?? "invoiced",
    ...(parsed.include_prepayment_offer !== undefined
      ? { include_prepayment_offer: parsed.include_prepayment_offer }
      : {}),
    ...(parsed.client_provided_slab !== undefined
      ? { client_provided_slab: parsed.client_provided_slab }
      : {}),
    ...(parsed.hybrid_cash_amount !== undefined
      ? { hybrid_cash_amount: parsed.hybrid_cash_amount }
      : {}),
    ...(parsed.hybrid_invoiced_amount !== undefined
      ? { hybrid_invoiced_amount: parsed.hybrid_invoiced_amount }
      : {}),
    ...(parsed.discount_amount !== undefined && parsed.discount_amount !== null
      ? { discount_amount: parsed.discount_amount }
      : {}),
    ...(Object.keys(lineItemImages).length > 0 ? { line_item_images: lineItemImages } : {}),
    ...(Object.keys(lineItemNotes).length > 0 ? { line_item_notes: lineItemNotes } : {}),
  };

  const safeQuoteNo = await getNextQuoteNumber();
  const quotePayload = {
    quote_no: safeQuoteNo,
    project_id: projectId,
    customer_id: customerId,
    enquiry_id: parsed.enquiry_id ?? null,
    valid_until: parsed.valid_until ?? null,
    notes: parsed.notes ?? null,
    terms: parsed.terms ?? null,
    wall_estimate: pruneOversizedDataUrls(parsed.wall_estimate ?? null),
    workflow_state: pruneOversizedDataUrls(rawWorkflowState),
    ...(parsed.category ? { category: parsed.category } : {}),
  };

  let { data: quote, error } = await getDb()
    .from("quotes")
    .insert(quotePayload as never)
    .select("*")
    .single();

  // Collision or timeout recovery: if DB sequence hits an existing quote_no or times out on lock
  if (error) {
    const isRetryable =
      error.code === "23505" ||
      error.code === "57014" ||
      /unique|duplicate|timeout|deadlock/i.test(error.message || "") ||
      /quotes_quote_no_key/i.test(error.details || error.message || "");

    if (isRetryable) {
      console.warn(
        `[createQuote] quote insert failed (${error.code || error.message}). Auto-resolving next unique quote_no...`,
      );
      await new Promise((r) => setTimeout(r, 100));
      const retryQuoteNo = await getNextQuoteNumber();
      const match = /QUO-(\d+)/i.exec(retryQuoteNo);
      const prevMatch = /QUO-(\d+)/i.exec(safeQuoteNo);
      const nextNum = Math.max(
        match ? parseInt(match[1], 10) : 1,
        (prevMatch ? parseInt(prevMatch[1], 10) : 0) + 1,
      );
      const finalSafeQuoteNo = `QUO-${String(nextNum).padStart(6, "0")}`;

      const retry = await getDb()
        .from("quotes")
        .insert({ ...quotePayload, quote_no: finalSafeQuoteNo } as never)
        .select("*")
        .single();
      quote = retry.data;
      error = retry.error;
    }
  }

  if (error || !quote) throw new AppError(mapDbError(error));

  const isCashSale = parsed.sale_mode === "cash";
  const rows = parsed.items.map((it, idx) => ({
    quote_id: quote.id,
    product_id: it.product_id ?? null,
    description: it.description,
    quantity: Math.round(Number(it.quantity) * 1000) / 1000,
    unit: it.unit ?? null,
    unit_price: it.unit_price,
    tax_pct: isCashSale ? 0 : it.tax_pct,
    hsn_sac: it.hsn_sac ?? null,
    sort_order: idx,
    ...(it.fulfilment ? { fulfilment: it.fulfilment } : {}),
  }));
  const { data: insertedRows, error: itemErr } = await getDb()
    .from("quote_items")
    .insert(rows as never)
    .select("id, description, sort_order");
  if (itemErr) throw new AppError(mapDbError(itemErr));

  if (insertedRows && insertedRows.length > 0) {
    let hasWfUpdates = false;
    const wfObj = (rawWorkflowState ?? {}) as Record<string, unknown>;
    const lineItemImages: Record<string, string> = {
      ...((wfObj.line_item_images as Record<string, string> | null) ?? {}),
    };
    const lineItemMultiImages: Record<string, string[]> = {
      ...((wfObj.line_item_multi_images as Record<string, string[]> | null) ?? {}),
    };

    insertedRows.forEach((ins, idx) => {
      const it = parsed.items[idx];
      const itNote = it?.notes;
      if (itNote && itNote.trim()) {
        lineItemNotes[ins.id] = itNote.trim();
        hasWfUpdates = true;
      }
      const itImg = it?.image_url;
      const itMulti = it?.images;
      if (itImg && itImg.trim()) {
        lineItemImages[ins.id] = itImg.trim();
        hasWfUpdates = true;
      }
      if (Array.isArray(itMulti) && itMulti.length > 0) {
        lineItemMultiImages[ins.id] = itMulti.filter(Boolean);
        hasWfUpdates = true;
      } else if (itImg && itImg.trim()) {
        lineItemMultiImages[ins.id] = [itImg.trim()];
        hasWfUpdates = true;
      }
    });

    if (hasWfUpdates) {
      try {
        await getDb()
          .from("quotes")
          .update({
            workflow_state: pruneOversizedDataUrls({
              ...rawWorkflowState,
              line_item_notes: lineItemNotes,
              line_item_images: lineItemImages,
              line_item_multi_images: lineItemMultiImages,
            }),
          } as never)
          .eq("id", quote.id);
      } catch (err) {
        console.warn(
          "[createQuote] Non-fatal error updating line item metadata in workflow_state:",
          err,
        );
      }
    }
  }

  // Broadcast new quotation floated to ring/vibrate on staff devices
  try {
    const { broadcastQuoteFloated } = await import("@/lib/notifications/broadcast");
    const { data: custData } = await getDb()
      .from("customers")
      .select("name")
      .eq("id", customerId)
      .maybeSingle();
    broadcastQuoteFloated({
      id: quote.id,
      quote_no: quote.quote_no,
      customer_name: custData?.name ?? null,
      total_amount: Number(quote.total ?? 0),
    });
  } catch (bErr) {
    console.warn("[createQuote] broadcastQuoteFloated non-fatal error:", bErr);
  }

  // Reload to reflect totals, applying lumpsum discount if specified
  try {
    const { data: reloaded } = await getDb().from("quotes").select("*").eq("id", quote.id).single();
    if (reloaded) {
      if (parsed.discount_amount && Number(parsed.discount_amount) > 0) {
        const disc = Number(parsed.discount_amount);
        const calcTotal = Math.max(
          0,
          Math.round(
            ((reloaded.subtotal ?? 0) + (isCashSale ? 0 : (reloaded.tax_amount ?? 0)) - disc) * 100,
          ) / 100,
        );
        if (Math.abs((reloaded.total ?? 0) - calcTotal) > 0.01) {
          await getDb()
            .from("quotes")
            .update({ total: calcTotal } as never)
            .eq("id", quote.id);
          reloaded.total = calcTotal;
        }
      }
      return reloaded;
    }
    return quote;
  } catch {
    return quote;
  }
}

export async function setQuoteStatus(
  id: string,
  status: DbTable<"quotes">["status"],
): Promise<QuoteRow> {
  const { data, error } = await getDb()
    .from("quotes")
    .update({ status })
    .eq("id", id)
    .select("*, customer:customers!quotes_customer_id_fkey(name, primary_phone, whatsapp)")
    .single();
  if (error) throw new AppError(mapDbError(error));

  let finalData = data;

  if (status === "accepted" && data) {
    try {
      const { generateTrackingToken } = await import("@/lib/orders/tracking");
      const currentWf = (data.workflow_state as Record<string, unknown> | null) ?? {};
      let token =
        typeof currentWf.tracking_token === "string" && /^\d{6}$/.test(currentWf.tracking_token)
          ? currentWf.tracking_token
          : null;

      if (!token) {
        token = generateTrackingToken(`${data.id}:${data.quote_no}`);
        const updatedWf = {
          ...currentWf,
          tracking_token: token,
          tracking_token_generated_at: new Date().toISOString(),
        };
        const { data: updatedQuote } = await getDb()
          .from("quotes")
          .update({ workflow_state: updatedWf as never })
          .eq("id", id)
          .select("*, customer:customers!quotes_customer_id_fkey(name, primary_phone, whatsapp)")
          .single();
        if (updatedQuote) finalData = updatedQuote;
      }

      const { broadcastQuoteApproved } = await import("@/lib/notifications/broadcast");
      const custObj = (
        finalData as unknown as {
          customer?: { name?: string; primary_phone?: string; whatsapp?: string } | null;
        }
      )?.customer;
      const customerName = custObj?.name ?? null;
      const customerPhone = custObj?.whatsapp || custObj?.primary_phone;

      broadcastQuoteApproved({
        id: finalData.id,
        quote_no: finalData.quote_no,
        total_amount: Number(finalData.total ?? 0),
        customer_name: customerName,
      });

      // Automated WhatsApp notification to customer with 6-digit tracking token (Zero manual steps required!)
      if (customerPhone && token) {
        const { enqueueMessage } = await import("@/lib/notifications/queue");
        const trackUrl = `https://stonetech.in/track?token=${token}`;
        const autoMsg = `Namaste ${customerName || "Customer"}, your Stone Tech quotation #${finalData.quote_no} has been APPROVED!\n\nYour 6-Digit Order Tracking Token: *${token}*\n\nTrack fabrication progress, live status, and access your Delivery Challans and Ledger Statements anytime at:\n${trackUrl}\n\nStone Tech · Architectural Natural Stone Atelier`;

        await enqueueMessage({
          channel: "whatsapp",
          to: customerPhone,
          body: autoMsg,
          relatedType: "quote",
          relatedId: finalData.id,
          customerId: finalData.customer_id,
          templateCode: "quote.approved.token.v1",
        });

        // Trigger background dispatch immediately
        try {
          const { dispatchQueueNow } = await import("@/lib/notifications/dispatch.functions");
          void dispatchQueueNow({ data: { batchSize: 10, force: true } });
        } catch {
          // Non-blocking background dispatch
        }
      }
    } catch (e) {
      console.warn("[quotes] approval notification skipped", e);
    }
  } else if (status === "sent" && data) {
    try {
      const { broadcastQuoteSent } = await import("@/lib/notifications/broadcast");
      const customerName =
        (data as unknown as { customer?: { name?: string } | null })?.customer?.name ?? null;
      broadcastQuoteSent({
        id: data.id,
        quote_no: data.quote_no,
        total_amount: Number(data.total ?? 0),
        customer_name: customerName,
      });
    } catch (e) {
      console.warn("[quotes] sent broadcast skipped", e);
    }
  }

  return finalData;
}

export async function convertQuoteToInvoice(input: ConvertQuoteInput) {
  const parsed = convertQuoteSchema.parse(input);
  const { data, error } = await getDb().rpc("convert_quote_to_invoice", {
    p_quote_id: parsed.quote_id,
    p_due_date: parsed.due_date ?? undefined,
  });
  if (error) throw new AppError(mapDbError(error));
  const invoice = data as DbTable<"invoices">;
  if (invoice?.id) {
    const invUpdate: Record<string, unknown> = {
      // Invoices must never inherit quotation booking/discount terms
      terms: "Due on Receipt",
    };
    if (parsed.issue_date) {
      invUpdate.issue_date = parsed.issue_date;
    }
    const { data: q } = await getDb()
      .from("quotes")
      .select("quote_no, workflow_state")
      .eq("id", parsed.quote_id)
      .maybeSingle();
    const qWf = (q?.workflow_state as Record<string, unknown> | null) ?? {};
    if (qWf.line_item_notes || qWf.line_item_images || qWf.line_item_multi_images) {
      const { data: curInv } = await getDb()
        .from("invoices")
        .select("workflow_state")
        .eq("id", invoice.id)
        .maybeSingle();
      const invWf = (curInv?.workflow_state as Record<string, unknown> | null) ?? {};
      invUpdate.workflow_state = {
        ...invWf,
        ...(qWf.line_item_notes ? { line_item_notes: qWf.line_item_notes } : {}),
        ...(qWf.line_item_images ? { line_item_images: qWf.line_item_images } : {}),
        ...(qWf.line_item_multi_images
          ? { line_item_multi_images: qWf.line_item_multi_images }
          : {}),
      };
    }

    // Carry over lumpsum quotation discount to created invoice
    const discountVal = qWf.discount_amount ?? qWf.discount;
    if (discountVal !== undefined && discountVal !== null && Number(discountVal) > 0) {
      const disc = Math.round(Number(discountVal) * 100) / 100;
      const curWf = (invUpdate.workflow_state as Record<string, unknown> | null) ?? {};
      invUpdate.workflow_state = {
        ...curWf,
        discount_amount: disc,
      };
      const invSub = Number(invoice.subtotal) || 0;
      const invTax = Number(invoice.tax_amount) || 0;
      const invTotal = Math.max(0, Math.round((invSub + invTax - disc) * 100) / 100);
      invUpdate.total = invTotal;
      invUpdate.balance_due = Math.max(
        0,
        Math.round((invTotal - (Number(invoice.amount_paid) || 0)) * 100) / 100,
      );
    }

    // Auto-link Delivery Challan number to invoice
    let linkedDispatchNo = parsed.dispatch_no;
    let linkedDispatchId = parsed.dispatch_id;

    if (!linkedDispatchNo) {
      const { data: lineageD } = await getDb()
        .from("document_lineage")
        .select("target_id, meta")
        .eq("source_type", "quote")
        .eq("source_id", parsed.quote_id)
        .eq("target_type", "dispatch")
        .order("converted_at", { ascending: false })
        .limit(1)
        .maybeSingle();

      if (lineageD?.target_id) {
        linkedDispatchId = lineageD.target_id;
        const meta = lineageD.meta as Record<string, unknown> | null;
        if (typeof meta?.dispatch_no === "string") {
          linkedDispatchNo = meta.dispatch_no;
        }
      }
    }

    if (linkedDispatchId && !linkedDispatchNo) {
      const { data: dRow } = await getDb()
        .from("dispatches")
        .select("dispatch_no, dispatch_date")
        .eq("id", linkedDispatchId)
        .maybeSingle();
      if (dRow) {
        linkedDispatchNo = dRow.dispatch_no;
        if (dRow.dispatch_date && !invUpdate.dispatch_date) {
          invUpdate.dispatch_date = dRow.dispatch_date;
        }
      }
    }

    if (linkedDispatchNo) {
      invUpdate.dispatch_remarks = `Delivery Challan ${linkedDispatchNo}`;
      if (!invUpdate.lr_no) {
        invUpdate.lr_no = linkedDispatchNo;
      }
    }

    if (Object.keys(invUpdate).length > 0) {
      const { data: updated, error: updErr } = await getDb()
        .from("invoices")
        .update(invUpdate as never)
        .eq("id", invoice.id)
        .select("*")
        .single();
      if (!updErr && updated) {
        // Record lineage
        try {
          const { recordConversion } = await import("@/lib/lineage/api");
          if (linkedDispatchId) {
            void recordConversion({
              sourceType: "dispatch",
              sourceId: linkedDispatchId,
              targetType: "invoice",
              targetId: invoice.id,
              customerId: updated.customer_id,
              projectId: updated.project_id,
              meta: { dispatch_no: linkedDispatchNo, invoice_no: updated.invoice_no },
            });
          }
          void recordConversion({
            sourceType: "quote",
            sourceId: parsed.quote_id,
            targetType: "invoice",
            targetId: invoice.id,
            customerId: updated.customer_id,
            projectId: updated.project_id,
            meta: {
              quote_no: q?.quote_no,
              invoice_no: updated.invoice_no,
              dispatch_no: linkedDispatchNo,
            },
          });
        } catch (e) {
          console.warn("[lineage] failed to record conversion for invoice", e);
        }

        return updated as DbTable<"invoices">;
      }
    }
  }
  return invoice;
}

export async function updateQuote(id: string, input: QuoteUpdateInput): Promise<QuoteRow> {
  const parsed = quoteUpdateSchema.parse(input);

  // Fetch current quote to merge workflow_state
  const { data: current } = await getDb()
    .from("quotes")
    .select("workflow_state")
    .eq("id", id)
    .maybeSingle();
  const currentWf = (current?.workflow_state as Record<string, unknown> | null) ?? {};

  // Sanitize any historical oversized base64 strings (> 200KB) from line_item_images to prevent statement timeout
  if (currentWf.line_item_images && typeof currentWf.line_item_images === "object") {
    const imgs = { ...(currentWf.line_item_images as Record<string, unknown>) };
    let pruned = false;
    for (const [k, v] of Object.entries(imgs)) {
      if (typeof v === "string" && v.startsWith("data:") && v.length > 200_000) {
        delete imgs[k];
        pruned = true;
      }
    }
    if (pruned) {
      currentWf.line_item_images = imgs;
    }
  }

  const nextWf = {
    ...currentWf,
    ...(parsed.sale_mode ? { sale_mode: parsed.sale_mode } : {}),
    ...(parsed.hybrid_cash_amount !== undefined
      ? { hybrid_cash_amount: parsed.hybrid_cash_amount }
      : {}),
    ...(parsed.hybrid_invoiced_amount !== undefined
      ? { hybrid_invoiced_amount: parsed.hybrid_invoiced_amount }
      : {}),
    ...(parsed.discount_amount !== undefined ? { discount_amount: parsed.discount_amount } : {}),
    ...(parsed.include_prepayment_offer !== undefined
      ? { include_prepayment_offer: parsed.include_prepayment_offer }
      : {}),
    ...(parsed.client_provided_slab !== undefined
      ? { client_provided_slab: parsed.client_provided_slab }
      : {}),
  };

  const sanitizedWf = pruneOversizedDataUrls(nextWf, 150_000);

  const { data, error } = await getDb()
    .from("quotes")
    .update({
      valid_until: parsed.valid_until ?? null,
      notes: parsed.notes ?? null,
      terms: parsed.terms ?? null,
      category: parsed.category ?? null,
      workflow_state: sanitizedWf,
      ...(parsed.wall_estimate !== undefined
        ? { wall_estimate: pruneOversizedDataUrls(parsed.wall_estimate ?? null) }
        : {}),
    } as never)
    .eq("id", id)
    .select("*")
    .single();
  if (error) throw new AppError(mapDbError(error));

  if (parsed.sale_mode === "cash") {
    // When switching to cash sale, remove GST % from all line items
    await getDb()
      .from("quote_items")
      .update({ tax_pct: 0 } as never)
      .eq("quote_id", id);
    // Reload quote to reflect new zero-tax totals
    const { data: reloaded } = await getDb().from("quotes").select("*").eq("id", id).single();
    if (reloaded) {
      const discNum = Number(nextWf.discount_amount ?? 0);
      const calcTotal = Math.max(0, Math.round(((reloaded.subtotal ?? 0) - discNum) * 100) / 100);
      if (Math.abs((reloaded.total ?? 0) - calcTotal) > 0.01) {
        await getDb()
          .from("quotes")
          .update({ total: calcTotal } as never)
          .eq("id", id);
        reloaded.total = calcTotal;
      }
      return reloaded;
    }
  }

  // Adjust total for lumpsum discount if specified
  const discNum = Number(nextWf.discount_amount ?? 0);
  const isCash =
    parsed.sale_mode === "cash" ||
    (parsed.sale_mode === undefined &&
      (currentWf.sale_mode === "cash" || data.notes?.includes("[CASH_SALE]")));
  const effSub = Number(data.subtotal) || 0;
  const effTax = isCash ? 0 : Number(data.tax_amount) || 0;
  const calcTotal = Math.max(0, Math.round((effSub + effTax - discNum) * 100) / 100);
  if (Math.abs((Number(data.total) || 0) - calcTotal) > 0.01) {
    await getDb()
      .from("quotes")
      .update({ total: calcTotal } as never)
      .eq("id", id);
    data.total = calcTotal;
  }

  return data;
}

export async function deleteQuote(id: string): Promise<void> {
  const { error } = await getDb().from("quotes").delete().eq("id", id);
  if (error) throw new AppError(mapDbError(error));
}

/** 1-click conversion: create a Sales Order (with a full snapshot of line items and
 *  financial totals) from an existing Quote. Idempotent — the server-side RPC
 *  returns the existing SO if one already exists for this quote. */
export async function convertQuoteToSalesOrder(quoteId: string): Promise<DbTable<"sales_orders">> {
  const { data, error } = await getDb().rpc("convert_quote_to_sales_order", {
    p_quote_id: quoteId,
  });
  if (error) throw new AppError(mapDbError(error));

  // Sync 6-digit tracking token and lumpsum discount from quotation to created sales order
  try {
    const { data: qData } = await getDb()
      .from("quotes")
      .select("workflow_state")
      .eq("id", quoteId)
      .single();
    const qWf = (qData?.workflow_state as Record<string, unknown> | null) ?? {};
    const token = qWf.tracking_token;
    const discountVal = qWf.discount_amount ?? qWf.discount;
    const soPatch: Record<string, unknown> = {};

    if (token) {
      soPatch.workflow_state = JSON.stringify({ tracking_token: token });
    }
    if (discountVal !== undefined && discountVal !== null && Number(discountVal) > 0 && data?.id) {
      const disc = Math.round(Number(discountVal) * 100) / 100;
      const soTotal = Math.max(
        0,
        Math.round(((Number(data.subtotal) || 0) + (Number(data.tax_amount) || 0) - disc) * 100) /
          100,
      );
      soPatch.discount = disc;
      soPatch.total = soTotal;
      (data as { discount?: number }).discount = disc;
      (data as { total?: number }).total = soTotal;
    }

    if (Object.keys(soPatch).length > 0 && data?.id) {
      await getDb()
        .from("sales_orders")
        .update(soPatch as never)
        .eq("id", data.id);
    }
  } catch {
    // Non-blocking sync
  }

  return data as DbTable<"sales_orders">;
}

/** Look up the sales order created from a given quote, if any. */
export async function getSalesOrderForQuote(
  quoteId: string,
): Promise<Pick<DbTable<"sales_orders">, "id" | "so_no"> | null> {
  const { data, error } = await getDb()
    .from("sales_orders")
    .select("id, so_no")
    .eq("quote_id", quoteId)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw new AppError(mapDbError(error));
  return data ?? null;
}

/** Look up the (latest) quote created from a given estimate, if any. */
export async function getQuoteForEstimate(
  estimateId: string,
): Promise<Pick<QuoteRow, "id" | "quote_no" | "status"> | null> {
  const { data, error } = await getDb()
    .from("quotes")
    .select("id, quote_no, status")
    .eq("estimate_id", estimateId)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  if (error) throw new AppError(mapDbError(error));
  return data ?? null;
}

/** Look up the source estimate for a quote (header fields only). */
export async function getEstimateForQuote(
  estimateId: string,
): Promise<{ id: string; estimate_no: string } | null> {
  const { data, error } = await getDb()
    .from("estimates")
    .select("id, estimate_no")
    .eq("id", estimateId)
    .maybeSingle();
  if (error) throw new AppError(mapDbError(error));
  return data ?? null;
}

// Draft-only line item editing
export type QuoteItemPatch = {
  description?: string;
  notes?: string | null;
  quantity?: number;
  unit?: string | null;
  unit_price?: number;
  tax_pct?: number;
  hsn_sac?: string | null;
  fulfilment?: string | null;
  sort_order?: number;
};

export async function addQuoteItem(
  quoteId: string,
  patch: QuoteItemPatch & { description: string; quantity: number; unit_price: number },
): Promise<QuoteItemRow> {
  const { data: existing, error: exErr } = await getDb()
    .from("quote_items")
    .select("sort_order")
    .eq("quote_id", quoteId)
    .order("sort_order", { ascending: false })
    .limit(1);
  if (exErr) throw new AppError(mapDbError(exErr));
  const nextSort = (existing?.[0]?.sort_order ?? -1) + 1;
  const { data, error } = await getDb()
    .from("quote_items")
    .insert({
      quote_id: quoteId,
      description: patch.description,
      quantity: patch.quantity,
      unit: patch.unit ?? null,
      unit_price: patch.unit_price,
      tax_pct: patch.tax_pct ?? 0,
      hsn_sac: patch.hsn_sac ?? null,
      sort_order: patch.sort_order ?? nextSort,
      ...(patch.fulfilment ? { fulfilment: patch.fulfilment } : {}),
    } as never)
    .select("*")
    .single();
  if (error) throw new AppError(mapDbError(error));

  if (patch.notes && patch.notes.trim()) {
    await updateQuoteItemNote(quoteId, data.id, patch.notes.trim());
  }
  return { ...data, notes: patch.notes ?? null };
}

export async function updateQuoteItem(
  itemId: string,
  patch: QuoteItemPatch,
): Promise<QuoteItemRow> {
  if (patch.notes !== undefined) {
    const { data: item } = await getDb()
      .from("quote_items")
      .select("quote_id")
      .eq("id", itemId)
      .maybeSingle();
    if (item?.quote_id) {
      await updateQuoteItemNote(item.quote_id, itemId, patch.notes);
    }
  }

  const { notes, ...dbPatch } = patch;
  if (Object.keys(dbPatch).length > 0) {
    const { data, error } = await getDb()
      .from("quote_items")
      .update(dbPatch as never)
      .eq("id", itemId)
      .select("*")
      .single();
    if (error) throw new AppError(mapDbError(error));
    return { ...data, notes: patch.notes ?? null };
  }

  const { data, error } = await getDb().from("quote_items").select("*").eq("id", itemId).single();
  if (error) throw new AppError(mapDbError(error));
  return { ...data, notes: patch.notes ?? null };
}

export async function updateQuoteItemNote(
  quoteId: string,
  itemId: string,
  notes: string | null,
): Promise<{ workflow_state: Record<string, unknown> } | void> {
  const { data: q, error: fetchErr } = await getDb()
    .from("quotes")
    .select("id, workflow_state")
    .eq("id", quoteId)
    .single();
  if (fetchErr || !q) return;

  const wf = (q.workflow_state as Record<string, unknown> | null) ?? {};
  const currentNotes = { ...((wf.line_item_notes as Record<string, string> | null) ?? {}) };

  if (notes && notes.trim()) {
    currentNotes[itemId] = notes.trim();
  } else {
    delete currentNotes[itemId];
  }

  const updatedWf = pruneOversizedDataUrls({ ...wf, line_item_notes: currentNotes }, 150_000);
  const { error } = await getDb()
    .from("quotes")
    .update({ workflow_state: updatedWf } as never)
    .eq("id", quoteId);
  if (error) throw new AppError(mapDbError(error));
  return { workflow_state: updatedWf };
}

export async function deleteQuoteItem(itemId: string): Promise<void> {
  const { error } = await getDb().from("quote_items").delete().eq("id", itemId);
  if (error) throw new AppError(mapDbError(error));
}

export async function reorderQuoteItems(orderedIds: string[]): Promise<void> {
  const db = getDb();
  for (let idx = 0; idx < orderedIds.length; idx++) {
    const id = orderedIds[idx];
    const { error } = await db
      .from("quote_items")
      .update({ sort_order: idx } as never)
      .eq("id", id);
    if (error) {
      console.error(`[quotes] Failed to update sort_order for quote item ${id} to ${idx}:`, error);
      throw new AppError(mapDbError(error));
    }
  }
}

/**
 * Duplicate an accepted quote into a new draft quote (revision).
 * The original quote is preserved untouched for audit; the new draft carries
 * the same project, customer, category, terms, notes and line items and can
 * then be edited freely.
 */
export async function reviseQuote(quoteId: string): Promise<QuoteRow> {
  const src = await getQuote(quoteId);
  if (!src) throw new AppError("Quote not found", "NOT_FOUND", 404);
  const items = await getQuoteItems(quoteId);
  if (items.length === 0) {
    throw new AppError("Cannot revise a quote with no line items.", "VALIDATION", 400);
  }
  const srcAny = src as unknown as {
    enquiry_id?: string | null;
    category?: string | null;
  };
  return createQuote({
    project_id: src.project_id,
    enquiry_id: srcAny.enquiry_id ?? null,
    category: (srcAny.category as never) ?? null,
    valid_until: src.valid_until ?? null,
    notes: src.notes
      ? `Revision of ${src.quote_no}\n\n${src.notes}`
      : `Revision of ${src.quote_no}`,
    terms: src.terms ?? null,
    items: items.map((it) => {
      const anyIt = it as unknown as { fulfilment?: string | null; hsn_sac?: string | null };
      return {
        product_id: it.product_id ?? null,
        description: it.description,
        quantity: Number(it.quantity),
        unit: it.unit ?? null,
        unit_price: Number(it.unit_price),
        tax_pct: Number(it.tax_pct),
        hsn_sac: anyIt.hsn_sac ?? null,
        fulfilment: (anyIt.fulfilment as never) ?? null,
      };
    }),
  });
}

/**
 * Reassign the commercial ownership of a quotation to a different customer.
 * Server-side RPC enforces:
 *  - caller has role admin or sales_manager,
 *  - no finalised (non-draft, non-cancelled) tax invoice exists,
 *  - full audit trail written to activity_log.
 * Draft invoices attached to the quote are moved to the new customer so future
 * documents flow through automatically — no duplication of quotes/projects/enquiries.
 */
export async function reassignQuoteCustomer(
  quoteId: string,
  newCustomerId: string,
): Promise<QuoteRow> {
  const { data, error } = await getDb().rpc("reassign_quote_customer", {
    p_quote_id: quoteId,
    p_new_customer_id: newCustomerId,
  });
  if (error) throw new AppError(mapDbError(error));
  return data as QuoteRow;
}

export async function updateQuoteItemImage(
  quoteId: string,
  itemKeyOrDesc: string,
  imageUrl: string | string[] | null,
  descriptionHint?: string | null,
): Promise<{ workflow_state: Record<string, unknown> }> {
  const { data: q, error: fetchErr } = await getDb()
    .from("quotes")
    .select("id, workflow_state")
    .eq("id", quoteId)
    .single();
  if (fetchErr || !q) throw new AppError("Quotation not found");

  const wf = (q.workflow_state as Record<string, unknown> | null) ?? {};
  const currentImages = { ...((wf.line_item_images as Record<string, string> | null) ?? {}) };
  const multiImages = { ...((wf.line_item_multi_images as Record<string, string[]> | null) ?? {}) };

  // Sanitize any historical oversized base64 strings (> 60KB) to prevent Postgres statement timeout
  for (const [k, v] of Object.entries(currentImages)) {
    if (typeof v === "string" && v.startsWith("data:") && v.length > 60_000) {
      delete currentImages[k];
    }
  }

  const keysToUpdate = new Set<string>();
  if (itemKeyOrDesc?.trim()) keysToUpdate.add(itemKeyOrDesc.trim().toLowerCase());
  if (descriptionHint?.trim()) keysToUpdate.add(descriptionHint.trim().toLowerCase());

  if (Array.isArray(imageUrl) && imageUrl.length > 0) {
    const primary = imageUrl[0].trim();
    const cleanList = imageUrl.map((x) => x.trim()).filter(Boolean);
    for (const k of keysToUpdate) {
      currentImages[k] = primary;
      multiImages[k] = cleanList;
    }
  } else if (typeof imageUrl === "string" && imageUrl.trim()) {
    const cleanUrl = imageUrl.trim();
    for (const k of keysToUpdate) {
      currentImages[k] = cleanUrl;
      multiImages[k] = [cleanUrl];
    }
  } else {
    // Explicitly set suppression sentinel so getLineItemImage suppresses fallback catalog/wall_estimate images
    for (const k of keysToUpdate) {
      currentImages[k] = "__none__";
      delete multiImages[k];
    }
  }

  const updatedWf = pruneOversizedDataUrls(
    { ...wf, line_item_images: currentImages, line_item_multi_images: multiImages },
    80_000,
  );
  const { error } = await getDb()
    .from("quotes")
    .update({ workflow_state: updatedWf } as never)
    .eq("id", quoteId);
  if (error) throw new AppError(mapDbError(error));
  return { workflow_state: updatedWf };
}

/**
 * Applies or updates a negotiated lumpsum discount amount on a quotation.
 * Persists the discount into quotes.workflow_state.discount_amount,
 * immediately recalculates and saves the reduced grand total:
 *   Total = Math.max(0, Subtotal + Tax - Discount)
 * and records an entry in the activity audit log.
 */
export async function updateQuoteDiscount(
  quoteId: string,
  discountAmount: number | null,
): Promise<QuoteRow> {
  const { data: current, error: fetchErr } = await getDb()
    .from("quotes")
    .select("id, quote_no, subtotal, tax_amount, total, workflow_state, notes")
    .eq("id", quoteId)
    .single();
  if (fetchErr || !current) throw new AppError(mapDbError(fetchErr));

  const currentWf = (current.workflow_state as Record<string, unknown> | null) ?? {};
  const numDiscount =
    discountAmount != null && !isNaN(Number(discountAmount))
      ? Math.max(0, Math.round(Number(discountAmount) * 100) / 100)
      : 0;

  const updatedWf = pruneOversizedDataUrls({
    ...currentWf,
    discount_amount: numDiscount > 0 ? numDiscount : null,
  });

  const isCash = currentWf.sale_mode === "cash" || current.notes?.includes("[CASH_SALE]");
  const subtotal = Number(current.subtotal) || 0;
  const taxAmount = isCash ? 0 : Number(current.tax_amount) || 0;
  const newTotal = Math.max(0, Math.round((subtotal + taxAmount - numDiscount) * 100) / 100);

  const { data, error } = await getDb()
    .from("quotes")
    .update({
      workflow_state: updatedWf,
      total: newTotal,
    } as never)
    .eq("id", quoteId)
    .select(SELECT_WITH_JOINS)
    .single();

  if (error || !data) throw new AppError(mapDbError(error));

  // Maintain audit trail in activity_log
  try {
    await getDb()
      .from("activity_log")
      .insert({
        entity_type: "quote",
        entity_id: quoteId,
        action: "note_added",
        old_value: { total: current.total, discount: currentWf.discount_amount ?? 0 },
        new_value: {
          action: "discount_applied",
          discount_amount: numDiscount,
          new_total: newTotal,
          note:
            numDiscount > 0
              ? `Negotiated lumpsum discount of ₹${numDiscount.toLocaleString("en-IN")} applied. Total revised to ₹${newTotal.toLocaleString("en-IN")}.`
              : `Negotiated lumpsum discount removed. Total restored to ₹${newTotal.toLocaleString("en-IN")}.`,
        },
      } as never);
  } catch (err) {
    console.warn("[quotes] non-fatal activity_log error on updateQuoteDiscount:", err);
  }

  return reconcileQuoteItem(data as QuoteListItem, true) as QuoteRow;
}
