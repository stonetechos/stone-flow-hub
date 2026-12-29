import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  Outlet,
  Link,
  createRootRouteWithContext,
  useRouter,
  HeadContent,
  Scripts,
} from "@tanstack/react-router";
import { useEffect, type ReactNode } from "react";
import { useTranslation } from "react-i18next";

import { installCapacitorServerFnFetchPatch } from "@/lib/capacitor/install-fetch-patch";
import { configureStatusBarForEdgeToEdge } from "@/lib/capacitor/status-bar";

import appCss from "../styles.css?url";
import { classifyFailure } from "../lib/errors";
import { installToastDiagnostics } from "@/lib/diagnostics/toast-diagnostics";
import { registerServiceWorker } from "@/lib/pwa/register-service-worker";
import { supabase } from "@/integrations/supabase/client";
import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { ViewportDebugPanel } from "@/components/debug/ViewportDebugPanel";
import { getSupabaseConfigStatus } from "@/lib/env/config-status";
import { ConfigurationRequiredScreen } from "@/components/global/ConfigurationRequiredScreen";
import { consumeManagedSignOut } from "@/lib/auth/managed-sign-out";
import "@/lib/i18n";
import { IndicDomAutoTranslator } from "@/lib/i18n/dom-translator";
import { isChunkLoadError, recoverFromChunkError } from "@/lib/router/chunk-recovery";
import { applyTheme, readInitialTheme, removeThemes } from "@/components/global/ThemeSwitcher";

// Installs the Capacitor server-fn fetch patch (no-op outside the
// Capacitor build — see that file for why this exists). Called at
// module scope, before the router (and therefore any route loader's
// server-fn calls) is created.
installCapacitorServerFnFetchPatch();
// Fire-and-forget — unlike the fetch patch this has no ordering
// requirement against anything else on this page (it's a no-op outside
// the native shell either way), so it doesn't need to block module
// evaluation. Kicked off here rather than inside a component effect to
// start as early as possible and avoid a visible flash of non-edge-to-edge
// layout on cold start.
void configureStatusBarForEdgeToEdge();

function NotFoundComponent() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-7xl font-bold text-foreground">404</h1>
        <h2 className="mt-4 text-xl font-semibold text-foreground">Page not found</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          The page you're looking for doesn't exist or has been moved.
        </p>
        <div className="mt-6">
          <Link
            to="/"
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            Go home
          </Link>
        </div>
      </div>
    </div>
  );
}

