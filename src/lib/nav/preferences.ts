/**
 * Per-user navigation preferences and recently-used modules.
 * Stored in localStorage under a user-scoped key so preferences never leak
 * across accounts and admins cannot alter other users' sidebars.
 *
 * Deliberately client-only: this is a pure UI personalization layer.
 */
import { useEffect, useSyncExternalStore } from "react";
import { supabase } from "@/integrations/supabase/client";
import { getStoredAuthSessionSync } from "@/lib/auth/stored-session";
import { LayoutDashboard, type LucideIcon } from "lucide-react";
import {
  NAV_GROUPS,
  NAV_ITEMS,
  NAV_ITEMS_BY_ID,
  findNavItemForPath,
  type NavGroupId,
  type NavItemDef,
} from "./config";

const PREFS_KEY = (uid: string): string => `st.navPrefs.${uid}`;
const RECENT_KEY = (uid: string): string => `st.navRecent.${uid}`;
const RECENT_MAX = 5;
const DEFAULT_PREFS = defaultPreferences();
const EMPTY_RECENT: string[] = [];

let prefsCache: { uid: string; raw: string | null; value: NavPreferences } | null = null;
let recentCache: { uid: string; raw: string | null; value: string[] } | null = null;

export interface NavPreferences {
  version: 1;
  /** Ordered list of module ids that always appear at the very top. */
  starred: string[];
  /** Module ids the user has hidden. */
  hidden: string[];
  /** Order of groups top-to-bottom. */
  groupOrder: NavGroupId[];
  /** Explicit per-group order of module ids (starred items excluded). */
  itemOrderByGroup: Partial<Record<NavGroupId, string[]>>;
  /** Groups whose bodies are currently collapsed. */
  collapsedGroups: NavGroupId[];
  /** Per-item override of the group an item lives in (drag between groups). */
  itemGroupOverrides: Record<string, NavGroupId>;
}

export function defaultPreferences(): NavPreferences {
  return {
    version: 1,
    starred: [],
    hidden: [],
    groupOrder: NAV_GROUPS.map((g) => g.id),
    itemOrderByGroup: {},
    collapsedGroups: [],
    itemGroupOverrides: {},
  };
}

function normalize(p: Partial<NavPreferences> | null | undefined): NavPreferences {
  const base = defaultPreferences();
  if (!p) return base;
  const known = new Set(NAV_ITEMS.map((i) => i.id));
  const knownGroups = new Set(NAV_GROUPS.map((g) => g.id));
  return {
    version: 1,
    starred: [],
    hidden: (p.hidden ?? []).filter((id) => known.has(id)),
    groupOrder: [
      "overview",
      ...(p.groupOrder ?? []).filter(
        (g): g is NavGroupId => knownGroups.has(g as NavGroupId) && g !== "overview",
      ),
      ...base.groupOrder.filter((g) => g !== "overview" && !(p.groupOrder ?? []).includes(g)),
    ],
    itemOrderByGroup: Object.fromEntries(
      Object.entries(p.itemOrderByGroup ?? {}).map(([g, ids]) => [
        g,
        (ids ?? []).filter((id) => known.has(id)),
      ]),
    ) as Partial<Record<NavGroupId, string[]>>,
    collapsedGroups: (p.collapsedGroups ?? []).filter((g): g is NavGroupId =>
      knownGroups.has(g as NavGroupId),
    ),
    itemGroupOverrides: Object.fromEntries(
      Object.entries(p.itemGroupOverrides ?? {}).filter(
        ([id, g]) => known.has(id) && knownGroups.has(g as NavGroupId),
      ),
    ) as Record<string, NavGroupId>,
  };
}

// ---------------- storage helpers ----------------

function readPrefs(uid: string | null): NavPreferences {
  if (typeof window === "undefined" || !uid) return DEFAULT_PREFS;
  try {
    const raw = window.localStorage.getItem(PREFS_KEY(uid));
    if (prefsCache?.uid === uid && prefsCache.raw === raw) return prefsCache.value;
    const value = normalize(raw ? (JSON.parse(raw) as Partial<NavPreferences>) : null);
    prefsCache = { uid, raw, value };
    return value;
  } catch {
    return DEFAULT_PREFS;
  }
}

function writePrefs(uid: string | null, prefs: NavPreferences): void {
  if (typeof window === "undefined" || !uid) return;
  try {
    const raw = JSON.stringify(prefs);
    window.localStorage.setItem(PREFS_KEY(uid), raw);
    prefsCache = { uid, raw, value: prefs };
    window.dispatchEvent(new CustomEvent("st.navPrefs.updated"));
  } catch {
    // ignore quota errors
  }
}

function readRecent(uid: string | null): string[] {
  if (typeof window === "undefined" || !uid) return EMPTY_RECENT;
  try {
    const raw = window.localStorage.getItem(RECENT_KEY(uid));
    if (recentCache?.uid === uid && recentCache.raw === raw) return recentCache.value;
    const parsed = raw ? (JSON.parse(raw) as unknown) : [];
    const value = Array.isArray(parsed)
      ? (parsed as string[]).filter((x) => typeof x === "string")
      : EMPTY_RECENT;
    recentCache = { uid, raw, value };
    return value;
  } catch {
    return EMPTY_RECENT;
  }
}

