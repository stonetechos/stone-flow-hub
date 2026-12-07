/**
 * Service worker registration (Phase G.10A: PWA Foundation).
 *
 * Called once from the root shell (`src/routes/__root.tsx`), client-only.
 * Kept deliberately separate from that file so root stays about routing
 * concerns, matching how other cross-cutting client setup (toast
 * diagnostics, error reporting) is split into `src/lib/*` there already.
 */
import { toast } from "sonner";
import { listPendingOperations } from "@/lib/pwa/sync-queue";
import { isCapacitorAppOrigin } from "@/lib/capacitor/server-origin-allowlist";

const SW_CACHE_VERSION = "stos-101";
let registered = false;

export function registerServiceWorker(): void {
  if (registered) return;
  if (typeof window === "undefined") return; // SSR guard
  if (!("serviceWorker" in navigator)) return;
  // The packaged Capacitor app serves the same bundle — `public/sw.js`
  // included — from its own WebView origin, where a service worker has
  // nothing useful to do: the assets are already local, and the store
  // handles updates. What it can do is get in the way. The offline
  // fallback becomes unreachable (the WebView's navigations are file-backed,
  // not network-backed), and the update prompt and controllerchange reload
  // below fire against an app that was never fetched over the network. Two
  // caching layers with different lifetimes over one set of files is a
  // source of stale-shell bugs and nothing else.
  if (isCapacitorAppOrigin(window.location.origin)) return;
  registered = true;

  // Purge any stale legacy caches (like old stos-pages-* caches) immediately on boot
  if ("caches" in window) {
    void caches.keys().then((keys) => {
      for (const key of keys) {
        if (
          key.startsWith("stos-pages-") ||
          (key.startsWith("stos-static-") && key !== `stos-static-${SW_CACHE_VERSION}`)
        ) {
          void caches.delete(key);
        }
      }
    });
  }

  window.addEventListener("load", () => {
    const hadControllerAtBoot = Boolean(navigator.serviceWorker.controller);

    void navigator.serviceWorker
      .register("/sw.js", { scope: "/" })
      .then((registration) => {
        // Proactively check for an updated worker on page load
        void registration.update();

        // Throttle tab-focus update checks to at most once every 5 minutes
        let lastUpdateCheck = Date.now();
        document.addEventListener("visibilitychange", () => {
          if (document.visibilityState === "visible") {
            const now = Date.now();
            if (now - lastUpdateCheck > 5 * 60 * 1000) {
              lastUpdateCheck = now;
              void registration.update();
            }
          }
        });

        registration.addEventListener("updatefound", () => {
          const installing = registration.installing;
          if (!installing) return;
          installing.addEventListener("statechange", () => {
            if (installing.state === "installed" && navigator.serviceWorker.controller) {
              // New version is installed and will control subsequent visits/tabs naturally
              console.info("[pwa] New service worker version cached.");
            }
          });
        });
      })
      .catch((err) => console.warn("[pwa] service worker registration failed", err));

    // When the service worker swaps controllers over an already-open tab, surface a
    // non-disruptive 1-click Reload prompt (never force-reload automatically, which would
    // drop unsaved form inputs or cause refresh loops).
    let updatePrompted = false;
    navigator.serviceWorker.addEventListener("controllerchange", () => {
      console.info("[pwa] Active service worker controller changed.");
      if (!hadControllerAtBoot || updatePrompted) return;
      updatePrompted = true;
      toast.info("A new STOS update is ready — click Reload to load the latest version.", {
        id: "stos-sw-update",
        duration: Infinity,
        action: {
          label: "Reload",
          onClick: () => window.location.reload(),
        },
      });
    });

    navigator.serviceWorker.addEventListener("message", (event) => {
      if (event.data?.type === "FLUSH_PENDING_OPS") {
        void listPendingOperations().then((ops) => {
          if (ops.length > 0) {
            // Foundation-phase: no consumer drains this queue yet (see
            // src/lib/pwa/sync-queue.ts). Surface it instead of silently
            // dropping, so a future phase's outbox has something to hook
            // into and nothing is lost in the meantime.
            window.dispatchEvent(new CustomEvent("stos:pending-ops-flush", { detail: ops }));
          }
        });
      }
    });
  });
}