function ErrorComponent({ error, reset }: { error: Error; reset: () => void }) {
  console.error(error);
  const router = useRouter();
  const isChunkError = isChunkLoadError(error);

  useEffect(() => {
    if (isChunkError) {
      recoverFromChunkError();
    }
  }, [isChunkError]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-xl font-semibold tracking-tight text-foreground">
          {isChunkError ? "New version of STOS available" : "This page didn't load"}
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          {isChunkError
            ? "A newer version of STOS was just published. Please reload the page to load the latest release."
            : "Something went wrong on our end. Try again, or head back home."}
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <button
            onClick={() => {
              if (isChunkError) {
                recoverFromChunkError(true);
                return;
              }
              router.invalidate();
              reset();
            }}
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            {isChunkError ? "Reload" : "Try again"}
          </button>
          <a
            href="/"
            className="inline-flex items-center justify-center rounded-md border border-input bg-background px-4 py-2 text-sm font-medium text-foreground transition-colors hover:bg-accent"
          >
            Go home
          </a>
        </div>
      </div>
    </div>
  );
}

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      {
        name: "viewport",
        content:
          "width=device-width, initial-scale=1.0, maximum-scale=5.0, viewport-fit=cover, interactive-widget=resizes-content",
      },
      { title: "Stone Tech — Architectural Stone Atelier" },
      {
        name: "description",
        content:
          "Stone Tech - Architectural Natural Stone Atelier, Ahmedabad. Premium Flexible Stone Veneer, Custom 3D Cladding, CNC Mandir Murals & Italian Marble.",
      },
      {
        name: "keywords",
        content:
          "natural stone wall cladding, flexible stone veneer ahmedabad, gwalior mint sandstone, italian marble supplier india, cnc stone temple mandir, stone fabrication erp, dry mechanical cladding ahmedabad",
      },
      { name: "author", content: "Stone Tech" },
      // PWA metadata and theme color
      { name: "theme-color", content: "#015474" },
      { name: "mobile-web-app-capable", content: "yes" },
      { name: "apple-mobile-web-app-capable", content: "yes" },
      { name: "apple-mobile-web-app-status-bar-style", content: "default" },
      { name: "apple-mobile-web-app-title", content: "STOS" },
      {
        property: "og:title",
        content: "Stone Tech - Architectural Stone Atelier & Catalogues",
      },
      {
        property: "og:description",
        content:
          "Explore & download verified architectural catalogues (Wall Cladding, Ultra-Thin Stone Veneer, Glass Bricks, Flexible Clay Veneers & Stone Pebbles) in English, Hindi & Gujarati.",
      },
      { property: "og:type", content: "website" },
      { property: "og:site_name", content: "Stone Tech" },
      {
        property: "og:image",
        content: "https://stonetech.in/branding/stone-tech-og-banner.png?v=5",
      },
      { property: "og:image:width", content: "1200" },
      { property: "og:image:height", content: "630" },
      { name: "twitter:card", content: "summary_large_image" },
      {
        name: "twitter:title",
        content: "Stone Tech - Architectural Stone Atelier & Catalogues",
      },
      {
        name: "twitter:description",
        content:
          "Explore & download verified architectural catalogues (Wall Cladding, Ultra-Thin Stone Veneer, Glass Bricks, Flexible Clay Veneers & Stone Pebbles) in English, Hindi & Gujarati.",
      },
      {
        name: "twitter:image",
        content: "https://stonetech.in/branding/stone-tech-og-banner.png?v=5",
      },
    ],
    links: [
      { rel: "stylesheet", href: appCss },
      { rel: "preconnect", href: "https://fonts.googleapis.com" },
      { rel: "preconnect", href: "https://fonts.gstatic.com", crossOrigin: "anonymous" },
      {
        rel: "preload",
        as: "style",
        href: "https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:ital,wght@0,400;0,500;0,600;0,700;0,800;1,400&family=Inter:wght@400;500;600;700&family=Outfit:wght@500;600;700;800&family=Caveat:wght@500;600;700&family=Playfair+Display:ital,wght@0,600;0,700;1,600&display=swap",
      },
      // Canonical URL & PWA manifest
      { rel: "canonical", href: "https://stonetech.in" },
      { rel: "manifest", href: "/manifest.json" },
      { rel: "icon", href: "/favicon.png?v=6", type: "image/png" },
      { rel: "icon", href: "/icons/icon-192.png?v=6", sizes: "192x192", type: "image/png" },
      { rel: "apple-touch-icon", href: "/icons/apple-touch-icon.png?v=6" },
    ],
    scripts: [
      {
        type: "application/ld+json",
        children: JSON.stringify({
          "@context": "https://schema.org",
          "@type": "HomeAndConstructionBusiness",
          name: "Stone Tech - Architectural Natural Stone Atelier",
          image: "https://stonetech.in/branding/stone-tech-og-banner.png?v=4",
          "@id": "https://stonetech.in/#organization",
          url: "https://stonetech.in",
          telephone: "+91-9876543210",
          priceRange: "₹₹₹",
          address: {
            "@type": "PostalAddress",
            streetAddress: "StoneTech Experience Centre, SG Highway / Bodakdev",
            addressLocality: "Ahmedabad",
            addressRegion: "Gujarat",
            postalCode: "380054",
            addressCountry: "IN",
          },
          geo: {
            "@type": "GeoCoordinates",
            latitude: 23.0378,
            longitude: 72.5186,
          },
          openingHoursSpecification: {
            "@type": "OpeningHoursSpecification",
            dayOfWeek: ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"],
            opens: "09:30",
            closes: "19:00",
          },
          sameAs: [
            "https://www.linkedin.com/company/stonetech-in",
            "https://www.instagram.com/stonetech.ahmedabad",
          ],
          knowsAbout: [
            "Flexible Stone Veneer",
            "3D Wall Cladding",
            "CNC Temple Murals & Mandirs",
            "Italian Marble Dry-Lay",
            "Gwalior Mint Sandstone",
          ],
        }),
      },
    ],
  }),
  shellComponent: RootShell,
  component: RootComponent,
  notFoundComponent: NotFoundComponent,
  errorComponent: ErrorComponent,
});

