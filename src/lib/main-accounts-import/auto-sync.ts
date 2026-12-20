import { listCustomers } from "@/lib/customers/api";
import { listVendors } from "@/lib/vendors/api";
import { listInstallationTeams } from "@/lib/installation/teams";
import { fetchPostedDatabaseFingerprints, deduplicateParsedRows } from "./dedupe";
import { loadMainAccountsDraft, saveMainAccountsDraft } from "./draft-store";
import {
  parseMainAccountsWhatsappChat,
  type DirectoryEntity,
  type ParsedAccountRow,
} from "./parser";

const AUTO_SYNC_BRIDGE_KEY = "stos_main_accounts_bridge_url_v1";
const LAST_SYNC_KEY = "stos_main_accounts_last_autosync_v1";

export function getAutoSyncBridgeUrl(): string {
  if (typeof window === "undefined") return "";
  return window.localStorage.getItem(AUTO_SYNC_BRIDGE_KEY) || "";
}

export function setAutoSyncBridgeUrl(url: string): void {
  if (typeof window === "undefined") return;
  const trimmed = url.trim();
  if (trimmed) {
    window.localStorage.setItem(AUTO_SYNC_KEY_SAFE(), trimmed);
  } else {
    window.localStorage.removeItem(AUTO_SYNC_KEY_SAFE());
  }
}

function AUTO_SYNC_KEY_SAFE(): string {
  return AUTO_SYNC_BRIDGE_KEY;
}

export function getLastAutoSyncAt(): string | null {
  if (typeof window === "undefined") return null;
  return window.localStorage.getItem(LAST_SYNC_KEY);
}

/**
 * Checks local synced WhatsApp CRM conversations ("Main Accounts Group") and any
 * configured WhatsApp Bridge URL for new messages, parses them, deduplicates
 * against both localStorage and Supabase `[WA-FP:...]` records, and merges
 * only brand-new entries into the persistent datasheet draft.
 */
export async function syncMainAccountsGroupOnLogin(): Promise<{
  addedCount: number;
  skippedDuplicates: number;
  totalDraftRows: number;
}> {
  if (typeof window === "undefined") {
    return { addedCount: 0, skippedDuplicates: 0, totalDraftRows: 0 };
  }

  const candidateTexts: string[] = [];

  // 1. Check synced WhatsApp CRM workspace conversations for "Main Accounts Group"
  try {
    const rawConvs =
      window.localStorage.getItem("stos_whatsapp_convs_v1") ||
      window.localStorage.getItem("stos_whatsapp_crm_convs_v1");
    if (rawConvs) {
      const convs = JSON.parse(rawConvs) as Array<{
        contactName?: string;
        messages?: Array<{ sender?: string; text?: string; timestamp?: string }>;
      }>;
      if (Array.isArray(convs)) {
        for (const c of convs) {
          if (c.contactName && c.contactName.toLowerCase().includes("main accounts")) {
            const lines = (c.messages ?? []).map(
              (m) =>
                `[${m.timestamp || "20/12/26, 12:00 PM"}] ${m.sender || "Team"}: ${m.text || ""}`,
            );
            if (lines.length > 0) candidateTexts.push(lines.join("\n"));
          }
        }
      }
    }
  } catch {
    // Ignore malformed local conversations
  }

  // 2. Check optional WhatsApp Bridge URL (e.g., local/cloud WhatsApp Web bridge exporting Main Accounts Group)
  const bridgeUrl = getAutoSyncBridgeUrl();
  if (bridgeUrl) {
    try {
      const res = await fetch(bridgeUrl, { headers: { Accept: "text/plain, application/json" } });
      if (res.ok) {
        const contentType = res.headers.get("content-type") || "";
        if (contentType.includes("application/json")) {
          const json = (await res.json()) as { chatText?: string; rawText?: string };
          if (json.chatText || json.rawText) {
            candidateTexts.push(json.chatText || json.rawText || "");
          }
        } else {
          const txt = await res.text();
          if (txt.trim()) candidateTexts.push(txt);
        }
      }
    } catch {
      // Bridge unreachable; non-fatal
    }
  }

  const existingDraft = loadMainAccountsDraft();
  const existingRows = existingDraft?.rows ?? [];

  if (candidateTexts.length === 0) {
    window.localStorage.setItem(LAST_SYNC_KEY, new Date().toISOString());
    return { addedCount: 0, skippedDuplicates: 0, totalDraftRows: existingRows.length };
  }

  const [custRows, vendRows, agencyRows, knownFps] = await Promise.all([
    listCustomers().catch(() => []),
    listVendors().catch(() => []),
    listInstallationTeams().catch(() => []),
    fetchPostedDatabaseFingerprints(),
  ]);

  const customers: DirectoryEntity[] = custRows.map((c) => ({
    id: c.id,
    name: c.name,
    code: c.customer_code,
    company: c.company_name,
    phone: c.primary_phone,
  }));
  const vendors: DirectoryEntity[] = vendRows.map((v) => ({
    id: v.id,
    name: v.company_name,
    code: v.vendor_code,
    company: v.contact_person,
    phone: v.mobile_number,
  }));
  const agencies: DirectoryEntity[] = agencyRows.map((a) => ({
    id: a.id,
    name: a.name,
    code: a.team_code,
    company: a.supervisor_name,
    phone: a.supervisor_phone,
  }));

  const parsedAll: ParsedAccountRow[] = [];
  for (const txt of candidateTexts) {
    parsedAll.push(
      ...parseMainAccountsWhatsappChat({
        rawText: txt,
        customers,
        vendors,
        agencies,
      }),
    );
  }

  const { freshRows, duplicateRows } = deduplicateParsedRows(parsedAll, knownFps, existingRows);
  window.localStorage.setItem(LAST_SYNC_KEY, new Date().toISOString());

  if (freshRows.length > 0) {
    const merged = [
      ...existingRows,
      ...freshRows.map((r, idx) => ({ ...r, seq: existingRows.length + idx + 1 })),
    ];
    saveMainAccountsDraft({
      sourceName: existingDraft?.sourceName || "Main Accounts Group (Auto-Synced)",
      importedAt: new Date().toISOString(),
      rows: merged,
    });
    return {
      addedCount: freshRows.length,
      skippedDuplicates: duplicateRows.length,
      totalDraftRows: merged.length,
    };
  }

  return {
    addedCount: 0,
    skippedDuplicates: duplicateRows.length,
    totalDraftRows: existingRows.length,
  };
}
