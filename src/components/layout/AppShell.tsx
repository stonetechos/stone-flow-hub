import { Link, useRouterState, useNavigate } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { initAndroidNotifications } from "@/lib/notifications/channels/android";
import {
  LogOut,
  Search,
  Menu,
  Plus,
  Minus,
  ChevronsLeft,
  ChevronsRight,
  User as UserIcon,
  Settings as SettingsIcon,
  Keyboard,
  Shield,
  ShieldCheck,
  LayoutDashboard,
  X,
  Globe,
  FileText,
  Truck,
  Languages,
  FlaskConical,
  Sliders,
  Pencil,
  RotateCcw,
  Copy,
  ExternalLink,
  MessageSquare,
  Radio,
  RefreshCw,
} from "lucide-react";
import { lazy, Suspense, useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetPortal,
  SheetOverlay,
  SheetTrigger,
  SheetTitle,
  SheetHeader,
} from "@/components/ui/sheet";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";

import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { NotificationsBell } from "@/components/global/NotificationsBell";
import { Breadcrumbs } from "@/components/global/Breadcrumbs";
import { LanguageToggle } from "@/components/global/LanguageToggle";
import { SUPPORTED_LANGUAGES, changeAppLanguage, type LangCode } from "@/lib/i18n";
import { useTranslation } from "react-i18next";
import { PageTransition } from "@/components/layout/PageTransition";
import { SyncStatusIndicator } from "@/components/layout/SyncStatusIndicator";
import { AppMark } from "@/components/brand/AppMark";
import { DangerNotifications } from "@/components/insights/DangerNotifications";
import { GrowthAdvisoryBroadcaster } from "@/components/insights/GrowthAdvisoryBroadcaster";
import { NotificationBanner } from "@/components/global/NotificationBanner";
import { StaffPermissionsPrompt } from "@/components/global/StaffPermissionsPrompt";
import { AppDownloadBanner } from "@/components/global/AppDownloadBanner";

const GlobalSearchDialog = lazy(() =>
  import("@/components/global/GlobalSearchDialog").then((m) => ({
    default: m.GlobalSearchDialog,
  })),
);
const Copilot = lazy(() =>
  import("@/components/copilot/Copilot").then((m) => ({ default: m.Copilot })),
);
const CustomizeNavigationDialog = lazy(() =>
  import("@/components/navigation/CustomizeNavigationDialog").then((m) => ({
    default: m.CustomizeNavigationDialog,
  })),
);
const QuickRenameTabDialog = lazy(() =>
  import("@/components/navigation/QuickRenameTabDialog").then((m) => ({
    default: m.QuickRenameTabDialog,
  })),
);
import type { RenameTarget } from "@/components/navigation/QuickRenameTabDialog";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { DemoProvider, useDemoMode } from "@/lib/demo/context";
import { toIndicDigits } from "@/lib/format";

import { DemoBanner } from "@/components/global/DemoBadge";
import {
  resolveNav,
  trackNavVisit,
  useCurrentUserId,
  useCurrentUserEmail,
  useNavPreferences,
  type ResolvedNavGroup,
} from "@/lib/nav/preferences";
import {
  isNavItemActive,
  findNavItemForPath,
  NAV_ITEMS_BY_ID,
  type NavItemDef,
} from "@/lib/nav/config";
import { useRoles, type AppRole } from "@/hooks/use-roles";
import {
  useCustomNavRenames,
  useSidebarWidth,
  MIN_SIDEBAR_WIDTH,
  MAX_SIDEBAR_WIDTH,
} from "@/lib/nav/custom-renames";
import { ThemeSwitcher, useActiveTheme, THEMES } from "@/components/global/ThemeSwitcher";
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuSeparator,
  ContextMenuTrigger,
} from "@/components/ui/context-menu";

// Sidebar collapsed state (per user, persisted in localStorage)
const COLLAPSE_KEY = (uid: string | null): string =>
  uid ? `st.sidebar.collapsed.${uid}` : "st.sidebar.collapsed";

function useSidebarCollapsed(uid: string | null): [boolean, (v: boolean) => void] {
  const [collapsed, setCollapsed] = useState(false);
  // Read after mount to avoid SSR hydration mismatch.
  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(COLLAPSE_KEY(uid));
      if (raw != null) setCollapsed(raw === "1");
    } catch {
      /* ignore */
    }
  }, [uid]);
  const set = (v: boolean): void => {
    setCollapsed(v);
    try {
      window.localStorage.setItem(COLLAPSE_KEY(uid), v ? "1" : "0");
    } catch {
      /* ignore */
    }
  };
  return [collapsed, set];
}

