"use client";

import {
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { signOut } from "next-auth/react";
import { AnimatePresence, motion } from "framer-motion";
import {
  Bell,
  ChevronRight,
  Command,
  KeyRound,
  LogOut,
  Menu,
  Search,
  Sparkles,
  X,
} from "lucide-react";
import { UserRole } from "@/src/generated/prisma/enums";
import { cn } from "@/src/components/uhms/cn";
import { formatLabel } from "@/src/components/uhms/primitives";
import { AmbientBackground } from "@/src/components/uhms/ambient";
import { FloatingPanel, PageTransition } from "@/src/components/uhms/motion";
import { GlassTooltip } from "@/src/components/uhms/tooltip";
import { HubMark } from "@/src/components/uhms/hub-mark";
import {
  ALL_HUBS_FILTER,
  HUB_COOKIE,
  HUB_COOKIE_MAX_AGE,
  HUBS,
  type HubBrand,
} from "@/src/lib/hubs";
import { flattenNav, isNavActive, navForRole } from "./dashboard-nav";
import AssistantPanel from "./assistant-panel";

export default function DashboardShell({
  role,
  userName,
  userEmail,
  hub,
  selectedHubId,
  children,
}: {
  role: UserRole;
  userName: string;
  userEmail: string;
  hub: HubBrand;
  selectedHubId?: string | null;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [searchOpen, setSearchOpen] = useState(false);
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [notifications, setNotifications] = useState<
    { id: string; title: string; detail: string; href: string | null }[]
  >([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [notificationsLoading, setNotificationsLoading] = useState(false);
  const [notificationsError, setNotificationsError] = useState(false);
  const isMac = useSyncExternalStore(
    () => () => {},
    () => /mac|iphone|ipad|ipod/i.test(navigator.platform),
    () => false,
  );
  const headerRef = useRef<HTMLDivElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const sections = navForRole(role);
  const navItems = useMemo(() => flattenNav(sections), [sections]);
  const primaryNav = useMemo(() => navItems.slice(0, 4), [navItems]);

  const activeItem = useMemo(
    () =>
      [...navItems]
        .sort((a, b) => b.href.length - a.href.length)
        .find((item) => isNavActive(pathname, item.href)),
    [navItems, pathname],
  );

  const searchResults = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query) {
      return [];
    }
    return navItems.filter((item) => item.label.toLowerCase().includes(query));
  }, [navItems, search]);

  useEffect(() => {
    let cancelled = false;

    async function loadUnreadCount() {
      try {
        const response = await fetch("/api/notifications");
        if (!response.ok) {
          return;
        }
        const data: {
          notifications?: { id: string; title: string; detail: string; href: string | null }[];
          unread?: number;
        } = await response.json();
        if (!cancelled) {
          setNotifications(data.notifications ?? []);
          setUnreadCount(data.unread ?? 0);
        }
      } catch {
        // A quiet failure keeps the shell usable; the bell retries on click.
      }
    }

    void loadUnreadCount();
    return () => {
      cancelled = true;
    };
  }, [pathname]);

  useEffect(() => {
    function onPointerDown(event: MouseEvent) {
      if (!headerRef.current?.contains(event.target as Node)) {
        setSearchOpen(false);
        setNotificationsOpen(false);
        setProfileOpen(false);
      }
    }

    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setSidebarOpen(false);
        setSearchOpen(false);
        setNotificationsOpen(false);
        setProfileOpen(false);
      }
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        searchRef.current?.focus();
        setSearchOpen(true);
      }
    }

    document.addEventListener("mousedown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("mousedown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, []);

  function closeMenus() {
    setSearchOpen(false);
    setNotificationsOpen(false);
    setProfileOpen(false);
  }

  function navigate(href: string) {
    router.push(href);
    setSearch("");
    closeMenus();
    setSidebarOpen(false);
  }

  function changeHub(value: string) {
    document.cookie = `${HUB_COOKIE}=${encodeURIComponent(value)}; path=/; max-age=${HUB_COOKIE_MAX_AGE}; samesite=lax${window.location.protocol === "https:" ? "; secure" : ""}`;
    router.refresh();
  }

  async function loadNotifications() {
    setNotificationsLoading(true);
    setNotificationsError(false);
    try {
      const response = await fetch("/api/notifications");
      if (!response.ok) {
        throw new Error("Unable to load notifications");
      }
      const data: {
        notifications?: { id: string; title: string; detail: string; href: string | null }[];
        unread?: number;
      } = await response.json();
      setNotifications(data.notifications ?? []);
      setUnreadCount(data.unread ?? 0);
    } catch {
      setNotifications([]);
      setNotificationsError(true);
    } finally {
      setNotificationsLoading(false);
    }
  }

  return (
    <div className="relative min-h-screen lg:pl-[18.75rem]">
      <AmbientBackground />

      <AnimatePresence>
        {sidebarOpen ? (
          <motion.button
            key="sidebar-overlay"
            type="button"
            aria-label="Close menu"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.22 }}
            className="fixed inset-0 z-30 cursor-default bg-slate-950/30 backdrop-blur-sm lg:hidden"
            onClick={() => setSidebarOpen(false)}
          />
        ) : null}
      </AnimatePresence>

      <aside
        id="dashboard-navigation"
        aria-label="Dashboard navigation"
        className={cn(
          "glass-panel glass-sheen fixed inset-y-0 left-0 z-40 flex w-[17.25rem] flex-col rounded-r-[2rem] shadow-[0_40px_90px_-50px_rgba(15,23,42,0.6)] transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] lg:inset-y-auto lg:top-3 lg:bottom-3 lg:left-3 lg:rounded-[1.75rem]",
          sidebarOpen ? "translate-x-0" : "-translate-x-full lg:translate-x-0",
        )}
      >
        <div className="flex h-[4.5rem] shrink-0 items-center justify-between border-b border-white/55 px-4">
          <Link
            href="/dashboard"
            className="group flex items-center gap-3"
            onClick={() => setSidebarOpen(false)}
          >
            <HubMark
              hub={hub}
              size={40}
              className="h-10 w-10 rounded-2xl shadow-[0_16px_30px_-14px_rgba(29,78,216,0.55)] transition-transform duration-300 group-hover:scale-[1.05] group-hover:rotate-[-2deg]"
            />
            <span className="leading-tight">
              <span className="block text-[0.95rem] font-semibold tracking-tight text-slate-900">
                {hub.name}
              </span>
              <span className="block text-[10px] font-medium tracking-[0.12em] text-slate-500 uppercase">
                {hub.subtitle}
              </span>
            </span>
          </Link>
          <button
            type="button"
            className="press-soft rounded-xl border border-white/65 bg-white/45 p-1.5 text-slate-600 backdrop-blur transition hover:bg-white/75 lg:hidden"
            onClick={() => setSidebarOpen(false)}
            aria-label="Close navigation"
          >
            <X size={18} />
          </button>
        </div>

        {role === UserRole.SUPER_ADMIN ? (
          <div className="border-b border-white/55 px-4 py-3">
            <label
              htmlFor="admin-hub-filter"
              className="mb-1.5 block text-[10px] font-semibold tracking-[0.14em] text-slate-500 uppercase"
            >
              Viewing hub
            </label>
            <select
              id="admin-hub-filter"
              value={selectedHubId ?? ALL_HUBS_FILTER}
              onChange={(event) => changeHub(event.target.value)}
              className="w-full rounded-xl border border-white/70 bg-white/70 px-3 py-2 text-xs font-semibold text-slate-800 shadow-sm outline-none focus-visible:ring-2 focus-visible:ring-uhms-blue/40"
            >
              <option value={ALL_HUBS_FILTER}>All hubs</option>
              {HUBS.map((entry) => (
                <option key={entry.id} value={entry.id}>
                  {entry.name} ({entry.city})
                </option>
              ))}
            </select>
          </div>
        ) : null}

        <nav className="uhms-scroll flex-1 overflow-y-auto px-3 py-5">
          {sections.map((section) => (
            <div key={section.title} className="mb-6 last:mb-0">
              <p className="mb-2 px-3 text-[9px] font-semibold tracking-[0.2em] text-slate-400 uppercase">
                {section.title}
              </p>
              <ul className="space-y-1">
                {section.items.map((item) => {
                  const active = isNavActive(pathname, item.href);
                  const Icon = item.icon;
                  return (
                    <li key={`${item.href}-${item.label}`}>
                      <Link
                        href={item.href}
                        onClick={() => setSidebarOpen(false)}
                        aria-current={active ? "page" : undefined}
                        className={cn(
                          "group relative flex items-center gap-3 rounded-2xl px-3 py-2.5 text-[13px] font-medium transition-all duration-200",
                          active
                            ? "text-white"
                            : "text-slate-600 hover:translate-x-0.5 hover:bg-white/55 hover:text-slate-900",
                        )}
                      >
                        {active ? (
                          <motion.span
                            layoutId="uhms-nav-pill"
                            aria-hidden="true"
                            className="absolute inset-0 rounded-2xl border border-white/25 bg-[linear-gradient(135deg,rgba(59,130,246,0.94),rgba(29,78,216,0.98))] shadow-[0_18px_34px_-18px_rgba(29,78,216,0.95),inset_0_1px_0_rgba(255,255,255,0.4)]"
                            transition={{ type: "spring", stiffness: 380, damping: 34 }}
                          />
                        ) : null}
                        <span
                          className={cn(
                            "relative flex h-7 w-7 shrink-0 items-center justify-center rounded-xl transition-colors duration-200",
                            active
                              ? "bg-white/15 text-white"
                              : "text-slate-400 group-hover:text-uhms-blue",
                          )}
                        >
                          <Icon
                            size={17}
                            strokeWidth={active ? 2.2 : 1.9}
                            aria-hidden="true"
                            className="transition-transform duration-200 group-hover:scale-[1.08]"
                          />
                        </span>
                        <span className="relative truncate">{item.label}</span>
                        {active ? (
                          <ChevronRight
                            size={14}
                            aria-hidden="true"
                            className="relative ml-auto text-white/80"
                          />
                        ) : null}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </nav>

        <div className="shrink-0 space-y-2.5 border-t border-white/55 p-3.5">
          <div className="glass-inset flex items-center gap-3 rounded-2xl px-3 py-2.5">
            <span className="relative flex h-9 w-9 items-center justify-center rounded-full bg-[linear-gradient(135deg,#5b8dff,#1d4ed8)] text-xs font-bold text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.45)]">
              {userName.charAt(0).toUpperCase()}
              <span className="absolute -right-0.5 -bottom-0.5 h-2.5 w-2.5 rounded-full border-2 border-white bg-emerald-500" />
            </span>
            <span className="min-w-0 leading-tight">
              <span className="block truncate text-xs font-semibold text-slate-800">
                {userName}
              </span>
              <span className="block truncate text-[10px] text-slate-500">
                {formatLabel(role)}
              </span>
            </span>
            <Sparkles
              size={14}
              aria-hidden="true"
              className="ml-auto shrink-0 text-uhms-blue/60"
            />
          </div>
          <p className="px-2 text-[10px] leading-4 text-slate-500">
            <span className="font-semibold text-slate-600">Secure session</span> ·
            role-based access is active.
          </p>
        </div>
      </aside>

      <div className="flex min-h-screen min-w-0 flex-col">
        <div className="sticky top-2.5 z-20 px-3 pt-2.5 sm:px-4 lg:top-3 lg:px-6 lg:pt-3">
          <header
            ref={headerRef}
            className="glass-strong relative flex min-h-16 items-center gap-2 rounded-[1.35rem] px-2.5 py-2 sm:gap-3 sm:px-3"
          >
            <button
              type="button"
              className="press-soft rounded-xl border border-white/70 bg-white/50 p-2 text-slate-600 backdrop-blur transition hover:bg-white/80 lg:hidden"
              onClick={() => setSidebarOpen(true)}
              aria-label="Open menu"
              aria-expanded={sidebarOpen}
              aria-controls="dashboard-navigation"
            >
              <Menu size={20} />
            </button>

            <div className="hidden min-w-0 shrink-0 items-center gap-2 md:flex">
              <span className="text-[10px] font-semibold tracking-[0.16em] text-slate-400 uppercase">
                {hub.name}
              </span>
              <ChevronRight size={13} className="text-slate-300" aria-hidden="true" />
              <span className="max-w-[10rem] truncate text-sm font-semibold text-slate-800">
                {activeItem?.label ?? "Dashboard"}
              </span>
            </div>

            <div className="relative ml-auto w-full max-w-xl min-w-0 sm:max-w-sm">
              <Search
                size={15}
                className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-slate-400"
                aria-hidden="true"
              />
              <input
                ref={searchRef}
                type="search"
                value={search}
                onChange={(event) => {
                  setSearch(event.target.value);
                  setSearchOpen(true);
                  setNotificationsOpen(false);
                  setProfileOpen(false);
                }}
                onFocus={() => setSearchOpen(true)}
                placeholder="Search your workspace…"
                className="glass-field h-10 py-2 pr-14 pl-9 text-sm"
                aria-label="Search dashboard pages"
                aria-controls="dashboard-search-results"
                aria-keyshortcuts="Control+K Meta+K"
              />
              <span className="pointer-events-none absolute top-1/2 right-2 hidden -translate-y-1/2 items-center gap-0.5 rounded-lg border border-white/70 bg-white/55 px-1.5 py-1 text-[10px] font-semibold text-slate-400 backdrop-blur sm:flex">
                {isMac ? (
                  <>
                    <Command size={10} aria-hidden="true" />K
                  </>
                ) : (
                  "Ctrl K"
                )}
              </span>
              <AnimatePresence>
                {searchOpen ? (
                  <FloatingPanel
                    key="search-results"
                    align="left"
                    className="glass-popover absolute top-full right-0 left-0 z-30 mt-2 overflow-hidden rounded-2xl"
                  >
                    <div id="dashboard-search-results">
                      {search.trim() === "" ? (
                        <div className="py-2">
                          <p className="px-4 py-1.5 text-[10px] font-semibold tracking-[0.16em] text-slate-400 uppercase">
                            Jump to
                          </p>
                          {primaryNav.map((item) => (
                            <button
                              key={item.href}
                              type="button"
                              className="flex w-full items-center gap-3 px-4 py-2.5 text-left text-sm text-slate-800 transition-colors duration-150 hover:bg-white/70"
                              onClick={() => navigate(item.href)}
                            >
                              <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-blue-500/10 text-uhms-blue">
                                <item.icon size={15} />
                              </span>
                              {item.label}
                            </button>
                          ))}
                        </div>
                      ) : searchResults.length === 0 ? (
                        <p className="px-4 py-3 text-sm text-slate-600">
                          No matching pages. Search looks through your navigation
                          only.
                        </p>
                      ) : (
                        <ul className="py-1">
                          {searchResults.map((item) => (
                            <li key={`${item.href}-${item.label}`}>
                              <button
                                type="button"
                                className="flex w-full items-center gap-3 px-4 py-2.5 text-left text-sm text-slate-800 transition-colors duration-150 hover:bg-white/70"
                                onClick={() => navigate(item.href)}
                              >
                                <item.icon size={16} className="text-uhms-blue" />
                                {item.label}
                              </button>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  </FloatingPanel>
                ) : null}
              </AnimatePresence>
            </div>

            <GlassTooltip
              label="Notifications"
              placement="bottom"
              enabled={!notificationsOpen}
              className="shrink-0"
            >
              <div className="relative">
                <button
                  type="button"
                  className="press-soft relative rounded-xl border border-white/65 bg-white/45 p-2 text-slate-600 backdrop-blur transition hover:bg-white/80"
                  aria-label="Notifications"
                  aria-expanded={notificationsOpen}
                  onClick={() => {
                    const next = !notificationsOpen;
                    setNotificationsOpen(next);
                    setProfileOpen(false);
                    setSearchOpen(false);
                    if (next) {
                      void loadNotifications();
                    }
                  }}
                >
                  <Bell size={19} />
                  {unreadCount > 0 ? (
                    <span className="absolute -top-1 -right-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-rose-600 px-1 text-[10px] font-bold text-white shadow-[0_0_0_3px_rgba(255,255,255,0.65)]">
                      {unreadCount > 99 ? "99+" : unreadCount}
                    </span>
                  ) : null}
                </button>
              <AnimatePresence>
                {notificationsOpen ? (
                  <FloatingPanel
                    key="notifications"
                    className="glass-popover absolute right-0 z-30 mt-2 w-[min(20rem,calc(100vw-1.5rem))] overflow-hidden rounded-2xl"
                  >
                    <div className="flex items-center justify-between gap-2 border-b border-white/60 px-4 py-3">
                      <p className="text-sm font-semibold text-slate-900">
                        Notifications
                      </p>
                      {notifications.length > 0 ? (
                        <span className="rounded-full border border-blue-500/15 bg-blue-500/10 px-2 py-0.5 text-[11px] font-semibold text-uhms-blue">
                          {notifications.length}
                        </span>
                      ) : null}
                    </div>
                    {notificationsLoading ? (
                      <div className="space-y-2 px-4 py-4" role="status">
                        <span className="skeleton block h-3 w-3/4 rounded-full" />
                        <span className="skeleton block h-3 w-1/2 rounded-full" />
                      </div>
                    ) : notificationsError ? (
                      <p className="px-4 py-4 text-sm text-rose-700" role="alert">
                        Unable to load notifications. Try again in a moment.
                      </p>
                    ) : notifications.length === 0 ? (
                      <p className="px-4 py-4 text-sm leading-6 text-slate-600">
                        You are all caught up. Deadlines, results and lesson alerts
                        appear here.
                      </p>
                    ) : (
                      <>
                        <ul className="uhms-scroll max-h-80 divide-y divide-white/55 overflow-y-auto">
                          {notifications.slice(0, 6).map((notification) => (
                            <li key={notification.id}>
                              <Link
                                href={
                                  notification.href ?? "/dashboard/notifications"
                                }
                                onClick={closeMenus}
                                className="block px-4 py-3 transition-colors duration-150 hover:bg-white/65"
                              >
                                <span className="block text-sm font-semibold text-slate-900">
                                  {notification.title}
                                </span>
                                <span className="mt-0.5 block text-xs leading-5 text-slate-600">
                                  {notification.detail}
                                </span>
                              </Link>
                            </li>
                          ))}
                        </ul>
                        <Link
                          href="/dashboard/notifications"
                          onClick={closeMenus}
                          className="block border-t border-white/60 px-4 py-2.5 text-center text-xs font-semibold text-uhms-blue transition-colors duration-150 hover:bg-white/60"
                        >
                          View all notifications
                        </Link>
                      </>
                    )}
                  </FloatingPanel>
                ) : null}
              </AnimatePresence>
              </div>
            </GlassTooltip>

            <div className="relative shrink-0">
              <button
                type="button"
                className="press-soft flex items-center gap-2.5 rounded-2xl border border-transparent p-1 transition hover:border-white/65 hover:bg-white/50 sm:pr-2"
                aria-expanded={profileOpen}
                aria-haspopup="menu"
                onClick={() => {
                  setProfileOpen((open) => !open);
                  setNotificationsOpen(false);
                  setSearchOpen(false);
                }}
              >
                <span className="flex h-9 w-9 items-center justify-center rounded-full bg-[linear-gradient(135deg,#5b8dff,#1d4ed8)] text-sm font-bold text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.45)]">
                  {userName.charAt(0).toUpperCase()}
                </span>
                <span className="hidden text-left xl:block">
                  <span className="block max-w-[10rem] truncate text-sm font-semibold text-slate-900">
                    {userName}
                  </span>
                  <span className="block text-[10px] text-slate-500">
                    {formatLabel(role)}
                  </span>
                </span>
              </button>
              <AnimatePresence>
                {profileOpen ? (
                  <FloatingPanel
                    key="profile-menu"
                    className="glass-popover absolute right-0 z-30 mt-2 w-64 overflow-hidden rounded-2xl py-2"
                  >
                    <div role="menu">
                      <div className="border-b border-white/60 px-4 py-3">
                        <p className="text-sm font-semibold text-slate-900">
                          {userName}
                        </p>
                        <p className="truncate text-xs text-slate-500">{userEmail}</p>
                        <span className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-emerald-500/12 px-2 py-0.5 text-[10px] font-semibold text-emerald-800 ring-1 ring-emerald-600/20 ring-inset">
                          <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                          {formatLabel(role)}
                        </span>
                      </div>
                      <Link
                        href="/account/change-password"
                        role="menuitem"
                        className="flex items-center gap-2 px-4 py-2.5 text-sm text-slate-700 transition-colors duration-150 hover:bg-white/65"
                        onClick={closeMenus}
                      >
                        <KeyRound size={16} />
                        Change password
                      </Link>
                      <button
                        type="button"
                        role="menuitem"
                        className="flex w-full items-center gap-2 px-4 py-2.5 text-left text-sm text-rose-700 transition-colors duration-150 hover:bg-rose-500/10"
                        onClick={() => {
                          closeMenus();
                          void signOut({ callbackUrl: "/login" });
                        }}
                      >
                        <LogOut size={16} />
                        Sign out
                      </button>
                    </div>
                  </FloatingPanel>
                ) : null}
              </AnimatePresence>
            </div>
          </header>
        </div>

        <main className="flex-1 px-3 py-6 pb-28 sm:px-5 lg:px-6 lg:py-8 lg:pb-12">
          <PageTransition routeKey={pathname}>{children}</PageTransition>
        </main>
      </div>

      {/* Floating mobile dock — the reference's anchored navigation in miniature. */}
      <nav
        aria-label="Quick navigation"
        className="glass-strong fixed bottom-3 left-1/2 z-40 flex -translate-x-1/2 items-center gap-1 rounded-full px-1.5 py-1.5 shadow-[0_24px_50px_-22px_rgba(15,23,42,0.55)] lg:hidden"
      >
        {primaryNav.map((item) => {
          const active = isNavActive(pathname, item.href);
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-label={item.label}
              aria-current={active ? "page" : undefined}
              className={cn(
                "press-soft relative flex h-11 w-11 items-center justify-center rounded-full transition-colors",
                active ? "text-white" : "text-slate-500 hover:text-uhms-blue",
              )}
            >
              {active ? (
                <motion.span
                  layoutId="uhms-dock-pill"
                  aria-hidden="true"
                  className="absolute inset-0 rounded-full bg-[linear-gradient(135deg,#3b82f6,#1d4ed8)] shadow-[0_12px_24px_-12px_rgba(29,78,216,0.9),inset_0_1px_0_rgba(255,255,255,0.4)]"
                  transition={{ type: "spring", stiffness: 420, damping: 34 }}
                />
              ) : null}
              <Icon size={19} className="relative" aria-hidden="true" />
            </Link>
          );
        })}
        <span aria-hidden="true" className="mx-0.5 h-6 w-px bg-white/60" />
        <button
          type="button"
          aria-label="Open full menu"
          onClick={() => setSidebarOpen(true)}
          className="press-soft flex h-11 w-11 items-center justify-center rounded-full text-slate-600 transition-colors hover:text-uhms-blue"
        >
          <Menu size={19} />
        </button>
      </nav>
      <AssistantPanel role={role} userName={userName} />
    </div>
  );
}
