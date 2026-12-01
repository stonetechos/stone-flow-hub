import { DEMO_COMPANY_NAME, isDemoModeClient } from "@/lib/demo/brand";

export interface WhatsappDeviceSession {
  isLinked: boolean;
  phoneNumber: string;
  accountName: string;
  platform: string;
  linkedAt: string | null;
  lastActiveAt: string | null;
  suppressCalls: boolean;
}

export const OFFICIAL_STONE_TECH_WHATSAPP = "+91 77420 90866";
export const OFFICIAL_DEMO_WHATSAPP = "+91 98250 00000";

export function getOfficialWhatsappNumber(): string {
  return isDemoModeClient() ? OFFICIAL_DEMO_WHATSAPP : OFFICIAL_STONE_TECH_WHATSAPP;
}

const STORAGE_KEY = "stos_whatsapp_linked_device_v1";
const DEMO_STORAGE_KEY = "stos_whatsapp_linked_device_demo_v1";

function activeStorageKey(): string {
  return isDemoModeClient() ? DEMO_STORAGE_KEY : STORAGE_KEY;
}

export function getStoredDeviceSession(): WhatsappDeviceSession {
  const isDemo = isDemoModeClient();
  const officialPhone = getOfficialWhatsappNumber();
  const key = activeStorageKey();
  try {
    const raw = localStorage.getItem(key);
    if (raw) {
      const parsed = JSON.parse(raw) as WhatsappDeviceSession;
      if (isDemo) {
        if (
          parsed.phoneNumber === OFFICIAL_STONE_TECH_WHATSAPP ||
          parsed.accountName.toLowerCase().includes("stone tech")
        ) {
          const resetDemo: WhatsappDeviceSession = {
            ...parsed,
            phoneNumber: OFFICIAL_DEMO_WHATSAPP,
            accountName: `${DEMO_COMPANY_NAME} Atelier`,
          };
          saveStoredDeviceSession(resetDemo);
          return resetDemo;
        }
      } else if (parsed.isLinked && (!parsed.phoneNumber || parsed.phoneNumber.includes("98791"))) {
        // Auto-migrate legacy placeholder numbers (e.g. 98791 23456) to official Stone Tech WhatsApp
        parsed.phoneNumber = OFFICIAL_STONE_TECH_WHATSAPP;
        saveStoredDeviceSession(parsed);
      }
      return parsed;
    }
  } catch {
    // fallback
  }
  return {
    isLinked: true,
    phoneNumber: officialPhone,
    accountName: isDemo ? `${DEMO_COMPANY_NAME} Atelier` : "Stone Tech Architectural Atelier",
    platform: "macOS Web Session (Multi-Device Engine)",
    linkedAt: "2026-11-20T10:00:00Z",
    lastActiveAt: new Date().toISOString(),
    suppressCalls: true,
  };
}

export function saveStoredDeviceSession(session: WhatsappDeviceSession): void {
  try {
    localStorage.setItem(activeStorageKey(), JSON.stringify(session));
  } catch {
    // ignore
  }
}