// Nav row
function NavLinkRow({
  id,
  to,
  label,
  defaultLabel,
  Icon,
  active,
  collapsed,
  onNavigate,
  isChild = false,
  external = false,
  onStartRename,
  onResetRename,
  onOpenCustomizeNav,
}: {
  id?: string;
  to: string;
  label: string;
  defaultLabel?: string;
  Icon?: React.ComponentType<{ className?: string }>;
  active: boolean;
  collapsed?: boolean;
  onNavigate?: () => void;
  isChild?: boolean;
  external?: boolean;
  onStartRename?: (target: RenameTarget) => void;
  onResetRename?: (id: string) => void;
  onOpenCustomizeNav?: () => void;
}) {
  const isCustomized = defaultLabel ? label !== defaultLabel : false;

  const [toPath, toQuery] = to.includes("?") ? to.split("?") : [to, ""];
  const searchParams = useMemo(() => {
    if (!toQuery) return undefined;
    const sp = new URLSearchParams(toQuery);
    return Object.fromEntries(sp.entries());
  }, [toQuery]);

  const handleLinkClick = () => {
    onNavigate?.();
  };

  const link = external ? (
    <a
      href={to}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={`${label} (opens website in new tab)`}
      onClick={() => onNavigate?.()}
      className={cn(
        "relative flex flex-1 items-center gap-2.5 rounded-lg outline-none cursor-pointer",
        "transition-all duration-150 focus-visible:ring-2 focus-visible:ring-white/40",
        collapsed
          ? "justify-center p-2"
          : isChild
            ? "py-1.5 px-2.5 text-[12.5px]"
            : "py-2 px-3 text-[13px]",
        "text-sidebar-foreground/85 hover:bg-white/12 hover:text-white font-medium transition-all duration-150",
      )}
    >
      {Icon && (
        <Icon
          className={cn(
            "shrink-0 transition-all",
            isChild ? "h-3.5 w-3.5 opacity-80" : "h-4 w-4",
            "text-sidebar-foreground/80 group-hover:text-sidebar-foreground group-hover:opacity-100",
          )}
          aria-hidden
        />
      )}
      {!collapsed && (
        <>
          <span className="min-w-0 flex-1 truncate">{label}</span>
          <ExternalLink
            className="h-3 w-3 text-sidebar-foreground/60 shrink-0 ml-auto"
            aria-hidden
          />
        </>
      )}
    </a>
  ) : (
    <Link
      to={toPath as never}
      search={(searchParams || undefined) as never}
      onClick={handleLinkClick}
      aria-current={active ? "page" : undefined}
      className={cn(
        "relative flex flex-1 items-center gap-2.5 rounded-lg outline-none",
        "transition-all duration-150 focus-visible:ring-2 focus-visible:ring-white/40",
        collapsed
          ? "justify-center p-2"
          : isChild
            ? "py-1.5 px-2.5 text-[12.5px]"
            : "py-2 px-3 text-[13px]",
        active
          ? "bg-sidebar-primary text-sidebar-primary-foreground font-semibold shadow-xs"
          : "text-sidebar-foreground/85 hover:bg-white/12 hover:text-white font-medium transition-all duration-150",
      )}
    >
      {/* Luminous left accent indicator */}
      <span
        aria-hidden
        className={cn(
          "absolute left-0 top-1.5 bottom-1.5 w-[3px] rounded-r-full bg-sidebar-ring shadow-[0_0_8px_var(--sidebar-ring)] transition-opacity duration-150",
          active ? "opacity-100" : "opacity-0",
        )}
      />
      {Icon && (
        <Icon
          className={cn(
            "shrink-0 transition-all",
            isChild ? "h-3.5 w-3.5 opacity-80" : "h-4 w-4",
            active
              ? "text-sidebar-primary-foreground opacity-100 drop-shadow-[0_0_6px_rgba(255,255,255,0.6)]"
              : "text-sidebar-foreground/80 group-hover:text-sidebar-foreground group-hover:opacity-100",
          )}
          aria-hidden
        />
      )}
      {!collapsed && <span className="min-w-0 flex-1 truncate">{label}</span>}
    </Link>
  );

  const content = (
    <div className="group relative flex items-center">
      {collapsed ? (
        <Tooltip>
          <TooltipTrigger asChild>{link}</TooltipTrigger>
          <TooltipContent
            side="right"
            className="border-sidebar-border bg-sidebar text-xs uppercase tracking-wide text-sidebar-foreground shadow-lg"
          >
            {label}
          </TooltipContent>
        </Tooltip>
      ) : (
        link
      )}
    </div>
  );

  if (!id) return content;

  return (
    <ContextMenu>
      <ContextMenuTrigger asChild>{content}</ContextMenuTrigger>
      <ContextMenuContent className="w-56 border-sidebar-border bg-sidebar text-sidebar-foreground shadow-xl">
        <div className="px-2 py-1.5 text-xs font-semibold text-sidebar-ring border-b border-sidebar-border flex items-center justify-between">
          <span className="truncate">{label}</span>
          {isCustomized && (
            <span className="text-[10px] text-sidebar-ring font-normal ml-1 shrink-0">
              Customized
            </span>
          )}
        </div>
        {onStartRename && (
          <ContextMenuItem
            onClick={() =>
              onStartRename({
                id,
                currentLabel: label,
                defaultLabel: defaultLabel || label,
                isGroup: false,
              })
            }
            className="cursor-pointer text-xs flex items-center gap-2 hover:bg-sidebar-accent focus:bg-sidebar-accent text-sidebar-foreground py-1.5"
          >
            <Pencil className="h-3.5 w-3.5 text-sidebar-ring" />
            <span>Rename Tab...</span>
          </ContextMenuItem>
        )}
        {isCustomized && onResetRename && (
          <ContextMenuItem
            onClick={() => onResetRename(id)}
            className="cursor-pointer text-xs flex items-center gap-2 hover:bg-sidebar-accent focus:bg-sidebar-accent text-sidebar-ring py-1.5"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>Reset to &quot;{defaultLabel}&quot;</span>
          </ContextMenuItem>
        )}
        {onOpenCustomizeNav && (
          <>
            <ContextMenuSeparator className="bg-slate-800" />
            <ContextMenuItem
              onClick={onOpenCustomizeNav}
              className="cursor-pointer text-xs flex items-center gap-2 hover:bg-slate-800 focus:bg-slate-800 text-slate-300 py-1.5"
            >
              <Sliders className="h-3.5 w-3.5 text-slate-400" />
              <span>Customize All Tabs...</span>
            </ContextMenuItem>
          </>
        )}
        {to && (
          <>
            <ContextMenuSeparator className="bg-slate-800" />
            <ContextMenuItem
              onClick={() => window.open(to, "_blank")}
              className="cursor-pointer text-xs flex items-center gap-2 hover:bg-slate-800 focus:bg-slate-800 text-slate-300 py-1.5"
            >
              <ExternalLink className="h-3.5 w-3.5 text-slate-400" />
              <span>Open in New Tab</span>
            </ContextMenuItem>
            <ContextMenuItem
              onClick={() => {
                void navigator.clipboard.writeText(window.location.origin + to);
                toast.success("Page link copied to clipboard");
              }}
              className="cursor-pointer text-xs flex items-center gap-2 hover:bg-slate-800 focus:bg-slate-800 text-slate-300 py-1.5"
            >
              <Copy className="h-3.5 w-3.5 text-slate-400" />
              <span>Copy Page Link</span>
            </ContextMenuItem>
          </>
        )}
      </ContextMenuContent>
    </ContextMenu>
  );
}

