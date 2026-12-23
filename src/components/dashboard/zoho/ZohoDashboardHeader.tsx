import { RefreshCw, HelpCircle, Megaphone, Gauge } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { useDemoMode } from "@/lib/demo/context";
import { DEMO_COMPANY_UPPER } from "@/lib/demo/brand";
import { useAnnouncements } from "./announcements-state";

export type DashboardViewTab = "operations" | "announcements" | "help";

export function ZohoDashboardHeader({
  activeTab,
  onTabChange,
  onRefresh,
  isRefreshing,
}: {
  activeTab: DashboardViewTab;
  onTabChange: (tab: DashboardViewTab) => void;
  onRefresh: () => void;
  isRefreshing?: boolean;
}) {
  const { t } = useTranslation();
  const { isDemo } = useDemoMode();
  const { hasUnread } = useAnnouncements();
  return (
    <div className="card-3d-milky mb-4 sm:mb-6 p-3 sm:px-6 sm:py-5 w-full max-w-full overflow-hidden">
      {/* Top row: Company name + actions */}
      <div className="flex items-center justify-between gap-3 pb-3 sm:pb-4 flex-wrap sm:flex-nowrap">
        <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
          {isDemo ? (
            <div
              className="flex h-10 w-10 sm:h-12 sm:w-12 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#015474] to-[#006788] text-white font-display font-black text-sm sm:text-base shadow-md shadow-primary/15 border border-cyan-300/40 select-none notranslate"
              translate="no"
              data-no-translate="true"
            >
              MS
            </div>
          ) : (
            <div
              className="stos-app-mark flex h-12 w-12 sm:h-14 sm:w-14 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-white shadow-md shadow-primary/10 border border-border/80 ring-1 ring-primary/20"
              style={{
                colorScheme: "light",
                backgroundColor: "#ffffff",
                backgroundImage: "linear-gradient(135deg, #ffffff 0%, #ffffff 100%)",
              }}
            >
              <img
                src="/branding/stone-tech-logo.png"
                alt="Stone Tech"
                loading="eager"
                decoding="async"
                className="h-full w-full scale-[1.18] object-contain"
              />
            </div>
          )}
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 sm:gap-2 flex-wrap">
              <span className="font-display text-base sm:text-xl font-black tracking-tight text-engraved-title">
                {isDemo ? DEMO_COMPANY_UPPER : t("brand.companyName", "STONE TECH")}
              </span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0 ml-auto sm:ml-0">
          <Button
            variant="outline"
            size="sm"
            onClick={onRefresh}
            disabled={isRefreshing}
            className="engraved-well h-8 sm:h-9 gap-1.5 rounded-xl px-2.5 sm:px-3 text-xs font-bold uppercase tracking-[0.03em] text-engraved-blue shadow-xs transition-all hover:scale-[1.02] hover:border-primary/60 cursor-pointer"
            title={t("common.refresh", "Refresh")}
          >
            <RefreshCw className={cn("h-3.5 w-3.5", isRefreshing && "animate-spin text-primary")} />
            <span className="uppercase">
              {isRefreshing
                ? t("common.refreshing", "Refreshing...")
                : t("common.refresh", "Refresh")}
            </span>
          </Button>
        </div>
      </div>

      {/* Tabs Row — 3D Engraved Recessed Pill Bar */}
      <div className="engraved-well flex items-center gap-1 sm:gap-1.5 overflow-x-auto rounded-xl p-1 sm:p-1.5 text-xs sm:text-sm uppercase tracking-[0.02em] max-w-full">
        <button
          type="button"
          onClick={() => onTabChange("operations")}
          className={cn(
            "flex items-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 sm:px-3.5 py-1.5 font-bold uppercase tracking-[0.02em] transition-all shrink-0 cursor-pointer",
            activeTab === "operations"
              ? "bg-primary text-primary-foreground shadow-md shadow-primary/30 border-t border-white/30"
              : "text-slate-600 hover:bg-white hover:text-primary",
          )}
        >
          <Gauge className="h-4 w-4" />
          <span className="uppercase">
            {t("dashboard.zoho.operationsTab", "Operations Cockpit")}
          </span>
        </button>

        <button
          type="button"
          onClick={() => onTabChange("announcements")}
          className={cn(
            "flex items-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 sm:px-3.5 py-1.5 font-bold uppercase tracking-[0.02em] transition-all shrink-0 cursor-pointer",
            activeTab === "announcements"
              ? "bg-primary text-primary-foreground shadow-md shadow-primary/30 border-t border-white/30"
              : "text-slate-600 hover:bg-white hover:text-primary",
          )}
        >
          <Megaphone className="h-4 w-4" />
          <span className="uppercase">{t("dashboard.zoho.announcementsTab", "Announcements")}</span>
          {hasUnread && <span className="h-1.5 w-1.5 rounded-full bg-sidebar-ring" />}
        </button>

        <button
          type="button"
          onClick={() => onTabChange("help")}
          className={cn(
            "flex items-center gap-1.5 whitespace-nowrap rounded-lg px-2.5 sm:px-3.5 py-1.5 font-bold uppercase tracking-[0.02em] transition-all shrink-0 cursor-pointer",
            activeTab === "help"
              ? "bg-primary text-primary-foreground shadow-md shadow-primary/30 border-t border-white/30"
              : "text-slate-600 hover:bg-white hover:text-primary",
          )}
        >
          <HelpCircle className="h-4 w-4" />
          <span className="uppercase">{t("dashboard.zoho.helpTab", "Help")}</span>
        </button>
      </div>
    </div>
  );
}