function RootShell({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <head>
        <HeadContent />
        <script
          dangerouslySetInnerHTML={{
            __html: `(function(){
              try {
                if (window.location.pathname === '/') {
                  var p = new URLSearchParams(window.location.search);
                  if (p.get('website') !== '1') {
                    var cap = window.location.protocol === 'capacitor:' || (window.location.protocol === 'https:' && window.location.hostname === 'localhost' && !window.location.port);
                    var pwa = (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) || window.navigator.standalone === true || p.get('source') === 'pwa';
                    if (cap || pwa) {
                      var target = '/auth?flow=signin';
                      var now = Math.floor(Date.now() / 1000);
                      for (var i = 0; i < window.localStorage.length; i++) {
                        var k = window.localStorage.key(i);
                        if (k && k.indexOf('sb-') === 0 && k.slice(-11) === '-auth-token') {
                          var raw = JSON.parse(window.localStorage.getItem(k) || 'null');
                          var s = raw && (raw.user ? raw : raw.currentSession);
                          if (s && s.user && s.user.id && (!s.expires_at || s.expires_at > now)) {
                            target = '/dashboard';
                            break;
                          }
                        }
                      }
                      window.location.replace(target);
                      return;
                    }
                  }
                }
              } catch(e) {}
            })();`,
          }}
        />
        <script
          dangerouslySetInnerHTML={{
            __html: `(function(){
              try {
                var l = document.createElement('link');
                l.rel = 'stylesheet';
                l.href = 'https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:ital,wght@0,400;0,500;0,600;0,700;0,800;1,400&family=Inter:wght@400;500;600;700&family=Outfit:wght@500;600;700;800&family=Caveat:wght@500;600;700&family=Playfair+Display:ital,wght@0,600;0,700;1,600&display=swap';
                document.head.appendChild(l);
              } catch(e) {}
            })();`,
          }}
        />
        <noscript>
          <link
            rel="stylesheet"
            href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:ital,wght@0,400;0,500;0,600;0,700;0,800;1,400&family=Inter:wght@400;500;600;700&family=Outfit:wght@500;600;700;800&family=Caveat:wght@500;600;700&family=Playfair+Display:ital,wght@0,600;0,700;1,600&display=swap"
          />
        </noscript>
      </head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  );
}