// Nav group accordion row
function NavGroupRow({
  group,
  isOpen,
  onToggle,
  hasActiveChild,
  isDirectActive,
  collapsed,
  onNavigate,
  checkActive,
  getLabel,
  onStartRename,
  onResetRename,
  onOpenCustomizeNav,
}: {
  group: ResolvedNavGroup;
  isOpen: boolean;
  onToggle: () => void;
  hasActiveChild: boolean;
  isDirectActive: boolean;
  collapsed?: boolean;
  onNavigate?: () => void;
  checkActive: (item: NavItemDef) => boolean;
  getLabel: (id: string, fallback: string, defaultEnglishLabel?: string) => string;
  onStartRename?: (target: RenameTarget) => void;
  onResetRename?: (id: string) => void;
  onOpenCustomizeNav?: () => void;
}) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const GroupIcon = group.icon;
  const defaultGroupLabel = t(`nav.groups.${group.id}`, group.label);
  const groupLabel = getLabel(group.id, defaultGroupLabel, group.label);
  const isGroupCustomized = groupLabel !== defaultGroupLabel;

  if (collapsed) {
    const collapsedBtn = (
      <button
        type="button"
        onClick={() => {
          if (group.to) {
            void navigate({ to: group.to });
            onNavigate?.();
          } else if (group.items[0]) {
            void navigate({ to: group.items[0].to });
            onNavigate?.();
          }
        }}
        aria-label={groupLabel}
        className={cn(
          "relative flex h-9 w-9 items-center justify-center rounded-lg transition-all mx-auto",
          hasActiveChild || isDirectActive
            ? "bg-sidebar-accent text-sidebar-foreground border border-white/25 shadow-xs"
            : "text-sidebar-foreground/80 hover:bg-sidebar-accent/50 hover:text-sidebar-foreground",
        )}
      >
        <GroupIcon className="h-4 w-4" aria-hidden />
        {hasActiveChild && (
          <span className="absolute right-1 top-1 h-1.5 w-1.5 rounded-full bg-sidebar-ring shadow-[0_0_4px_var(--sidebar-ring)]" />
        )}
      </button>
    );

    return (
      <ContextMenu>
        <ContextMenuTrigger asChild>
          <div>
            <Tooltip>
              <TooltipTrigger asChild>{collapsedBtn}</TooltipTrigger>
              <TooltipContent
                side="right"
                className="border-sidebar-border bg-sidebar p-2 text-xs text-sidebar-foreground shadow-xl min-w-[170px]"
              >
                <div className="font-semibold text-sidebar-foreground border-b border-sidebar-border pb-1 mb-1.5 flex items-center justify-between">
                  <span>{groupLabel}</span>
                </div>
                <div className="space-y-0.5">
                  {group.items.map((item) => {
                    const active = checkActive(item);
                    const [itemPath, itemQuery] = item.to.includes("?")
                      ? item.to.split("?")
                      : [item.to, ""];
                    const searchObj = itemQuery
                      ? Object.fromEntries(new URLSearchParams(itemQuery).entries())
                      : undefined;
                    const labelText = getLabel(
                      item.id,
                      t(`nav.items.${item.id}`, item.label),
                      item.label,
                    );
                    if (item.external) {
                      return (
                        <a
                          key={item.id}
                          href={item.to}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={onNavigate}
                          className="flex items-center gap-2 rounded px-2 py-1 text-[11.5px] transition-colors text-sidebar-foreground/80 hover:bg-sidebar-accent/50 hover:text-sidebar-foreground"
                        >
                          <item.icon className="h-3 w-3 shrink-0 opacity-80" />
                          <span className="truncate">{labelText}</span>
                          <ExternalLink className="h-2.5 w-2.5 ml-auto text-sidebar-foreground/60" />
                        </a>
                      );
                    }
                    return (
                      <Link
                        key={item.id}
                        to={itemPath as never}
                        search={(searchObj || undefined) as never}
                        onClick={onNavigate}
                        className={cn(
                          "flex items-center gap-2 rounded px-2 py-1 text-[11.5px] transition-colors",
                          active
                            ? "bg-sidebar-primary text-sidebar-primary-foreground font-semibold shadow-xs"
                            : "text-sidebar-foreground/80 hover:bg-sidebar-accent/50 hover:text-sidebar-foreground",
                        )}
                      >
                        <item.icon className="h-3 w-3 shrink-0 opacity-80" />
                        <span className="truncate">{labelText}</span>
                      </Link>
                    );
                  })}
                </div>
              </TooltipContent>
            </Tooltip>
          </div>
        </ContextMenuTrigger>
        <ContextMenuContent className="w-56 border-sidebar-border bg-sidebar text-sidebar-foreground shadow-xl">
          <div className="px-2 py-1.5 text-xs font-semibold text-sidebar-ring border-b border-sidebar-border flex items-center justify-between">
            <span className="truncate">{groupLabel}</span>
            {isGroupCustomized && (
              <span className="text-[10px] text-sidebar-ring font-normal ml-1 shrink-0">
                Customized
              </span>
            )}
          </div>
          {onStartRename && (
            <ContextMenuItem
              onClick={() =>
                onStartRename({
                  id: group.id,
                  currentLabel: groupLabel,
                  defaultLabel: defaultGroupLabel,
                  isGroup: true,
                })
              }
              className="cursor-pointer text-xs flex items-center gap-2 hover:bg-sidebar-accent focus:bg-sidebar-accent text-sidebar-foreground py-1.5"
            >
              <Pencil className="h-3.5 w-3.5 text-sidebar-ring" />
              <span>Rename Section...</span>
            </ContextMenuItem>
          )}
          {isGroupCustomized && onResetRename && (
            <ContextMenuItem
              onClick={() => onResetRename(group.id)}
              className="cursor-pointer text-xs flex items-center gap-2 hover:bg-sidebar-accent focus:bg-sidebar-accent text-sidebar-ring py-1.5"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Reset to &quot;{defaultGroupLabel}&quot;</span>
            </ContextMenuItem>
          )}
          {onOpenCustomizeNav && (
            <>
              <ContextMenuSeparator className="bg-slate-800" />
              <ContextMenuItem
                onClick={onOpenCustomizeNav}
                className="cursor-pointer text-xs flex items-center gap-2 hover:bg-slate-800 focus:bg-slate-800 text-slate-300 py-1.5"
              >
                <Sliders className="h-3.5 w-3.5 text-slate-400" />
                <span>Customize All Tabs...</span>
              </ContextMenuItem>
            </>
          )}
        </ContextMenuContent>
      </ContextMenu>
    );
  }

  const handleGroupClick = (e?: React.MouseEvent) => {
    e?.stopPropagation();
    if (group.items.length > 0) {
      onToggle();
    } else if (group.to) {
      void navigate({ to: group.to });
      onNavigate?.();
    }
  };

  const isStandaloneActive = isDirectActive && !hasActiveChild;

  const groupHeader = (
    <div
      className={cn(
        "group relative flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-[13px] font-semibold transition-all duration-150 cursor-pointer select-none",
        isStandaloneActive
          ? "text-sidebar-primary-foreground bg-sidebar-primary shadow-xs"
          : hasActiveChild
            ? "text-sidebar-foreground bg-white/12 shadow-xs border border-white/20"
            : "text-sidebar-foreground/85 hover:bg-white/12 hover:text-white transition-colors duration-150",
      )}
      onClick={handleGroupClick}
      role={group.items.length > 0 ? "button" : undefined}
      aria-expanded={group.items.length > 0 ? isOpen : undefined}
    >
      {/* Luminous left accent indicator for active group */}
      {(hasActiveChild || isDirectActive) && (
        <span
          aria-hidden
          className="absolute left-0 top-1.5 bottom-1.5 w-[3px] rounded-r-full bg-sidebar-ring shadow-[0_0_8px_var(--sidebar-ring)]"
        />
      )}

      <div className="flex items-center gap-2.5 min-w-0 flex-1">
        <GroupIcon
          className={cn(
            "h-4 w-4 shrink-0 transition-colors",
            isStandaloneActive || hasActiveChild
              ? "text-sidebar-primary-foreground drop-shadow-[0_0_6px_rgba(255,255,255,0.6)]"
              : "text-sidebar-foreground/75 group-hover:text-sidebar-foreground",
          )}
          aria-hidden
        />
        <span className="truncate">{groupLabel}</span>
      </div>

      <div className="flex items-center justify-center shrink-0 ml-1">
        {group.items.length > 0 &&
          (isOpen ? (
            <Minus
              className="h-3.5 w-3.5 text-sidebar-foreground/75 group-hover:text-sidebar-foreground transition-colors"
              aria-hidden
            />
          ) : (
            <Plus
              className="h-3.5 w-3.5 text-sidebar-foreground/75 group-hover:text-sidebar-foreground transition-colors"
              aria-hidden
            />
          ))}
      </div>
    </div>
  );

  return (
    <div className="space-y-0.5">
      <ContextMenu>
        <ContextMenuTrigger asChild>{groupHeader}</ContextMenuTrigger>
        <ContextMenuContent className="w-56 border-sidebar-border bg-sidebar text-sidebar-foreground shadow-xl">
          <div className="px-2 py-1.5 text-xs font-semibold text-sidebar-ring border-b border-sidebar-border flex items-center justify-between">
            <span className="truncate">{groupLabel}</span>
            {isGroupCustomized && (
              <span className="text-[10px] text-sidebar-ring font-normal ml-1 shrink-0">
                Customized
              </span>
            )}
          </div>
          {onStartRename && (
            <ContextMenuItem
              onClick={() =>
                onStartRename({
                  id: group.id,
                  currentLabel: groupLabel,
                  defaultLabel: defaultGroupLabel,
                  isGroup: true,
                })
              }
              className="cursor-pointer text-xs flex items-center gap-2 hover:bg-sidebar-accent focus:bg-sidebar-accent text-sidebar-foreground py-1.5"
            >
              <Pencil className="h-3.5 w-3.5 text-sidebar-ring" />
              <span>Rename Section...</span>
            </ContextMenuItem>
          )}
          {isGroupCustomized && onResetRename && (
            <ContextMenuItem
              onClick={() => onResetRename(group.id)}
              className="cursor-pointer text-xs flex items-center gap-2 hover:bg-sidebar-accent focus:bg-sidebar-accent text-sidebar-ring py-1.5"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Reset to &quot;{defaultGroupLabel}&quot;</span>
            </ContextMenuItem>
          )}
          {onOpenCustomizeNav && (
            <>
              <ContextMenuSeparator className="bg-slate-800" />
              <ContextMenuItem
                onClick={onOpenCustomizeNav}
                className="cursor-pointer text-xs flex items-center gap-2 hover:bg-slate-800 focus:bg-slate-800 text-slate-300 py-1.5"
              >
                <Sliders className="h-3.5 w-3.5 text-slate-400" />
                <span>Customize All Tabs...</span>
              </ContextMenuItem>
            </>
          )}
          {group.to && (
            <>
              <ContextMenuSeparator className="bg-slate-800" />
              <ContextMenuItem
                onClick={() => window.open(group.to, "_blank")}
                className="cursor-pointer text-xs flex items-center gap-2 hover:bg-slate-800 focus:bg-slate-800 text-slate-300 py-1.5"
              >
                <ExternalLink className="h-3.5 w-3.5 text-slate-400" />
                <span>Open in New Tab</span>
              </ContextMenuItem>
              <ContextMenuItem
                onClick={() => {
                  void navigator.clipboard.writeText(window.location.origin + group.to);
                  toast.success("Page link copied to clipboard");
                }}
                className="cursor-pointer text-xs flex items-center gap-2 hover:bg-slate-800 focus:bg-slate-800 text-slate-300 py-1.5"
              >
                <Copy className="h-3.5 w-3.5 text-slate-400" />
                <span>Copy Page Link</span>
              </ContextMenuItem>
            </>
          )}
        </ContextMenuContent>
      </ContextMenu>

      {/* Accordion Child items */}
      {isOpen && group.items.length > 0 && (
        <div className="ml-3.5 border-l border-white/15 pl-1.5 space-y-0.5 py-0.5 my-0.5">
          {group.items.map((item) => {
            const defaultItemLabel = t(`nav.items.${item.id}`, item.label);
            const itemLabel = getLabel(item.id, defaultItemLabel, item.label);
            return (
              <NavLinkRow
                key={item.id}
                id={item.id}
                to={item.to}
                label={itemLabel}
                defaultLabel={defaultItemLabel}
                Icon={item.icon}
                active={checkActive(item)}
                collapsed={collapsed}
                onNavigate={onNavigate}
                isChild
                external={item.external}
                onStartRename={onStartRename}
                onResetRename={onResetRename}
                onOpenCustomizeNav={onOpenCustomizeNav}
              />
            );
          })}
        </div>
      )}
    </div>
  );
}

