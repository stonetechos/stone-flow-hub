import { Capacitor } from "@capacitor/core";
import { isCapacitorAppOrigin } from "@/lib/capacitor/server-origin-allowlist";
import { getStoredAuthSessionSync, isStoredSessionValid } from "@/lib/auth/stored-session";

/**
 * Returns true when `/` was launched from an installed STOS shell
 * (native Capacitor APK, installed Chrome/Edge WebAPK in standalone display
 * mode, iOS Home Screen standalone app, or explicit `?source=pwa` launch),
 * unless the user explicitly requested `?website=1`.
 *
 * Normal browser visits to `www.stonetech.in` return false and render the
 * public Stone Tech website normally.
 */
export function isInstalledAppContext(win: Window = window): boolean {
  try {
    const params = new URLSearchParams(win.location.search);
    if (params.get("website") === "1") return false;

    if (Capacitor.isNativePlatform()) return true;
    if (isCapacitorAppOrigin(win.location.origin)) return true;
    if (import.meta.env.VITE_CAPACITOR_BUILD === "true") return true;

    const isStandaloneDisplay =
      typeof win.matchMedia === "function" && win.matchMedia("(display-mode: standalone)").matches;
    const isIosStandalone =
      (win.navigator as unknown as { standalone?: boolean })?.standalone === true;
    const isPwaSource = params.get("source") === "pwa";

    return isStandaloneDisplay || isIosStandalone || isPwaSource;
  } catch {
    return false;
  }
}

export function getInstalledAppEntryDestination(): "/dashboard" | "/auth" {
  const stored = getStoredAuthSessionSync();
  if (stored && isStoredSessionValid(stored)) {
    return "/dashboard";
  }
  return "/auth";
}
