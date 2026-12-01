/**
 * Public Site Settings API Route
 *
 * Provides high-speed, direct HTTP access to public site settings for both
 * anonymous visitors on stonetech.in and authenticated staff in the CMS.
 *
 * Uses supabaseAdmin (service role) on the server to read and persist:
 * - website_catalog_order (custom drag & drop sequence)
 * - website_catalog_items (custom products uploaded or edited)
 * - website_catalog_prices (custom prices / benchmarks)
 * - website_deleted_product_ids (products hidden or removed)
 * - website_landing_content (custom copy and section text)
 * - google_rating, reviews, etc.
 */
import { createFileRoute } from "@tanstack/react-router";
import { SITE_SETTINGS_DEFAULTS } from "@/lib/site-settings/types";

export const Route = createFileRoute("/api/public/site-settings")({
  server: {
    handlers: {
      GET: async () => {
        try {
          const { loadCachedPublicSiteSettings } =
            await import("@/lib/site-settings/site-settings.functions");
          const settings = await loadCachedPublicSiteSettings();

          return Response.json(settings, {
            headers: {
              "Cache-Control": "public, max-age=30, s-maxage=300, stale-while-revalidate=900",
            },
          });
        } catch (err) {
          console.warn("[api/public/site-settings] GET error:", err);
          return Response.json(SITE_SETTINGS_DEFAULTS, {
            status: 200,
            headers: {
              "Cache-Control": "no-store",
            },
          });
        }
      },

      POST: async ({ request }) => {
        try {
          const body = (await request.json()) as { key?: string; value?: unknown };
          const { key, value } = body;

          if (!key || typeof key !== "string") {
            return Response.json({ error: "Missing or invalid 'key'" }, { status: 400 });
          }

          const { invalidatePublicSiteSettingsCache } =
            await import("@/lib/site-settings/site-settings.functions");
          invalidatePublicSiteSettingsCache();

          const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

          // Upsert into app_settings with 'site.' prefix
          const { error: appErr } = await supabaseAdmin.from("app_settings" as never).upsert(
            {
              key: `site.${key}`,
              value: value as never,
              description: `Site setting for ${key}`,
              updated_at: new Date().toISOString(),
            } as never,
            { onConflict: "key" },
          );

          if (appErr) {
            console.warn("[api/public/site-settings] app_settings error:", appErr.message);
          }

          // Also mirror legacy key if website_landing_content
          if (key === "website_landing_content") {
            try {
              await supabaseAdmin.from("app_settings" as never).upsert(
                {
                  key: "website.landing_content",
                  value: value as never,
                  description: "Public Website Landing Page Matter & CMS Content",
                  updated_at: new Date().toISOString(),
                } as never,
                { onConflict: "key" },
              );
            } catch {
              /* ignore */
            }
          }

          return Response.json({ success: true });
        } catch (err) {
          console.warn("[api/public/site-settings] POST error:", err);
          return Response.json({ error: String(err) }, { status: 500 });
        }
      },
    },
  },
});
