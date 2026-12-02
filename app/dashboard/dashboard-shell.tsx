"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { signOut } from "next-auth/react";
import { AnimatePresence, motion } from "framer-motion";
import {
  Bell,
  ChevronRight,
  KeyRound,
  LogOut,
  Menu,
  Search,
  X,
} from "lucide-react";
import { UserRole } from "@/src/generated/prisma/enums";
import { cn } from "@/src/components/uhms/cn";
import { formatLabel } from "@/src/components/uhms/primitives";
import { AmbientBackground } from "@/src/components/uhms/ambient";
import { HubMark } from "@/src/components/uhms/hub-mark";
import { FloatingPanel, PageTransition } from "@/src/components/uhms/motion";
import type { HubBrand } from "@/src/lib/hubs";
import { flattenNav, isNavActive, navForRole } from "./dashboard-nav";
import AssistantPanel from "./assistant-panel";

export default function DashboardShell({
  role,
  userName,
  userEmail,
  hub,
  children,
}: {
  role: UserRole;
  userName: string;
  userEmail: string;
  hub: HubBrand;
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
  const headerRef = useRef<HTMLElement>(null);
  const sections = navForRole(role);
  const navItems = useMemo(() => flattenNav(sections), [sections]);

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
        const data: { notifications?: { id: string; title: string; detail: string; href: string | null }[]; unread?: number } =
          await response.json();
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
    <div className="relative min-h-screen lg:pl-[19.5rem]">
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
            transition={{ duration: 0.2 }}
            className="fixed inset-0 z-30 cursor-default bg-slate-950/35 backdrop-blur-sm lg:hidden"
            onClick={() => setSidebarOpen(false)}
          />
        ) : null}
      </AnimatePresence>

      <aside
        id="dashboard-navigation"
        aria-label="Dashboard navigation"
        className={cn(
          "glass-panel glass-sheen fixed inset-y-0 left-0 z-40 flex w-72 flex-col rounded-r-[1.75rem] transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] lg:inset-y-auto lg:top-3 lg:bottom-3 lg:left-3 lg:rounded-3xl",
          sidebarOpen
            ? "translate-x-0"
            : "-translate-x-full lg:translate-x-0",
        )}
      >
        <div className="flex h-16 shrink-0 items-center justify-between border-b border-white/55 px-5">
          <Link
            href="/dashboard"
            className="group flex items-center gap-3"
            onClick={() => setSidebarOpen(false)}
          >
            <HubMark
              hub={hub}
              size={36}
              className="h-9 w-9 rounded-2xl shadow-[0_14px_26px_-14px_rgba(29,78,216,0.75)] transition-transform duration-200 group-hover:scale-[1.04]"
            />
            <span className="leading-tight">
              <span className="block text-base font-semibold tracking-tight text-slate-900">
                {hub.name}
              </span>
              <span className="block text-[11px] font-medium tracking-wide text-slate-500">
                {hub.subtitle}
              </span>
            </span>
          </Link>
          <button
            type="button"
            className="press rounded-xl border border-white/60 bg-white/40 p-1.5 text-slate-600 backdrop-blur transition hover:bg-white/70 lg:hidden"
            onClick={() => setSidebarOpen(false)}
            aria-label="Close navigation"
          >
            <X size={18} />
          </button>
        </div>

        <nav className="uhms-scroll flex-1 overflow-y-auto px-3 py-5">
          {sections.map((section) => (
            <div key={section.title} className="mb-6 last:mb-0">
              <p className="mb-2 px-3 text-[10px] font-semibold tracking-[0.18em] text-slate-400 uppercase">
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
                          "group relative flex items-center gap-3 rounded-2xl px-3 py-2.5 text-sm font-medium transition-colors duration-200",
                          active
                            ? "text-white"
                            : "text-slate-600 hover:bg-white/55 hover:text-slate-900",
                        )}
                      >
                        {active ? (
                          <motion.span
                            layoutId="uhms-nav-pill"
                            aria-hidden="true"
                            className="absolute inset-0 rounded-2xl bg-[linear-gradient(135deg,rgba(59,130,246,0.95),rgba(29,78,216,0.98))] shadow-[0_16px_30px_-18px_rgba(29,78,216,0.95),inset_0_1px_0_rgba(255,255,255,0.35)]"
                            transition={{ type: "spring", stiffness: 380, damping: 34 }}
                          />
                        ) : null}
                        <Icon
                          size={18}
                          strokeWidth={active ? 2.2 : 1.9}
                          aria-hidden="true"
                          className={cn(
                            "relative transition-transform duration-200 group-hover:scale-[1.06]",
                            active ? "text-white" : "text-slate-400",
                          )}
                        />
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

        <div className="shrink-0 border-t border-white/55 px-4 py-4">
          <div className="glass-inset flex items-center gap-3 rounded-2xl px-3 py-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[linear-gradient(135deg,#3b82f6,#1d4ed8)] text-xs font-bold text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.4)]">
              {userName.charAt(0).toUpperCase()}
            </span>
            <span className="min-w-0 leading-tight">
              <span className="block truncate text-xs font-semibold text-slate-800">
                {userName}
              </span>
              <span className="block truncate text-[11px] text-slate-500">
                {formatLabel(role)}
              </span>
            </span>
          </div>
        </div>
      </aside>

      <div className="flex min-h-screen min-w-0 flex-col">
        <header
          ref={headerRef}
          className="sticky top-0 z-20 flex h-16 items-center gap-3 border-b border-white/50 bg-white/45 px-4 backdrop-blur-xl sm:px-6"
        >
          <button
            type="button"
            className="press rounded-xl border border-white/60 bg-white/40 p-2 text-slate-600 backdrop-blur transition hover:bg-white/70 lg:hidden"
            onClick={() => setSidebarOpen(true)}
            aria-label="Open menu"
            aria-expanded={sidebarOpen}
            aria-controls="dashboard-navigation"
          >
            <Menu size={20} />
          </button>

          <div className="hidden min-w-0 items-center gap-2 lg:flex">
            <span className="text-xs font-semibold tracking-[0.14em] text-slate-400 uppercase">
              UHMS
            </span>
            <ChevronRight size={14} className="text-slate-300" aria-hidden="true" />
            <span className="truncate text-sm font-semibold text-slate-800">
              {activeItem?.label ?? "Dashboard"}
            </span>
          </div>

          <div className="relative ml-auto w-full max-w-md lg:max-w-sm">
            <Search
              size={16}
              className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-slate-400"
              aria-hidden="true"
            />
            <input
              type="search"
              value={search}
              onChange={(event) => {
                setSearch(event.target.value);
                setSearchOpen(true);
                setNotificationsOpen(false);
                setProfileOpen(false);
              }}
              onFocus={() => setSearchOpen(true)}
              placeholder="Search pages you can open…"
              className="w-full rounded-2xl border border-white/70 bg-white/55 py-2 pr-3 pl-10 text-sm text-slate-900 shadow-[inset_0_1px_0_rgba(255,255,255,0.9)] backdrop-blur-md outline-none transition placeholder:text-slate-400 focus:border-uhms-blue/50 focus:bg-white/85 focus:ring-4 focus:ring-blue-500/15"
              aria-label="Search dashboard pages"
              aria-controls="dashboard-search-results"
            />
            <AnimatePresence>
              {searchOpen && search.trim() ? (
                <FloatingPanel
                  key="search-results"
                  align="left"
                  className="glass-popover absolute top-full right-0 left-0 z-30 mt-2 overflow-hidden rounded-2xl"
                >
                  <div id="dashboard-search-results">
                    {searchResults.length === 0 ? (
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

          <div className="relative">
            <button
              type="button"
              className="press relative rounded-xl border border-white/60 bg-white/40 p-2 text-slate-600 backdrop-blur transition hover:bg-white/70"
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
              <Bell size={20} />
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
                  className="glass-popover absolute right-0 z-30 mt-2 w-80 overflow-hidden rounded-2xl"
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
                    <p className="flex items-center gap-2 px-4 py-4 text-sm text-slate-600" role="status">
                      <span
                        aria-hidden="true"
                        className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-white/70 border-t-uhms-blue"
                      />
                      Loading alerts…
                    </p>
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
                              href={notification.href ?? "/dashboard/notifications"}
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

          <div className="relative">
            <button
              type="button"
              className="press flex items-center gap-3 rounded-2xl border border-transparent p-1 transition hover:border-white/60 hover:bg-white/45 sm:pr-2"
              aria-expanded={profileOpen}
              aria-haspopup="menu"
              onClick={() => {
                setProfileOpen((open) => !open);
                setNotificationsOpen(false);
                setSearchOpen(false);
              }}
            >
              <span className="flex h-9 w-9 items-center justify-center rounded-full bg-[linear-gradient(135deg,#3b82f6,#1d4ed8)] text-sm font-bold text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.4)]">
                {userName.charAt(0).toUpperCase()}
              </span>
              <span className="hidden text-left sm:block">
                <span className="block max-w-[10rem] truncate text-sm font-semibold text-slate-900">
                  {userName}
                </span>
                <span className="block text-[11px] text-slate-500">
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

        <main className="flex-1 px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
          <PageTransition routeKey={pathname}>{children}</PageTransition>
        </main>
      </div>

      <AssistantPanel role={role} userName={userName} />
    </div>
  );
}
