import type { ParsedAccountRow } from "./parser";

const DRAFT_KEY = "stos_main_accounts_import_draft_v1";

export interface MainAccountsDraft {
  sourceName: string;
  importedAt: string;
  rows: ParsedAccountRow[];
}

export function loadMainAccountsDraft(): MainAccountsDraft | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(DRAFT_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as MainAccountsDraft;
    if (!parsed || !Array.isArray(parsed.rows)) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function saveMainAccountsDraft(draft: MainAccountsDraft): void {
  if (typeof window === "undefined") return;
  try {
    // Strip transient blob: URLs before serializing to localStorage
    const serializable: MainAccountsDraft = {
      ...draft,
      rows: draft.rows.map((r) => ({
        ...r,
        attachmentUrl: r.attachmentUrl?.startsWith("blob:") ? undefined : r.attachmentUrl,
      })),
    };
    window.localStorage.setItem(DRAFT_KEY, JSON.stringify(serializable));
  } catch {
    // Ignore storage quota errors
  }
}

export function clearMainAccountsDraft(): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(DRAFT_KEY);
  } catch {
    // Ignore
  }
}