function writeRecent(uid: string | null, ids: string[]): void {
  if (typeof window === "undefined" || !uid) return;
  try {
    const value = ids.slice(0, RECENT_MAX);
    const raw = JSON.stringify(value);
    window.localStorage.setItem(RECENT_KEY(uid), raw);
    recentCache = { uid, raw, value };
    window.dispatchEvent(new CustomEvent("st.navRecent.updated"));
  } catch {
    // ignore quota errors
  }
}

// ---------------- current user ----------------

let cachedUid: string | null = null;
let cachedEmail: string | null = null;
const uidListeners = new Set<() => void>();

function syncUidFromLocalStorage(): void {
  const stored = getStoredAuthSessionSync();
  if (stored?.user?.id) {
    cachedUid = stored.user.id;
    cachedEmail = stored.user.email ?? null;
  }
}

function subscribeUid(cb: () => void): () => void {
  uidListeners.add(cb);
  return () => uidListeners.delete(cb);
}

function ensureUidSubscription(): void {
  if (typeof window === "undefined") return;
  if (!cachedUid) {
    syncUidFromLocalStorage();
  }
  if ((ensureUidSubscription as unknown as { _started?: boolean })._started) return;
  (ensureUidSubscription as unknown as { _started?: boolean })._started = true;

  if (!cachedUid) {
    void supabase.auth.getSession().then(({ data }) => {
      cachedUid = data.session?.user?.id ?? null;
      cachedEmail = data.session?.user?.email ?? null;
      uidListeners.forEach((cb) => cb());
    });
  }
  supabase.auth.onAuthStateChange((_event, session) => {
    cachedUid = session?.user?.id ?? null;
    cachedEmail = session?.user?.email ?? null;
    uidListeners.forEach((cb) => cb());
  });
}

// ---------------- React hooks ----------------

export function useCurrentUserId(): string | null {
  useEffect(ensureUidSubscription, []);
  return useSyncExternalStore(
    (cb) => subscribeUid(cb),
    () => cachedUid,
    () => null,
  );
}

export function useCurrentUserEmail(): string | null {
  useEffect(ensureUidSubscription, []);
  return useSyncExternalStore(
    (cb) => subscribeUid(cb),
    () => cachedEmail,
    () => null,
  );
}

function subscribePrefs(cb: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  const handler = (): void => cb();
  window.addEventListener("st.navPrefs.updated", handler);
  window.addEventListener("storage", handler);
  return () => {
    window.removeEventListener("st.navPrefs.updated", handler);
    window.removeEventListener("storage", handler);
  };
}

export function useNavPreferences(): {
  prefs: NavPreferences;
  update: (patch: (p: NavPreferences) => NavPreferences) => void;
  reset: () => void;
  replace: (p: NavPreferences) => void;
  ready: boolean;
} {
  const uid = useCurrentUserId();
  const prefs = useSyncExternalStore(
    subscribePrefs,
    () => (uid ? readPrefs(uid) : DEFAULT_PREFS),
    () => DEFAULT_PREFS,
  );

  return {
    prefs,
    ready: !!uid,
    update: (patch) => writePrefs(uid, normalize(patch(prefs))),
    replace: (p) => writePrefs(uid, normalize(p)),
    reset: () => writePrefs(uid, defaultPreferences()),
  };
}

function subscribeRecent(cb: () => void): () => void {
  if (typeof window === "undefined") return () => {};
  const handler = (): void => cb();
  window.addEventListener("st.navRecent.updated", handler);
  window.addEventListener("storage", handler);
  return () => {
    window.removeEventListener("st.navRecent.updated", handler);
    window.removeEventListener("storage", handler);
  };
}

export function useRecentNav(): string[] {
  const uid = useCurrentUserId();
  return useSyncExternalStore(
    subscribeRecent,
    () => (uid ? readRecent(uid) : EMPTY_RECENT),
    () => EMPTY_RECENT,
  );
}

export function trackNavVisit(pathname: string): void {
  const uid = cachedUid;
  if (!uid) return;
  const match = findNavItemForPath(pathname);
  if (!match) return;
  const existing = readRecent(uid).filter((id) => id !== match.id);
  writeRecent(uid, [match.id, ...existing]);
}

// ---------------- derived views ----------------

export interface ResolvedNavGroup {
  id: NavGroupId;
  label: string;
  icon: LucideIcon;
  to?: string;
  items: NavItemDef[];
}

export interface ResolvedNav {
  starred: NavItemDef[];
  groups: ResolvedNavGroup[];
  hidden: NavItemDef[];
}

import type { AppRole } from "@/lib/admin/users";