function RootComponent() {
  const { t, i18n } = useTranslation();
  const { queryClient } = Route.useRouteContext();
  const router = useRouter();

  useEffect(() => {
    document.title = t("brand.fullTitle", "Stone Tech — Architectural Stone Atelier");
    document.documentElement.lang = i18n.language || "en";
  }, [t, i18n.language]);

  // Dynamically enforce that STOS themes only apply to internal software operations, never to public website
  useEffect(() => {
    try {
      const path = router.state.location.pathname;
      const isPublic =
        path === "/" ||
        path.startsWith("/careers") ||
        path === "/pay" ||
        path.startsWith("/pay/") ||
        path.startsWith("/track") ||
        path.startsWith("/inquiry") ||
        path.startsWith("/auth");
      if (isPublic) {
        removeThemes();
      } else {
        applyTheme(readInitialTheme());
      }
    } catch {
      /* ignore */
    }
  }, [router.state.location.pathname]);
  // Computed once (module-level memoized in
  // config-status.ts), checked here before any child route mounts. When
  // misconfigured, the effects below skip touching `supabase` entirely and
  // the component renders the global configuration screen instead of
  // `<Outlet/>` — no page ever gets a chance to render its own "Missing
  // Supabase environment variable(s)" error.
  const configStatus = getSupabaseConfigStatus();

  useEffect(() => {
    void installToastDiagnostics();
    registerServiceWorker();

    // Guard against unhandled chunk load errors when a new deployment is shipped
    const onPreloadError = (e: Event) => {
      // When a chunk import fails (e.g. after a production deploy), attempt auto-recovery.
      // recoverFromChunkError() is throttled and limited to 1 auto-reload per tab session.
      const recovered = recoverFromChunkError();
      if (recovered) {
        e.preventDefault();
        return;
      }
      // If auto-recovery was throttled or already attempted this session,
      // do NOT call e.preventDefault()! That allows Vite to throw the chunk load
      // error so TanStack Router's error boundary catches it and displays the
      // update/reload screen rather than crashing with "e[t??'default']".
      console.warn("[router] Chunk preload failed and auto-reload was throttled:", e);
    };
    const onUnhandledRejection = (e: PromiseRejectionEvent) => {
      if (isChunkLoadError(e.reason)) {
        e.preventDefault();
        recoverFromChunkError();
      }
    };
    window.addEventListener("vite:preloadError", onPreloadError);
    window.addEventListener("unhandledrejection", onUnhandledRejection);
    return () => {
      window.removeEventListener("vite:preloadError", onPreloadError);
      window.removeEventListener("unhandledrejection", onUnhandledRejection);
    };
  }, []);

  useEffect(() => {
    if (!configStatus.ok) return;
    let activeUserId: string | null = null;
    try {
      for (let i = 0; i < window.localStorage.length; i++) {
        const k = window.localStorage.key(i);
        if (k && k.startsWith("sb-") && k.endsWith("-auth-token")) {
          const raw = JSON.parse(window.localStorage.getItem(k) || "null");
          const s = raw && (raw.user ? raw : raw.currentSession);
          if (s?.user?.id) {
            activeUserId = s.user.id;
            break;
          }
        }
      }
    } catch {
      // ignore storage read error
    }
    let syncTimer: ReturnType<typeof setTimeout> | null = null;
    const { data: sub } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === "SIGNED_OUT") {
        activeUserId = null;
        if (syncTimer) {
          clearTimeout(syncTimer);
          syncTimer = null;
        }
        // Navigate first on sign-out to prevent flash of unauthenticated error boundaries.
        // already on /auth, so nothing will unmount the tree for us).
        // One exception to all of the above: when a route signed the user
        // out itself in order to redirect somewhere specific (see
        // `lib/auth/managed-sign-out.ts`), a full-page replace here would
        // win the race and throw that destination away. Cancel the queries
        // so nothing refetches against a dead token, and let the route's
        // own redirect unmount the tree.
        if (consumeManagedSignOut()) {
          void queryClient.cancelQueries();
          return;
        }
        const onAuthPage =
          typeof window !== "undefined" && window.location.pathname.startsWith("/auth");
        if (!onAuthPage && typeof window !== "undefined") {
          window.location.replace("/auth");
          return;
        }
        void queryClient.cancelQueries();
        queryClient.clear();
        router.invalidate();
        return;
      }
      if (event === "SIGNED_IN" || event === "USER_UPDATED") {
        const nextUserId = session?.user?.id ?? null;
        const userChanged = nextUserId !== activeUserId;
        activeUserId = nextUserId;
        if (event === "USER_UPDATED" || userChanged) {
          router.invalidate();
          queryClient.invalidateQueries();
        }
        void import("@/lib/notifications/channels/android").then((m) => m.syncDevicePushToken());
        if (event === "SIGNED_IN" && !syncTimer) {
          syncTimer = setTimeout(() => {
            syncTimer = null;
            void import("@/lib/main-accounts-import/auto-sync")
              .then((m) => m.syncMainAccountsGroupOnLogin())
              .then((res) => {
                if (res.addedCount > 0) {
                  void import("sonner").then(({ toast }) =>
                    toast.success(
                      `Main Accounts Group: ${res.addedCount} new WhatsApp entries synced into datasheet.`,
                    ),
                  );
                }
              })
              .catch(() => {});
          }, 3500);
        }
      }
    });
    return () => {
      if (syncTimer) clearTimeout(syncTimer);
      sub.subscription.unsubscribe();
    };
  }, [router, queryClient, configStatus.ok]);

  if (!configStatus.ok) {
    return <ConfigurationRequiredScreen missing={configStatus.missing} />;
  }

  return (
    <QueryClientProvider client={queryClient}>
      <TooltipProvider delayDuration={200}>
        <IndicDomAutoTranslator />
        <Outlet />
        {/* closeButton: lets a toast be dismissed immediately (an X
          appears on hover) instead of waiting out its auto-dismiss timer
          — requested for the danger/overdue toasts DangerNotifications.tsx
          fires, which sit for up to 10s otherwise. */}
        <Toaster richColors position="top-right" closeButton />
        {import.meta.env.DEV ? <ViewportDebugPanel /> : null}
      </TooltipProvider>
    </QueryClientProvider>
  );
}
