import { Capacitor } from "@capacitor/core";
import { useEffect, useState } from "react";

export const STOS_ANDROID_APK_VERSION = "v1.9.0";
export const STOS_ANDROID_APK_URL =
  "https://github.com/stonetechos/stone-flow-hub/releases/download/v1.9.0/stonetechos.apk";

export interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
}

export interface BrowserDownloadCapabilities {
  isNative: boolean;
  isStandalone: boolean;
  isAndroid: boolean;
  isIOS: boolean;
  isMacSafari: boolean;
}

export function getBrowserDownloadCapabilities(): BrowserDownloadCapabilities {
  if (typeof window === "undefined") {
    return {
      isNative: false,
      isStandalone: false,
      isAndroid: false,
      isIOS: false,
      isMacSafari: false,
    };
  }

  const ua = navigator.userAgent || "";
  const isNative = Capacitor.isNativePlatform();
  const isStandalone =
    (typeof window.matchMedia === "function" &&
      window.matchMedia("(display-mode: standalone)").matches) ||
    (window.navigator as unknown as { standalone?: boolean }).standalone === true;

  const isAndroid = /Android/i.test(ua);
  const isIOS =
    /iPhone|iPad|iPod/i.test(ua) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const isMacSafari =
    !isIOS && /Macintosh/i.test(ua) && /Safari/i.test(ua) && !/Chrome|Chromium|Edg/i.test(ua);

  return {
    isNative,
    isStandalone,
    isAndroid,
    isIOS,
    isMacSafari,
  };
}

let deferredPromptGlobal: BeforeInstallPromptEvent | null = null;
const promptListeners = new Set<(ev: BeforeInstallPromptEvent | null) => void>();
let listenerInstalled = false;

function ensureInstallPromptListener() {
  if (listenerInstalled || typeof window === "undefined") return;
  listenerInstalled = true;
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    deferredPromptGlobal = e as BeforeInstallPromptEvent;
    promptListeners.forEach((cb) => cb(deferredPromptGlobal));
  });
  window.addEventListener("appinstalled", () => {
    deferredPromptGlobal = null;
    promptListeners.forEach((cb) => cb(null));
  });
}

export function usePwaInstallPrompt() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(
    deferredPromptGlobal,
  );

  useEffect(() => {
    ensureInstallPromptListener();
    promptListeners.add(setDeferredPrompt);
    return () => {
      promptListeners.delete(setDeferredPrompt);
    };
  }, []);

  const promptInstall = async (): Promise<"accepted" | "dismissed" | "unavailable"> => {
    if (!deferredPrompt) return "unavailable";
    await deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    if (outcome === "accepted") {
      deferredPromptGlobal = null;
      setDeferredPrompt(null);
    }
    return outcome;
  };

  return {
    canPromptInstall: !!deferredPrompt,
    promptInstall,
  };
}