// Nav list
function NavList({
  path,
  onNavigate,
  isAdmin,
  isSuperAdmin,
  userRoles = [],
  collapsed,
  scrollable = true,
  onStartRename,
  onResetRename,
  onOpenCustomizeNav,
}: {
  path: string;
  onNavigate?: () => void;
  isAdmin: boolean;
  isSuperAdmin?: boolean;
  userRoles?: readonly AppRole[];
  collapsed?: boolean;
  scrollable?: boolean;
  onStartRename?: (target: RenameTarget) => void;
  onResetRename?: (id: string) => void;
  onOpenCustomizeNav?: () => void;
}) {
  const { t } = useTranslation();
  const { getLabel } = useCustomNavRenames();
  const { prefs } = useNavPreferences();
  const userEmail = useCurrentUserEmail();
  const resolved = useMemo(
    () => resolveNav(prefs, isAdmin, isSuperAdmin ?? false, userRoles, userEmail ?? undefined),
    [prefs, isAdmin, isSuperAdmin, userRoles, userEmail],
  );

  const checkActive = (item: NavItemDef): boolean => isNavItemActive(item, path);

  const activeGroupId = useMemo(() => {
    const activeItem = findNavItemForPath(path);
    return activeItem?.group ?? "overview";
  }, [path]);

  // Exclusive Accordion: keep non-overview active group open by default, and collapse other groups when any tab expands
  const [openGroupId, setOpenGroupId] = useState<string | null>(() => {
    if (activeGroupId && activeGroupId !== "overview") {
      return activeGroupId;
    }
    return null;
  });

  useEffect(() => {
    if (activeGroupId && activeGroupId !== "overview") {
      setOpenGroupId(activeGroupId);
    }
  }, [activeGroupId]);

  const toggleGroupOpen = (gid: string): void => {
    setOpenGroupId((prev) => (prev === gid ? null : gid));
  };

  return (
    <nav
      className={cn(
        "flex-1 uppercase tracking-[0.02em]",
        scrollable ? "overflow-y-auto overflow-x-hidden" : "overflow-visible",
        collapsed ? "px-1.5 py-2 space-y-1.5" : "px-2 py-2 space-y-1.5",
      )}
      aria-label="Primary"
    >
      {/* Primary Zoho-Style Accordion Groups */}
      {resolved.groups.map((group) => {
        if (group.items.length === 0 && group.id !== "overview" && !group.to) return null;
        const isOpen = openGroupId === group.id;
        const hasActiveChild = group.items.some((item) => checkActive(item));
        const cleanPath = path.split("?")[0];
        const cleanGroupTo = group.to?.split("?")[0];
        const isDirectActive = cleanGroupTo
          ? cleanPath === cleanGroupTo ||
            (cleanGroupTo !== "/" && cleanPath.startsWith(`${cleanGroupTo}/`))
          : false;

        return (
          <NavGroupRow
            key={group.id}
            group={group}
            isOpen={isOpen}
            onToggle={() => toggleGroupOpen(group.id)}
            hasActiveChild={hasActiveChild}
            isDirectActive={isDirectActive}
            collapsed={collapsed}
            onNavigate={onNavigate}
            checkActive={checkActive}
            getLabel={getLabel}
            onStartRename={onStartRename}
            onResetRename={onResetRename}
            onOpenCustomizeNav={onOpenCustomizeNav}
          />
        );
      })}
    </nav>
  );
}

