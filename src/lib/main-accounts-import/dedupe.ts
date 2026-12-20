import { supabase } from "@/integrations/supabase/client";
import type { ParsedAccountRow } from "./parser";

const IMPORTED_FPS_KEY = "stos_main_accounts_imported_fps_v1";

/**
 * Computes a deterministic, collision-resistant fingerprint for a WhatsApp message
 * so re-importing overlapping chat exports never creates duplicate entries.
 */
export function computeMessageFingerprint(params: {
  entryDate: string;
  rawTimestamp: string;
  sender: string;
  rawMessage: string;
  attachmentName?: string;
}): string {
  const canonical = [
    params.entryDate.trim(),
    params.rawTimestamp.trim().toLowerCase(),
    params.sender.trim().toLowerCase(),
    params.rawMessage.replace(/\s+/g, " ").trim().toLowerCase(),
    (params.attachmentName ?? "").trim().toLowerCase(),
  ].join("|");

  // Dual 32-bit FNV-1a hashes combined into a 16-char hex fingerprint
  let h1 = 0x811c9dc5;
  let h2 = 0x811c9dc5;
  for (let i = 0; i < canonical.length; i++) {
    const c = canonical.charCodeAt(i);
    h1 ^= c;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= c + i;
    h2 = Math.imul(h2, 0x01000193);
  }
  return `${(h1 >>> 0).toString(16).padStart(8, "0")}${(h2 >>> 0).toString(16).padStart(8, "0")}`;
}

export function loadLocalImportedFingerprints(): Set<string> {
  if (typeof window === "undefined") return new Set();
  try {
    const raw = window.localStorage.getItem(IMPORTED_FPS_KEY);
    if (!raw) return new Set();
    const arr = JSON.parse(raw) as unknown;
    return Array.isArray(arr) ? new Set(arr.map(String)) : new Set();
  } catch {
    return new Set();
  }
}

export function saveLocalImportedFingerprints(fps: Iterable<string>): void {
  if (typeof window === "undefined") return;
  try {
    const existing = loadLocalImportedFingerprints();
    for (const fp of fps) {
      if (fp) existing.add(fp);
    }
    // Cap at 5,000 most recent fingerprints to stay well within localStorage limits
    const arr = Array.from(existing).slice(-5000);
    window.localStorage.setItem(IMPORTED_FPS_KEY, JSON.stringify(arr));
  } catch {
    // Ignore storage errors
  }
}

function extractFpTagsFromText(text: string | null | undefined, out: Set<string>): void {
  if (!text) return;
  const matches = text.matchAll(/\[WA-FP:([a-f0-9]{8,24})\]/gi);
  for (const m of matches) {
    out.add(m[1].toLowerCase());
  }
}

/**
 * Fetches all `[WA-FP:...]` fingerprints already committed to Supabase across
 * receipts, vendor_payments, business_expenses, and installation_ledger.
 */
export async function fetchPostedDatabaseFingerprints(): Promise<Set<string>> {
  const fps = loadLocalImportedFingerprints();
  try {
    const [rcptRes, vpRes, expRes, agRes] = await Promise.all([
      supabase.from("receipts").select("remarks").ilike("remarks", "%[WA-FP:%").limit(2000),
      supabase.from("vendor_payments").select("notes").ilike("notes", "%[WA-FP:%").limit(2000),
      supabase
        .from("business_expenses" as never)
        .select("notes")
        .ilike("notes" as never, "%[WA-FP:%" as never)
        .limit(2000),
      supabase
        .from("installation_ledger" as never)
        .select("notes")
        .ilike("notes" as never, "%[WA-FP:%" as never)
        .limit(2000),
    ]);

    for (const r of (rcptRes.data ?? []) as Array<{ remarks?: string | null }>) {
      extractFpTagsFromText(r.remarks, fps);
    }
    for (const r of (vpRes.data ?? []) as Array<{ notes?: string | null }>) {
      extractFpTagsFromText(r.notes, fps);
    }
    for (const r of (expRes.data ?? []) as Array<{ notes?: string | null }>) {
      extractFpTagsFromText(r.notes, fps);
    }
    for (const r of (agRes.data ?? []) as Array<{ notes?: string | null }>) {
      extractFpTagsFromText(r.notes, fps);
    }
  } catch {
    // Non-fatal: still falls back to localStorage fingerprints
  }
  return fps;
}

export function deduplicateParsedRows(
  incoming: ParsedAccountRow[],
  knownFingerprints: Set<string>,
  existingDraftRows: ParsedAccountRow[] = [],
): {
  freshRows: ParsedAccountRow[];
  duplicateRows: ParsedAccountRow[];
} {
  const seen = new Set<string>(knownFingerprints);
  for (const r of existingDraftRows) {
    if (r.fingerprint) seen.add(r.fingerprint);
  }

  const freshRows: ParsedAccountRow[] = [];
  const duplicateRows: ParsedAccountRow[] = [];

  for (const row of incoming) {
    const fp = row.fingerprint;
    if (fp && seen.has(fp)) {
      duplicateRows.push({ ...row, isDuplicate: true, selected: false });
    } else {
      if (fp) seen.add(fp);
      freshRows.push(row);
    }
  }

  return { freshRows, duplicateRows };
}