function isGroupAllowed(
  group: (typeof NAV_GROUPS)[number],
  isAdmin: boolean,
  isSuperAdmin: boolean,
  userRoles: readonly AppRole[],
): boolean {
  if (group.superAdminOnly && !isSuperAdmin) return false;
  if (group.adminOnly && !isAdmin) return false;
  if (!group.allowedRoles || group.allowedRoles.length === 0) return true;
  if (isSuperAdmin) return true;
  if (group.allowedRoles.length === 1 && group.allowedRoles[0] === "super_admin") return false;
  if (isAdmin) {
    return group.allowedRoles.includes("admin");
  }
  return group.allowedRoles.some((r) => userRoles.includes(r));
}

const ECD_STORAGE_SCRUBBED_KEY = "stos_ecd_scrubbed_state";

export function isEcdScrubbed(): boolean {
  if (typeof window === "undefined" || !window.localStorage) return false;
  return localStorage.getItem(ECD_STORAGE_SCRUBBED_KEY) === "true";
}

export function setEcdScrubbedState(scrubbed: boolean): void {
  if (typeof window === "undefined" || !window.localStorage) return;
  if (scrubbed) {
    localStorage.setItem(ECD_STORAGE_SCRUBBED_KEY, "true");
  } else {
    localStorage.removeItem(ECD_STORAGE_SCRUBBED_KEY);
  }
}

export function isItemAllowed(
  item: NavItemDef,
  isAdmin: boolean,
  isSuperAdmin: boolean,
  userRoles: readonly AppRole[],
  userEmail?: string,
): boolean {
  // When ECD (Erase Cash Data) is active, hide cashbook entirely
  if (item.id === "ramans-cashbook" && isEcdScrubbed()) {
    return false;
  }
  if (item.id === "ramans-cashbook" && userEmail?.toLowerCase() === "raman.pupneja@gmail.com") {
    return true;
  }
  if (item.superAdminOnly && !isSuperAdmin) return false;
  if (item.adminOnly && !isAdmin) return false;
  if (!item.allowedRoles || item.allowedRoles.length === 0) return true;
  if (isSuperAdmin) return true;
  if (item.allowedRoles.length === 1 && item.allowedRoles[0] === "super_admin") return false;
  if (isAdmin) {
    return item.allowedRoles.includes("admin");
  }
  return item.allowedRoles.some((r) => userRoles.includes(r));
}

/**
 * Resolve the user's preferences against the current NAV_ITEMS catalog.
 * New modules added later automatically appear in their default group at the
 * end. Role-restricted and admin-only items are filtered according to user roles.
 */
export function resolveNav(
  prefs: NavPreferences,
  isAdmin: boolean,
  userRolesOrSuperAdmin: readonly AppRole[] | boolean = [],
  maybeUserRoles: readonly AppRole[] = [],
  userEmail?: string,
): ResolvedNav {
  const isSuperAdmin =
    typeof userRolesOrSuperAdmin === "boolean"
      ? userRolesOrSuperAdmin
      : userRolesOrSuperAdmin.includes("super_admin");
  const userRoles =
    typeof userRolesOrSuperAdmin === "boolean" ? maybeUserRoles : userRolesOrSuperAdmin;

  const visibleItems = NAV_ITEMS.filter((i) =>
    isItemAllowed(i, isAdmin, isSuperAdmin, userRoles, userEmail),
  );
  const hiddenSet = new Set(prefs.hidden);

  const starred = prefs.starred
    .map((id) => NAV_ITEMS_BY_ID[id])
    .filter(
      (i): i is NavItemDef =>
        !!i &&
        isItemAllowed(i, isAdmin, isSuperAdmin, userRoles, userEmail) &&
        !hiddenSet.has(i.id),
    );

  const starredSet = new Set(starred.map((i) => i.id));

  const effectiveGroup = (item: NavItemDef): NavGroupId =>
    prefs.itemGroupOverrides[item.id] ?? item.group;

  const groups: ResolvedNavGroup[] = prefs.groupOrder
    .filter((gid) => {
      const def = NAV_GROUPS.find((g) => g.id === gid);
      return def && isGroupAllowed(def, isAdmin, isSuperAdmin, userRoles);
    })
    .map((gid) => {
      const def = NAV_GROUPS.find((g) => g.id === gid);
      const catalog = visibleItems.filter((i) => effectiveGroup(i) === gid);
      const explicit = prefs.itemOrderByGroup[gid] ?? [];
      const ordered: NavItemDef[] = [];
      for (const id of explicit) {
        const item = catalog.find((i) => i.id === id);
        if (item) ordered.push(item);
      }
      for (const item of catalog) {
        if (!ordered.some((i) => i.id === item.id)) ordered.push(item);
      }
      return {
        id: gid,
        label: def?.label ?? gid,
        icon: def?.icon ?? LayoutDashboard,
        to: def?.to,
        items: ordered.filter((i) => !hiddenSet.has(i.id)),
      };
    })
    .filter((g) => g.items.length > 0 || g.id === "overview" || Boolean(g.to));

  const hidden = NAV_ITEMS.filter(
    (i) => hiddenSet.has(i.id) && isItemAllowed(i, isAdmin, isSuperAdmin, userRoles),
  );

  return { starred, groups, hidden };
}