// User menu (avatar dropdown)
function UserMenu({
  onSignOut,
  onOpenShortcuts,
  onOpenCustomizeNav,
  isAdmin,
  isSuperAdmin,
}: {
  onSignOut: () => void;
  onOpenShortcuts: () => void;
  onOpenCustomizeNav?: () => void;
  isAdmin: boolean;
  isSuperAdmin?: boolean;
}) {
  const { t, i18n } = useTranslation();
  const { isDemo, setMode, resetDemo } = useDemoMode();
  const currentLang = (i18n.language?.substring(0, 2) || "en") as LangCode;
  const navigate = useNavigate();
  const [email, setEmail] = useState<string>("");
  const [lastLogin, setLastLogin] = useState<string | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);

  useEffect(() => {
    let cancelled = false;
    void supabase.auth.getUser().then(({ data }) => {
      if (cancelled) return;
      setEmail(data.user?.email ?? "");
      setLastLogin(data.user?.last_sign_in_at ?? null);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const isDemoActive =
    isDemo ||
    email.toLowerCase() === "demo@stonetech.in" ||
    (typeof window !== "undefined" &&
      (localStorage.getItem("stos_demo_mode") === "true" ||
        localStorage.getItem("stos_last_auth_email")?.toLowerCase() === "demo@stonetech.in"));

  const initials = isDemoActive
    ? "D"
    : (email || "?")
        .split("@")[0]
        .split(/[._\-\s]+/)
        .slice(0, 2)
        .map((p) => p[0]?.toUpperCase() ?? "")
        .join("") || "?";

  const lastLoginLabel = lastLogin
    ? new Date(lastLogin).toLocaleDateString("en-IN", {
        day: "numeric",
        month: "short",
        hour: "2-digit",
        minute: "2-digit",
      })
    : t("user.firstSession", "First session");

  const menuItemClass =
    "h-9 px-2.5 gap-2.5 text-xs font-semibold uppercase tracking-[0.03em] cursor-pointer rounded-md";
  const segmentTabClass =
    "h-8 px-2 rounded-lg text-[11px] font-bold uppercase tracking-[0.03em] flex items-center justify-center gap-1.5 transition-all border cursor-pointer";

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            variant="ghost"
            size="icon"
            className="h-8 w-8 rounded-full p-0"
            aria-label="Open user menu"
          >
            <Avatar className="h-8 w-8 border border-border-default">
              <AvatarFallback className="bg-surface-panel text-[11px] font-medium text-text-primary">
                {initials}
              </AvatarFallback>
            </Avatar>
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent
          align="end"
          className="w-72 overflow-y-auto p-0 border-border-default shadow-e3"
        >
          {/* Solid Dark Turquoise header with identity */}
          <div className="material-sapphire relative">
            <div className="relative z-10 flex items-center gap-3 px-3.5 py-3">
              <Avatar className="h-10 w-10 border border-cyan-300/35 ring-2 ring-cyan-400/15 shadow-md shrink-0">
                <AvatarFallback className="bg-[#006788] text-[13px] font-bold text-white">
                  {initials}
                </AvatarFallback>
              </Avatar>
              <div className="min-w-0 flex-1">
                <div className="truncate font-display text-[13px] font-bold text-white leading-tight">
                  {isDemoActive ? "DEMO SUPER ADMIN" : email || "ACCOUNT"}
                </div>
                <div className="mt-1.5 flex items-center gap-2">
                  <span
                    className={cn(
                      "inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-[0.06em] leading-none",
                      isSuperAdmin
                        ? "bg-gradient-to-r from-[#22d3ee]/25 to-[#06b6d4]/18 text-white border border-[#67e8f9]/45 shadow-[0_1px_8px_rgba(34,211,238,0.22)]"
                        : isAdmin
                          ? "bg-[#06b6d4]/20 text-cyan-100 border border-cyan-300/35"
                          : "bg-white/10 text-white/90 border border-white/20",
                    )}
                  >
                    {isSuperAdmin ? (
                      <ShieldCheck className="h-3 w-3 text-[#67e8f9] shrink-0" aria-hidden />
                    ) : isAdmin ? (
                      <Shield className="h-3 w-3 text-cyan-200 shrink-0" aria-hidden />
                    ) : null}
                    <span>
                      {isSuperAdmin
                        ? t("user.role.superAdmin", "Super Admin")
                        : isAdmin
                          ? t("user.role.admin", "Admin")
                          : t("user.role.member", "Member")}
                    </span>
                  </span>
                  <span className="text-white/35 text-[10px]" aria-hidden>
                    •
                  </span>
                  <span className="font-mono text-[10px] font-bold uppercase tracking-[0.12em] text-cyan-200/90">
                    {t("brand.name", "STOS")}
                  </span>
                </div>
              </div>
            </div>
            <div className="relative z-10 border-t border-white/15 px-3.5 py-1.5">
              <div className="flex items-center justify-between font-mono text-[10px] font-semibold uppercase tracking-wider text-cyan-100/85">
                <span>{t("user.lastLogin", "Last login")}</span>
                <span>{lastLoginLabel}</span>
              </div>
            </div>
          </div>

          <div className="bg-surface-card p-1.5 uppercase tracking-[0.03em]">
            {(isSuperAdmin || isAdmin || isDemoActive) && (
              <>
                <div className="px-1.5 py-1.5">
                  <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-[0.03em] text-text-muted mb-1.5">
                    <span className="flex items-center gap-1.5">
                      <FlaskConical className="h-3.5 w-3.5 text-primary shrink-0" aria-hidden />
                      <span>{t("user.workspaceProfile", "Company Profile")}</span>
                    </span>
                    <span className="font-mono text-[10px] uppercase text-primary font-bold">
                      {isDemoActive ? t("common.demo", "Demo") : t("common.live", "Live")}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      onClick={() => void setMode(false)}
                      disabled={!isDemoActive}
                      className={cn(
                        segmentTabClass,
                        !isDemoActive
                          ? "bg-[#015474] text-white border-[#015474] shadow-xs"
                          : "bg-surface-panel text-text-primary border-border-default hover:bg-surface-elevated",
                      )}
                    >
                      <Radio className="h-3 w-3 shrink-0" aria-hidden />
                      <span className="truncate uppercase">Stone Tech</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void setMode(true)}
                      disabled={isDemoActive}
                      className={cn(
                        segmentTabClass,
                        isDemoActive
                          ? "bg-amber-50 text-amber-900 border-amber-300 shadow-xs dark:bg-amber-950/50 dark:text-amber-200 dark:border-amber-700"
                          : "bg-surface-panel text-text-primary border-border-default hover:bg-surface-elevated",
                      )}
                    >
                      <FlaskConical className="h-3 w-3 shrink-0" aria-hidden />
                      <span className="truncate uppercase">{t("common.demo", "Demo")}</span>
                    </button>
                  </div>
                </div>
                {isDemoActive && (isAdmin || isSuperAdmin) && (
                  <DropdownMenuItem
                    className={menuItemClass}
                    onSelect={() => setConfirmReset(true)}
                  >
                    <RefreshCw className="h-4 w-4 text-amber-600 shrink-0" aria-hidden />
                    <span className="flex-1 truncate">
                      {t("common.resetDemoData", "Reset Demo Data")}
                    </span>
                  </DropdownMenuItem>
                )}
                <DropdownMenuSeparator />
              </>
            )}

            <DropdownMenuItem asChild className={menuItemClass}>
              <a
                href="/?website=1"
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center w-full"
              >
                <Globe
                  className="h-4 w-4 text-[#006788] dark:text-[#38bdf8] shrink-0"
                  aria-hidden
                />
                <span className="flex-1 truncate">
                  {t("user.visitWebsite", "Visit Public Website")}
                </span>
                <ExternalLink
                  className="ml-auto h-3.5 w-3.5 text-muted-foreground shrink-0"
                  aria-hidden
                />
              </a>
            </DropdownMenuItem>
            <DropdownMenuItem
              className={menuItemClass}
              onClick={() => void navigate({ to: "/communication" })}
            >
              <MessageSquare
                className="h-4 w-4 text-[#006788] dark:text-[#38bdf8] shrink-0"
                aria-hidden
              />
              <span className="flex-1 truncate">{t("user.whatsappCrm", "WhatsApp Web & CRM")}</span>
              <span className="relative flex h-2 w-2 ml-auto shrink-0">
                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#006788] opacity-75"></span>
                <span className="relative inline-flex rounded-full h-2 w-2 bg-[#006788]"></span>
              </span>
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              className={menuItemClass}
              onClick={() => void navigate({ to: "/settings" })}
            >
              <UserIcon className="h-4 w-4 shrink-0" aria-hidden />
              <span className="flex-1 truncate">{t("user.profile", "Profile")}</span>
            </DropdownMenuItem>
            <DropdownMenuItem
              className={menuItemClass}
              onClick={() => void navigate({ to: "/settings" })}
            >
              <SettingsIcon className="h-4 w-4 shrink-0" aria-hidden />
              <span className="flex-1 truncate">{t("user.preferences", "Preferences")}</span>
            </DropdownMenuItem>
            {(isAdmin || isSuperAdmin) && (
              <DropdownMenuItem
                className={menuItemClass}
                onClick={() => void navigate({ to: "/admin/users" })}
              >
                <ShieldCheck
                  className="h-4 w-4 text-[#006788] dark:text-[#38bdf8] shrink-0"
                  aria-hidden
                />
                <span className="flex-1 truncate">
                  {t("admin.usersTitle", "User & Role Management")}
                </span>
              </DropdownMenuItem>
            )}
            {onOpenCustomizeNav && (
              <DropdownMenuItem className={menuItemClass} onClick={onOpenCustomizeNav}>
                <Sliders className="h-4 w-4 shrink-0" aria-hidden />
                <span className="flex-1 truncate">
                  {t("user.customizeNav", "Customize Tabs & Width")}
                </span>
              </DropdownMenuItem>
            )}
            <DropdownMenuItem
              className={menuItemClass}
              onSelect={(e) => {
                e.preventDefault();
                onOpenShortcuts();
              }}
            >
              <Keyboard className="h-4 w-4 shrink-0" aria-hidden />
              <span className="flex-1 truncate">
                {t("user.keyboardShortcuts", "Keyboard shortcuts")}
              </span>
              <kbd className="ml-auto rounded border border-border-subtle bg-surface-panel px-1.5 py-0.5 font-mono text-[10px] text-text-muted shrink-0">
                ?
              </kbd>
            </DropdownMenuItem>
            <DropdownMenuSeparator />
            {/* Quick Language switcher */}
            <div className="px-1.5 py-1.5">
              <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.03em] text-text-muted mb-1.5">
                <Languages className="h-3.5 w-3.5 text-primary shrink-0" />
                <span>{t("common.language", "Language / भाषा")}</span>
              </div>
              <div
                className="grid grid-cols-3 gap-1.5 notranslate"
                data-no-translate="true"
                translate="no"
              >
                {SUPPORTED_LANGUAGES.map((lang) => (
                  <button
                    key={lang.code}
                    type="button"
                    data-no-translate="true"
                    translate="no"
                    onClick={() => {
                      void changeAppLanguage(lang.code);
                    }}
                    className={cn(
                      segmentTabClass,
                      "notranslate",
                      currentLang === lang.code
                        ? "bg-[#015474] text-white border-[#015474] shadow-xs"
                        : "bg-surface-panel text-text-primary border-border-default hover:bg-surface-elevated",
                    )}
                  >
                    {lang.nativeLabel}
                  </button>
                ))}
              </div>
            </div>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              onClick={onSignOut}
              className={cn(menuItemClass, "text-intent-destructive focus:text-intent-destructive")}
            >
              <LogOut className="h-4 w-4 shrink-0" aria-hidden />
              <span className="flex-1 truncate">{t("user.signOut", "Sign out")}</span>
            </DropdownMenuItem>
          </div>
        </DropdownMenuContent>
      </DropdownMenu>

      <AlertDialog open={confirmReset} onOpenChange={setConfirmReset}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {t("common.resetDemoTitle", "Reset all demo data?")}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {t(
                "common.resetDemoDesc",
                "This deletes every record created in Demo Mode and restores the original seeded dataset. Live data is untouched.",
              )}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t("common.cancel", "Cancel")}</AlertDialogCancel>
            <AlertDialogAction onClick={() => void resetDemo()}>
              {t("common.reset", "Reset")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

// App shell main layout
export function AppShell({ children }: { children: ReactNode }) {
  const qc = useQueryClient();
  const { t, i18n } = useTranslation();

  useEffect(() => {
    initAndroidNotifications();
  }, []);
  const currentLang = (i18n.language?.substring(0, 2) || "en") as LangCode;
  const loc = useRouterState({
    select: (s) => ({ pathname: s.location.pathname, searchStr: s.location.searchStr || "" }),
  });
  const path = `${loc.pathname}${loc.searchStr}`;
  const cleanPath = loc.pathname;
  const isFormRoute = /\/(new|edit)(\/|$)/.test(cleanPath);
  const navigate = useNavigate();
  const uid = useCurrentUserId();
  const [searchOpen, setSearchOpen] = useState(false);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  // Sprint 1.7.1, Part 6/7 — useRoles() is the single client-side source of
  const roles = useRoles();
  const isAdmin = roles.isAdmin || roles.roles.length === 0;
  const [collapsed, setCollapsed] = useSidebarCollapsed(uid);
  const activeThemeId = useActiveTheme();
  const currentTheme = THEMES.find((t) => t.id === activeThemeId) ?? THEMES[0];
  const { width: sidebarWidthPx, updateWidth: setSidebarWidth, resetWidth } = useSidebarWidth();
  const [copilotOpen, setCopilotOpen] = useState(false);
  const [customizeNavOpen, setCustomizeNavOpen] = useState(false);
  const { rename } = useCustomNavRenames();
  const [renameTarget, setRenameTarget] = useState<RenameTarget | null>(null);
  const handleStartRename = useCallback((target: RenameTarget) => setRenameTarget(target), []);
  const handleResetRename = useCallback((id: string) => rename(id, null), [rename]);
  const handleOpenCustomizeNav = useCallback(() => setCustomizeNavOpen(true), []);
  const [isResizing, setIsResizing] = useState(false);

  const handleMouseDown = useCallback(
    (e: React.MouseEvent) => {
      if (collapsed) return;
      e.preventDefault();
      setIsResizing(true);
      document.body.style.cursor = "col-resize";
      document.body.style.userSelect = "none";

      const startX = e.clientX;
      const startWidth = sidebarWidthPx;

      const onMouseMove = (moveEvent: MouseEvent) => {
        const delta = moveEvent.clientX - startX;
        const newWidth = Math.max(
          MIN_SIDEBAR_WIDTH,
          Math.min(MAX_SIDEBAR_WIDTH, Math.round(startWidth + delta)),
        );
        setSidebarWidth(newWidth);
      };

      const onMouseUp = () => {
        setIsResizing(false);
        document.body.style.cursor = "";
        document.body.style.userSelect = "";
        window.removeEventListener("mousemove", onMouseMove);
        window.removeEventListener("mouseup", onMouseUp);
      };

      window.addEventListener("mousemove", onMouseMove);
      window.addEventListener("mouseup", onMouseUp);
    },
    [collapsed, sidebarWidthPx, setSidebarWidth],
  );

  useEffect(() => {
    trackNavVisit(path);
  }, [path]);

  const openShortcuts = useCallback((): void => {
    toast(t("shortcuts.title", "Keyboard shortcuts"), {
      description: t(
        "shortcuts.description",
        "⌘/Ctrl+K — search · ⌘/Ctrl+B — toggle sidebar · / — search · ? — help",
      ),
    });
  }, [t]);

  useEffect(() => {
    const handler = (e: KeyboardEvent): void => {
      const target = e.target as HTMLElement | null;
      const typing =
        !!target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.tagName === "SELECT" ||
          target.isContentEditable ||
          target.getAttribute("role") === "combobox");
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "j") {
        e.preventDefault();
        setCopilotOpen((v) => !v);
        return;
      }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setSearchOpen((v) => !v);
        return;
      }
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "b") {
        e.preventDefault();
        setCollapsed(!collapsed);
        return;
      }
      if (!typing && !e.metaKey && !e.ctrlKey && !e.altKey) {
        if (e.key === "/") {
          e.preventDefault();
          setSearchOpen(true);
          return;
        }
        if (e.key === "?") {
          e.preventDefault();
          openShortcuts();
        }
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, [collapsed, setCollapsed, openShortcuts]);

  async function onSignOut() {
    try {
      qc.clear();
      if (typeof window !== "undefined") {
        try {
          Object.keys(window.localStorage || {}).forEach((k) => {
            if (k.startsWith("stos_auth_verified_")) window.localStorage.removeItem(k);
          });
          window.localStorage.removeItem("stos_demo_mode");
          window.localStorage.removeItem("stos_last_auth_email");
          Object.keys(window.sessionStorage || {}).forEach((k) => {
            if (k.startsWith("stos_auth_verified_")) window.sessionStorage.removeItem(k);
          });
        } catch {
          // ignore
        }
      }
      await supabase.auth.signOut();
    } finally {
      toast.success("Signed out");
      await navigate({ to: "/auth", replace: true, search: { flow: "signin" } });
    }
  }

  const showBreadcrumbs = cleanPath !== "/" && cleanPath !== "/dashboard";

  return (
    <DemoProvider>
      <div className="flex h-screen supports-[height:100dvh]:h-dvh overflow-hidden bg-surface-base">
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:fixed focus:left-2 focus:top-2 focus:z-50 focus:rounded-sm focus:bg-primary focus:px-3 focus:py-1.5 focus:text-sm focus:text-primary-foreground"
        >
          Skip to main content
        </a>

        {/*
          Locked to viewport (h-screen / h-dvh) with independent scrolling
          regions for sidebar and main content.
        */}

        {/* Desktop sidebar — Solid Dark Turquoise with live resizable width */}
        <aside
          className={cn(
            "material-sapphire relative",
            "hidden shrink-0 flex-col border-r border-sidebar-border text-white md:flex",
            "pt-[env(safe-area-inset-top)]",
            isResizing ? "transition-none select-none" : "transition-[width] duration-200 ease-out",
          )}
          style={{ width: collapsed ? 56 : sidebarWidthPx }}
          data-collapsed={collapsed}
        >
          {/* Draggable right-edge resizer handle */}
          {!collapsed && (
            <div
              onMouseDown={handleMouseDown}
              onDoubleClick={resetWidth}
              title="Drag to resize sidebar width · Double-click to reset (270px)"
              className="group absolute right-0 top-0 bottom-0 w-1.5 cursor-col-resize hover:bg-sidebar-primary/50 active:bg-sidebar-primary transition-colors z-30"
              aria-label="Resize sidebar"
              role="separator"
              aria-orientation="vertical"
            >
              <div className="absolute right-0 top-1/2 -translate-y-1/2 h-8 w-1 rounded-l-full bg-sidebar-ring/30 group-hover:bg-sidebar-ring transition-colors" />
            </div>
          )}

          <div
            className={cn(
              "relative z-10 flex h-14 shrink-0 items-center gap-2.5 border-b border-white/12",
              collapsed ? "justify-center px-0" : "px-4",
            )}
          >
            <AppMark
              size={28}
              className="h-7 w-7 shrink-0 rounded-md shadow-md shadow-teal-950/40 ring-1 ring-white/25"
            />
            {!collapsed && (
              <div className="flex min-w-0 flex-col justify-center leading-tight">
                <span className="font-display text-[15px] font-bold tracking-tight text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.3)]">
                  {t("brand.name", "STOS")}
                </span>
                <span className="mt-0.5 font-mono text-[9px] uppercase tracking-[0.18em] text-sidebar-ring font-semibold">
                  {t("brand.byline", "By Vedora Vision")}
                </span>
              </div>
            )}
          </div>

          <div className="relative z-10 flex min-h-0 flex-1 flex-col">
            <NavList
              path={path}
              isAdmin={isAdmin}
              isSuperAdmin={roles.isSuperAdmin}
              userRoles={roles.roles}
              collapsed={collapsed}
              onStartRename={handleStartRename}
              onResetRename={handleResetRename}
              onOpenCustomizeNav={handleOpenCustomizeNav}
            />
          </div>

          <div
            className={cn(
              "relative z-10 flex items-center border-t border-white/12 p-1.5",
              collapsed ? "justify-center" : "justify-between",
            )}
          >
            {!collapsed && (
              <div className="flex items-center gap-1.5 pl-1.5">
                <Tooltip>
                  <TooltipTrigger asChild>
                    <button
                      type="button"
                      onClick={() => setCustomizeNavOpen(true)}
                      className="flex items-center gap-1 px-1.5 py-1 rounded text-[10.5px] font-medium text-sidebar-foreground/80 hover:bg-white/12 hover:text-white transition-colors"
                      aria-label="Customize tabs & sidebar width"
                    >
                      <Sliders className="h-3.5 w-3.5" />
                      <span>{t("nav.customize", "Customize")}</span>
                    </button>
                  </TooltipTrigger>
                  <TooltipContent
                    side="top"
                    className="border-sidebar-border bg-sidebar text-xs text-sidebar-foreground shadow-lg"
                  >
                    Rename tabs &amp; adjust sidebar width
                  </TooltipContent>
                </Tooltip>
                <span className="font-mono text-[10px] uppercase tracking-wider text-sidebar-foreground/60 font-semibold">
                  {i18n.language?.startsWith("hi")
                    ? currentTheme.label.replace(/^ST\b/, "स्टॉस")
                    : i18n.language?.startsWith("gu")
                      ? currentTheme.label.replace(/^ST\b/, "સ્ટૉસ")
                      : currentTheme.label}{" "}
                  · {toIndicDigits(sidebarWidthPx, i18n.language)}px
                </span>
              </div>
            )}
            <Tooltip>
              <TooltipTrigger asChild>
                <button
                  type="button"
                  onClick={() => setCollapsed(!collapsed)}
                  className="rounded-md p-1.5 text-sidebar-foreground/80 hover:bg-white/12 hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/40"
                  aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
                  aria-pressed={collapsed}
                >
                  {collapsed ? (
                    <ChevronsRight className="h-4 w-4" aria-hidden />
                  ) : (
                    <ChevronsLeft className="h-4 w-4" aria-hidden />
                  )}
                </button>
              </TooltipTrigger>
              <TooltipContent
                side="right"
                className="border-sidebar-border bg-sidebar text-xs text-sidebar-foreground shadow-lg"
              >
                {collapsed ? "Expand" : "Collapse"}
                <span className="ml-1 opacity-60">⌘B</span>
              </TooltipContent>
            </Tooltip>
          </div>
        </aside>

        {/* Main column: bounded to the viewport row height (min-h-0) so
            <main> below is the only scrolling region; header/breadcrumb/
            demo banner are opaque shrink-0 flow items with zero backdrop-filter
            compositor bleed. */}
        <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden bg-surface-base">
          {/* Topbar (48px) — crisp opaque chrome */}
          <header className="z-20 flex min-h-[calc(3rem+env(safe-area-inset-top,0px))] pt-[env(safe-area-inset-top,0px)] shrink-0 items-center gap-2 border-b border-border-subtle bg-surface-header px-2 sm:px-3">
            {/* Mobile nav trigger */}
            <Sheet open={mobileNavOpen} onOpenChange={setMobileNavOpen}>
              <SheetTrigger asChild>
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-9 w-9 text-text-primary hover:bg-surface-panel md:hidden"
                  aria-label="Open navigation menu"
                >
                  <Menu className="h-5 w-5" />
                </Button>
              </SheetTrigger>

              {/* Use raw Radix DialogPrimitive.Content (via SheetPortal + SheetOverlay)
                  instead of SheetContent so the dark turquoise background is not
                  overridden by SheetContent's CVA base-class bg-[var(--surface-elevated)].
                  The animation data-attributes mirror the SheetContent left-side variant. */}
              <SheetPortal>
                <SheetOverlay />
                <DialogPrimitive.Content
                  data-nav-drawer="true"
                  className={cn(
                    // Layout & sizing
                    "fixed z-50 inset-y-0 left-0 flex flex-col",
                    "h-screen supports-[height:100dvh]:h-dvh w-64",
                    // Safe-area insets
                    "pt-[env(safe-area-inset-top,0px)] pb-[env(safe-area-inset-bottom,0px)] pl-[env(safe-area-inset-left,0px)]",
                    // Animation (mirrors SheetContent left variant)
                    "transition ease-[var(--ease-out)]",
                    "data-[state=closed]:duration-[var(--duration-base)] data-[state=open]:duration-[var(--duration-slow)]",
                    "data-[state=open]:animate-in data-[state=closed]:animate-out",
                    "data-[state=closed]:slide-out-to-left data-[state=open]:slide-in-from-left",
                    "text-white border-r-0 material-sapphire",
                  )}
                >
                  {/* Close button — white on teal */}
                  <DialogPrimitive.Close
                    aria-label="Close navigation"
                    className="absolute right-3 top-3 z-20 flex h-8 w-8 items-center justify-center rounded-md text-white/60 transition-colors hover:bg-white/15 hover:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-white/40"
                  >
                    <X className="h-4 w-4" aria-hidden />
                    <span className="sr-only">Close</span>
                  </DialogPrimitive.Close>

                  <SheetHeader className="relative z-10 h-14 flex-row items-center gap-2.5 border-b border-white/12 px-4 py-0 space-y-0">
                    <AppMark
                      size={28}
                      className="h-7 w-7 shrink-0 rounded-md ring-1 ring-white/25 shadow-md shadow-teal-950/40"
                    />
                    <SheetTitle className="font-display text-[15px] font-bold text-white drop-shadow-[0_1px_2px_rgba(0,0,0,0.3)]">
                      {t("brand.name", "STOS")}
                    </SheetTitle>
                  </SheetHeader>

                  <div className="relative z-10 flex min-h-0 flex-1 flex-col overflow-y-auto">
                    <NavList
                      path={path}
                      isAdmin={isAdmin}
                      isSuperAdmin={roles.isSuperAdmin}
                      userRoles={roles.roles}
                      onNavigate={() => setMobileNavOpen(false)}
                      scrollable={false}
                      onStartRename={handleStartRename}
                      onResetRename={handleResetRename}
                      onOpenCustomizeNav={handleOpenCustomizeNav}
                    />
                  </div>

                  {/* Mobile Drawer Language Switcher Bar */}
                  <div className="relative z-10 border-t border-white/12 p-3 bg-black/20 shrink-0">
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-sidebar-ring mb-2">
                      <Languages className="h-3.5 w-3.5" />
                      <span>{t("common.language", "Language / भाषा")}</span>
                    </div>
                    <div className="grid grid-cols-3 gap-1.5">
                      {SUPPORTED_LANGUAGES.map((lang) => (
                        <button
                          key={lang.code}
                          type="button"
                          data-no-translate="true"
                          translate="no"
                          onClick={() => {
                            void i18n.changeLanguage(lang.code);
                            try {
                              localStorage.setItem("stos-lang", lang.code);
                              document.documentElement.lang = lang.code;
                            } catch {
                              /* ignore */
                            }
                            setMobileNavOpen(false);
                          }}
                          className={cn(
                            "py-1.5 px-2 rounded-lg text-xs font-bold text-center transition-all border notranslate",
                            currentLang === lang.code
                              ? "bg-sidebar-primary text-sidebar-primary-foreground border-sidebar-primary shadow-sm"
                              : "bg-white/10 text-white border-white/20 hover:bg-white/20",
                          )}
                        >
                          {lang.nativeLabel}
                        </button>
                      ))}
                    </div>
                  </div>
                </DialogPrimitive.Content>
              </SheetPortal>
            </Sheet>

            <div className="flex items-center gap-1.5 md:hidden">
              <AppMark size={22} className="h-5.5 w-5.5 rounded" />
              <span className="font-display text-sm font-bold tracking-tight text-text-primary">
                {t("brand.name", "STOS")}
              </span>
            </div>

            {/* Search — the visual focus of the topbar. min-w-0 lets this
                flex-1 region shrink to make room for the icon cluster below
                on narrow phones instead of forcing the header to overflow
                horizontally. */}
            <div className="ml-auto flex min-w-0 flex-1 items-center md:ml-0">
              <button
                type="button"
                onClick={() => setSearchOpen(true)}
                className={cn(
                  "group relative hidden h-8 w-full max-w-md items-center gap-2 rounded-md",
                  "border border-border-default bg-surface-card pl-8 pr-2 text-left text-[13px] text-text-muted",
                  "transition-colors hover:border-intent-primary/40 hover:text-text-primary",
                  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-intent-focus-ring sm:flex",
                )}
                aria-label={t("header.openSearch", "Open global search (Ctrl+K)")}
              >
                <Search
                  className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2"
                  aria-hidden
                />
                <span className="min-w-0 flex-1 truncate">
                  {t("header.searchPlaceholder", "Search customers, projects, invoices…")}
                </span>
                <kbd className="ml-auto hidden rounded border border-border-subtle bg-surface-panel px-1.5 py-0.5 font-mono text-[10px] text-text-muted sm:inline">
                  ⌘K
                </kbd>
              </button>
              <Button
                variant="ghost"
                size="icon"
                className="h-9 w-9 sm:hidden"
                onClick={() => setSearchOpen(true)}
                aria-label={t("header.openSearch", "Open global search")}
              >
                <Search className="h-4.5 w-4.5" />
              </Button>
            </div>

            {/* shrink-0: priority topbar controls. Demo/Website/WhatsApp moved inside the Avatar dropdown for a clean header. */}
            <div className="flex shrink-0 items-center gap-0.5 sm:gap-1">
              <div className="hidden sm:inline-flex">
                <SyncStatusIndicator />
              </div>
              <div className="inline-flex items-center">
                <ThemeSwitcher />
              </div>
              <div className="inline-flex items-center">
                <LanguageToggle />
              </div>
              <NotificationsBell />
              <div className="ml-0.5 sm:ml-1">
                <UserMenu
                  onSignOut={onSignOut}
                  onOpenShortcuts={openShortcuts}
                  onOpenCustomizeNav={() => setCustomizeNavOpen(true)}
                  isAdmin={isAdmin}
                  isSuperAdmin={roles.isSuperAdmin}
                />
              </div>
            </div>
          </header>

          {/* Breadcrumb rail — quiet, single line under the topbar */}
          {showBreadcrumbs && (
            <div className="z-10 hidden shrink-0 border-b border-border-subtle bg-surface-base px-4 py-1.5 md:flex md:px-8">
              <Breadcrumbs />
            </div>
          )}

          <DemoBanner />

          <main
            id="main-content"
            className="min-h-0 flex-1 overflow-y-auto overflow-x-hidden w-full max-w-full paper-texture px-2.5 sm:px-4 md:px-8 pt-2.5 sm:pt-5 md:pt-6 pb-[calc(4.5rem+env(safe-area-inset-bottom,0px))] md:pb-[max(1.5rem,env(safe-area-inset-bottom))]"
          >
            {/* Single consistent content container (Sprint 1.1): every
                route previously decided its own width ad hoc, or didn't
                constrain it at all, so content could stretch full-bleed on
                an ultrawide monitor. --stos-content-max-width (styles.css)
                is the same 1400px ceiling FormActions' footer already used,
                centralized here as one token instead of a second hardcoded
                number. */}
            <div
              className={cn(
                "mx-auto w-full min-w-0",
                cleanPath === "/" ||
                  cleanPath === "/dashboard" ||
                  cleanPath.startsWith("/dashboard/") ||
                  cleanPath === "/money-flow" ||
                  cleanPath === "/main-accounts-import"
                  ? "max-w-none"
                  : "max-w-[var(--stos-content-max-width)]",
              )}
            >
              <PageTransition key={currentLang}>{children}</PageTransition>
            </div>
          </main>

          {/* Mobile Bottom Navigation Bar — calibrated for one-thumb ergonomics and safe area insets */}
          {!isFormRoute && (
            <>
              <nav
                aria-label="Mobile navigation"
                className="fixed bottom-0 inset-x-0 z-30 flex h-[calc(3.5rem+env(safe-area-inset-bottom,0px))] items-center justify-around border-t border-[#c9d1d4] bg-white pb-[env(safe-area-inset-bottom,0px)] uppercase tracking-[0.02em] md:hidden shadow-lg"
              >
                <Link
                  to="/dashboard"
                  className={cn(
                    "flex flex-1 flex-col items-center justify-center py-1 text-[11px] font-medium transition-colors",
                    cleanPath === "/" ||
                      cleanPath === "/dashboard" ||
                      cleanPath.startsWith("/dashboard/")
                      ? "text-[#006788] font-bold"
                      : "text-text-muted hover:text-[#006788]",
                  )}
                >
                  <LayoutDashboard className="h-5 w-5 mb-0.5" />
                  <span>{t("nav.dashboard", "Dashboard")}</span>
                </Link>
                <Link
                  to="/enquiries"
                  className={cn(
                    "flex flex-1 flex-col items-center justify-center py-1 text-[11px] font-medium transition-colors",
                    cleanPath.startsWith("/enquiries")
                      ? "text-[#006788] font-bold"
                      : "text-text-muted hover:text-[#006788]",
                  )}
                >
                  <Globe className="h-5 w-5 mb-0.5" />
                  <span>{t("nav.leads", "Leads")}</span>
                </Link>
                <Link
                  to="/quotes"
                  className={cn(
                    "flex flex-1 flex-col items-center justify-center py-1 text-[11px] font-medium transition-colors",
                    cleanPath.startsWith("/quotes")
                      ? "text-[#006788] font-bold"
                      : "text-text-muted hover:text-[#006788]",
                  )}
                >
                  <FileText className="h-5 w-5 mb-0.5" />
                  <span>{t("nav.quotes", "Quotes")}</span>
                </Link>
                <Link
                  to="/dispatch"
                  className={cn(
                    "flex flex-1 flex-col items-center justify-center py-1 text-[11px] font-medium transition-colors",
                    cleanPath.startsWith("/dispatch")
                      ? "text-[#006788] font-bold"
                      : "text-text-muted hover:text-[#006788]",
                  )}
                >
                  <Truck className="h-5 w-5 mb-0.5" />
                  <span>{t("nav.dispatch", "Dispatch")}</span>
                </Link>
                <button
                  type="button"
                  onClick={() => setMobileNavOpen(true)}
                  className="flex flex-1 flex-col items-center justify-center py-1 text-[11px] font-medium text-text-muted hover:text-[#006788] transition-colors"
                  aria-label="Open navigation menu"
                >
                  <Menu className="h-5 w-5 mb-0.5" />
                  <span>{t("common.menu", "Menu")}</span>
                </button>
              </nav>
              {/* Native / PWA bottom safe-area underlay in signature turquoise */}
              <div
                aria-hidden="true"
                className="fixed bottom-0 inset-x-0 h-[env(safe-area-inset-bottom,0px)] bg-[#015474] z-20 pointer-events-none md:hidden"
              />
            </>
          )}
        </div>

        {searchOpen && (
          <Suspense fallback={null}>
            <GlobalSearchDialog open={searchOpen} onOpenChange={setSearchOpen} />
          </Suspense>
        )}
        {customizeNavOpen && (
          <Suspense fallback={null}>
            <CustomizeNavigationDialog open={customizeNavOpen} onOpenChange={setCustomizeNavOpen} />
          </Suspense>
        )}
        {renameTarget && (
          <Suspense fallback={null}>
            <QuickRenameTabDialog
              target={renameTarget}
              onOpenChange={(open) => {
                if (!open) setRenameTarget(null);
              }}
              onSave={(id, newLabel) => {
                rename(id, newLabel);
                setRenameTarget(null);
              }}
              onReset={(id) => {
                rename(id, null);
                setRenameTarget(null);
              }}
            />
          </Suspense>
        )}
        {copilotOpen && (
          <Suspense fallback={null}>
            <Copilot open={copilotOpen} onOpenChange={setCopilotOpen} />
          </Suspense>
        )}
        <DangerNotifications />
        <GrowthAdvisoryBroadcaster />
        <NotificationBanner />
        <StaffPermissionsPrompt />
        <AppDownloadBanner />
      </div>
    </DemoProvider>
  );
}
