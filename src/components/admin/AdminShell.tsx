"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useState, type ReactNode } from "react";
import { routeAccess, signOutAdmin, useAdminSession } from "@/lib/admin-auth";
import { useAdminCustomers } from "@/lib/admin-customers";
import { useAdminOrders } from "@/lib/admin-orders";
import { useAdminBookings } from "@/lib/admin-bookings";
import { AdminIcon, type AdminIconName } from "./AdminIcons";
import { ADMIN_NAV, isActive, type NavItem } from "./admin-nav";
import { SearchPalette, SearchTrigger, useSearchShortcut } from "./AdminSearch";
import { PageGate } from "./AdminGuard";
import { AdminToaster } from "./Toast";
import AdminTooltip from "./Tooltip";
import NotificationBell from "./NotificationBell";

export { ADMIN_NAV } from "./admin-nav";

/* Admin layout
   • Desktop: white sidebar on the left (grouped menu, your account at the bottom),
     slim top bar with search, notifications and profile.
   • Phone: top bar + a tab bar at the bottom (Home, Orders, Sale, Search, Menu);
     "Menu" slides in the full list.
   • Search: top bar, Ctrl+K or "/" (see AdminSearch.tsx). */

/** Red counters on the menu: new orders + bookings, new customers. */
function useBadges() {
  const { newCount: newSignUps, customers, seenAt, seenReady } = useAdminCustomers();
  const { unseen: newOrders } = useAdminOrders();
  const { unseen: newBookings, bookings } = useAdminBookings();
  // Guests (booking form, no account) whose first booking came after your last visit.
  const accountEmails = new Set(customers.map((c) => c.email.toLowerCase()));
  const firstBooking = new Map<string, number>();
  for (const b of bookings) {
    const email = b.email.toLowerCase();
    if (accountEmails.has(email)) continue;
    const at = Date.parse(b.createdAt);
    firstBooking.set(email, Math.min(firstBooking.get(email) ?? at, at));
  }
  const newGuests = seenReady ? [...firstBooking.values()].filter((at) => at > seenAt).length : 0;
  return { "/admin/customers": newSignUps + newGuests, "/admin/orders": newOrders + newBookings } as Record<string, number>;
}

function useAllowed() {
  const { can } = useAdminSession();
  return (href: string) => {
    const need = routeAccess(href);
    return !need || can(need);
  };
}

function Count({ n, active = false }: { n: number; active?: boolean }) {
  if (!n) return null;
  return (
    <span className={`grid h-5 min-w-5 place-items-center rounded-full px-1.5 text-[11px] font-bold ${active ? "bg-brand text-paper" : "bg-red-500 text-white"}`}>
      {n > 99 ? "99+" : n}
    </span>
  );
}

function Nav({ pathname, onNavigate, folded = false }: { pathname: string; onNavigate?: () => void; folded?: boolean }) {
  const allowed = useAllowed();
  const badges = useBadges();
  return (
    <nav aria-label="Admin" className={`flex flex-col ${folded ? "gap-2" : "gap-5"}`}>
      {ADMIN_NAV.map((section) => {
        const items = section.items.filter((i) => allowed(i.href));
        if (!items.length) return null;
        return (
          <div key={section.group}>
            {folded ? (
              <hr className="mx-2 mb-2 border-ink/[0.08]" aria-hidden="true" />
            ) : (
              <p className="px-3 pb-1.5 text-[11px] font-semibold uppercase tracking-wider text-ink/35">{section.group}</p>
            )}
            <ul className="flex flex-col gap-0.5">
              {items.map((item) => (
                <NavLink
                  key={item.href}
                  item={item}
                  active={isActive(pathname, item.href)}
                  count={badges[item.href] ?? 0}
                  onNavigate={onNavigate}
                  folded={folded}
                />
              ))}
            </ul>
          </div>
        );
      })}
    </nav>
  );
}

function NavLink({
  item,
  active,
  count,
  onNavigate,
  folded = false,
}: {
  item: NavItem;
  active: boolean;
  count: number;
  onNavigate?: () => void;
  folded?: boolean;
}) {
  return (
    <li>
      <Link
        href={item.href}
        onClick={onNavigate}
        aria-current={active ? "page" : undefined}
        aria-label={folded ? item.label : undefined}
        data-tip={folded ? item.label : undefined}
        className={`group relative flex items-center gap-3 rounded-xl py-2.5 text-sm transition-colors ${folded ? "justify-center px-0" : "px-3"} ${
          active ? "bg-brand/[0.08] font-semibold text-brand" : "font-medium text-ink/70 hover:bg-[#f5f6fa] hover:text-ink"
        }`}
      >
        {active && <span className="absolute inset-y-2 left-0 w-[3px] rounded-full bg-brand" aria-hidden="true" />}
        <AdminIcon name={item.icon} className={`h-5 w-5 shrink-0 ${active ? "text-brand" : "text-ink/45 group-hover:text-ink/70"}`} />
        {folded ? (
          count > 0 && <span className="absolute right-2 top-1.5 h-2.5 w-2.5 rounded-full bg-red-500 ring-2 ring-paper" aria-hidden="true" />
        ) : (
          <>
            <span className="flex-1 truncate">{item.label}</span>
            <Count n={count} active={active} />
          </>
        )}
      </Link>
    </li>
  );
}

const initials = (email: string) => {
  const name = email.split("@")[0].replace(/[^a-z]/gi, " ").trim();
  const parts = name.split(/\s+/).filter(Boolean);
  return ((parts[0]?.[0] ?? "S") + (parts[1]?.[0] ?? parts[0]?.[1] ?? "T")).toUpperCase();
};

/** Bottom of the sidebar: who is signed in, the live website, log out. */
function AccountBox({ onNavigate, folded = false }: { onNavigate?: () => void; folded?: boolean }) {
  const router = useRouter();
  const { email, role } = useAdminSession();
  const logOut = async () => {
    await signOutAdmin();
    router.replace("/admin/login/");
  };
  if (folded)
    return (
      <div className="mt-6 flex flex-col items-center gap-1.5 border-t border-ink/[0.07] pt-4">
        <Link
          href="/admin/profile"
          data-tip={email || "My profile"}
          aria-label="My profile"
          className="mb-1 grid h-9 w-9 place-items-center rounded-full bg-brand text-xs font-bold text-paper ring-offset-2 hover:ring-2 hover:ring-brand/30"
        >
          {initials(email || "st")}
        </Link>
        <Link href="/" target="_blank" data-tip="View website" aria-label="View website" className="grid h-10 w-10 place-items-center rounded-xl text-ink/55 hover:bg-[#f5f6fa] hover:text-ink">
          <AdminIcon name="external" className="h-5 w-5" />
        </Link>
        <button type="button" onClick={logOut} data-tip="Log out" aria-label="Log out" className="grid h-10 w-10 cursor-pointer place-items-center rounded-xl text-red-600 hover:bg-red-50">
          <AdminIcon name="logout" className="h-5 w-5" />
        </button>
      </div>
    );
  return (
    <div className="mt-6 flex flex-col gap-1.5 border-t border-ink/[0.07] pt-4">
      <Link href="/admin/profile" onClick={onNavigate} className="flex items-center gap-3 rounded-xl px-2 py-2 transition-colors hover:bg-[#f5f6fa]">
        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-brand text-xs font-bold text-paper" aria-hidden="true">
          {initials(email || "st")}
        </span>
        <span className="min-w-0 leading-tight">
          <span className="block truncate text-sm font-semibold text-ink">{email || "Spinning Top"}</span>
          <span className="mt-0.5 flex items-center gap-1.5 text-[11px] text-ink/50">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" aria-hidden="true" />
            {role || "Admin"}
          </span>
        </span>
      </Link>
      <div className="grid grid-cols-2 gap-1.5">
        <Link
          href="/"
          target="_blank"
          className="flex items-center justify-center gap-2 rounded-xl bg-[#f5f6fa] px-3 py-2 text-xs font-semibold text-ink/70 transition-colors hover:text-ink"
        >
          <AdminIcon name="external" className="h-4 w-4" />
          Website
        </Link>
        <button
          type="button"
          onClick={async () => {
            await signOutAdmin();
            router.replace("/admin/login/");
          }}
          className="flex cursor-pointer items-center justify-center gap-2 rounded-xl bg-red-50 px-3 py-2 text-xs font-semibold text-red-600 transition-colors hover:bg-red-100"
        >
          <AdminIcon name="logout" className="h-4 w-4" />
          Log out
        </button>
      </div>
    </div>
  );
}

/** Phone: tab bar at the bottom for the things used most. */
function BottomBar({ pathname, onSearch, onMenu }: { pathname: string; onSearch: () => void; onMenu: () => void }) {
  const allowed = useAllowed();
  const badges = useBadges();
  const tab = (href: string, label: string, icon: AdminIconName) =>
    allowed(href) && (
      <Link
        key={href}
        href={href}
        aria-current={isActive(pathname, href) ? "page" : undefined}
        className={`relative flex flex-1 flex-col items-center gap-0.5 py-2 text-[11px] font-semibold ${isActive(pathname, href) ? "text-brand" : "text-ink/50"}`}
      >
        <AdminIcon name={icon} className="h-6 w-6" />
        {label}
        {badges[href] ? <span className="absolute left-1/2 top-1 ml-2 h-2.5 w-2.5 rounded-full bg-red-500 ring-2 ring-paper" aria-label={`${badges[href]} new`} /> : null}
      </Link>
    );
  const btnCls = "flex flex-1 cursor-pointer flex-col items-center gap-0.5 py-2 text-[11px] font-semibold text-ink/50";
  return (
    <nav
      aria-label="Quick menu"
      className="fixed inset-x-0 bottom-0 z-40 flex border-t border-ink/10 bg-paper/95 px-1 pb-[env(safe-area-inset-bottom)] backdrop-blur lg:hidden"
    >
      {tab("/admin", "Home", "dashboard")}
      {tab("/admin/orders", "Orders", "orders")}
      {tab("/admin/pos", "Sale", "pos")}
      <button type="button" onClick={onSearch} className={btnCls}>
        <AdminIcon name="search" className="h-6 w-6" />
        Search
      </button>
      <button type="button" onClick={onMenu} className={btnCls}>
        <AdminIcon name="menu" className="h-6 w-6" />
        Menu
      </button>
    </nav>
  );
}

export default function AdminShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const { email } = useAdminSession();
  const [menuOpen, setMenuOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);

  // Desktop sidebar: full (icons + text) or folded (icons only). Remembered in this browser.
  const [folded, setFolded] = useState(false);
  // Slide only when you click — not when the saved choice is applied as the page loads.
  const [animate, setAnimate] = useState(false);
  useEffect(() => {
    let raf = 0;
    const t = setTimeout(() => {
      setFolded(localStorage.getItem("admin-sidebar-folded") === "1");
      raf = requestAnimationFrame(() => requestAnimationFrame(() => setAnimate(true)));
    }, 0);
    return () => {
      clearTimeout(t);
      cancelAnimationFrame(raf);
    };
  }, []);
  const toggleFold = useCallback(() => {
    setFolded((f) => {
      try {
        localStorage.setItem("admin-sidebar-folded", f ? "0" : "1");
      } catch {
        /* private mode */
      }
      return !f;
    });
  }, []);
  // Ctrl+B (⌘B on Mac) folds / unfolds.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "b") {
        e.preventDefault();
        toggleFold();
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [toggleFold]);

  const openSearch = useCallback(() => setSearchOpen(true), []);
  useSearchShortcut(openSearch);

  // Page title for the top bar (phones), from the menu.
  const current = ADMIN_NAV.flatMap((g) => g.items).find((i) => isActive(pathname, i.href));

  useEffect(() => {
    if (!menuOpen) return;
    document.documentElement.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMenuOpen(false);
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.documentElement.style.overflow = "";
      document.removeEventListener("keydown", onKey);
    };
  }, [menuOpen]);

  // The sign-in page has its own full-screen layout.
  if (pathname.replace(/\/$/, "") === "/admin/login") return <div className="text-ink">{children}</div>;

  return (
    <div className="admin-shell min-h-screen bg-[#f5f6fa] text-ink">
      <AdminToaster />
      <AdminTooltip />
      {searchOpen && <SearchPalette onClose={() => setSearchOpen(false)} />}

      {/* Desktop sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-30 hidden flex-col border-r border-ink/[0.07] bg-paper lg:flex ${animate ? "transition-[width] duration-200 ease-out" : ""} ${
          folded ? "w-[72px]" : "w-64"
        }`}
      >
        <Link href="/admin" className={`flex h-[68px] shrink-0 items-center ${folded ? "justify-center" : "px-6"}`} aria-label="Spinning Top admin — dashboard">
          {folded ? (
            <Image src="/icon-192.png" alt="Spinning Top" width={192} height={192} className="h-9 w-9 rounded-lg" />
          ) : (
            <Image src="/spinning-top-logo.jpg" alt="Spinning Top" width={1168} height={424} className="h-9 w-auto" />
          )}
        </Link>
        {/* Edge button: fold to icons / show full menu */}
        <button
          type="button"
          onClick={toggleFold}
          aria-label={folded ? "Show full menu" : "Fold menu to icons"}
          data-tip={folded ? "Show full menu (Ctrl+B)" : "Fold menu to icons (Ctrl+B)"}
          className="absolute -right-3.5 top-[21px] z-10 grid h-7 w-7 cursor-pointer place-items-center rounded-full border border-ink/10 bg-paper text-ink/55 shadow-sm transition-colors hover:border-brand/40 hover:text-brand"
        >
          <AdminIcon name="chevron" className={`h-4 w-4 transition-transform ${folded ? "-rotate-90" : "rotate-90"}`} />
        </button>
        <div className={`flex flex-1 flex-col overflow-y-auto overflow-x-hidden pb-4 pt-2 ${folded ? "px-2.5" : "px-3"}`}>
          <Nav pathname={pathname} folded={folded} />
          <div className="mt-auto">
            <AccountBox folded={folded} />
          </div>
        </div>
      </aside>

      {/* Phone menu (slides in from the left) */}
      <div className={`fixed inset-0 z-50 lg:hidden ${menuOpen ? "" : "pointer-events-none"}`} aria-hidden={!menuOpen}>
        <button
          type="button"
          tabIndex={-1}
          aria-label="Close menu"
          onClick={() => setMenuOpen(false)}
          className={`absolute inset-0 bg-ink/40 transition-opacity duration-300 ${menuOpen ? "opacity-100" : "opacity-0"}`}
        />
        <div
          className={`absolute inset-y-0 left-0 flex w-[min(18rem,85vw)] flex-col bg-paper shadow-2xl transition-transform duration-300 ease-out ${
            menuOpen ? "translate-x-0" : "-translate-x-full"
          }`}
        >
          <div className="flex h-[64px] shrink-0 items-center justify-between px-5">
            <Image src="/spinning-top-logo.jpg" alt="Spinning Top" width={1168} height={424} className="h-8 w-auto" />
            <button
              type="button"
              onClick={() => setMenuOpen(false)}
              aria-label="Close menu"
              className="grid h-9 w-9 cursor-pointer place-items-center rounded-full hover:bg-[#f5f6fa]"
            >
              <AdminIcon name="close" className="h-5 w-5" />
            </button>
          </div>
          <div className="flex flex-1 flex-col overflow-y-auto px-3 pb-6">
            <Nav pathname={pathname} onNavigate={() => setMenuOpen(false)} />
            <div className="mt-auto">
              <AccountBox onNavigate={() => setMenuOpen(false)} />
            </div>
          </div>
        </div>
      </div>

      <div className={`${animate ? "transition-[padding] duration-200 ease-out" : ""} ${folded ? "lg:pl-[72px]" : "lg:pl-64"}`}>
        {/* Top bar */}
        <header className="sticky top-0 z-20 border-b border-ink/[0.07] bg-paper/90 backdrop-blur">
          <div className="flex h-16 w-full items-center gap-2 px-3 sm:px-5 lg:h-[68px] lg:px-6 2xl:px-8">
            {/* Desktop: fold the sidebar to icons only, or show the full menu */}
            <button
              type="button"
              onClick={toggleFold}
              aria-label={folded ? "Show full menu" : "Fold menu to icons"}
              data-tip={folded ? "Show full menu (Ctrl+B)" : "Fold menu to icons (Ctrl+B)"}
              aria-pressed={folded}
              className="hidden h-10 w-10 shrink-0 cursor-pointer place-items-center rounded-xl text-ink/60 transition-colors hover:bg-ink/[0.05] hover:text-brand lg:grid"
            >
              <AdminIcon name="sidebar" className="h-5 w-5" />
            </button>
            <Link href="/admin" className="shrink-0 lg:hidden" aria-label="Dashboard">
              <Image src="/spinning-top-logo.jpg" alt="Spinning Top" width={1168} height={424} className="h-8 w-auto" />
            </Link>
            {current && <span className="ml-1 hidden truncate text-sm font-semibold text-ink/60 sm:block lg:hidden">/ {current.label}</span>}

            <div className="hidden flex-1 md:flex md:justify-center lg:justify-start">
              <SearchTrigger onOpen={openSearch} />
            </div>

            <div className="ml-auto flex items-center gap-1 md:ml-0">
              <span className="md:hidden">
                <SearchTrigger onOpen={openSearch} compact />
              </span>
              <NotificationBell className="grid h-10 w-10 shrink-0 cursor-pointer place-items-center rounded-full text-ink/65 transition-colors hover:bg-ink/[0.05] hover:text-ink" />
              <Link
                href="/admin/guide"
                aria-label="Admin guide"
                data-tip="Admin guide"
                className="hidden h-10 w-10 place-items-center rounded-full text-ink/65 transition-colors hover:bg-ink/[0.05] hover:text-ink sm:grid"
              >
                <AdminIcon name="help" className="h-5 w-5" />
              </Link>
              <Link
                href="/admin/profile"
                aria-label="My profile"
                className={`ml-1 grid h-9 w-9 place-items-center rounded-full bg-brand text-xs font-bold text-paper ring-offset-2 transition-shadow hover:ring-2 hover:ring-brand/30 ${
                  isActive(pathname, "/admin/profile") ? "ring-2 ring-brand/40" : ""
                }`}
              >
                {initials(email || "st")}
              </Link>
            </div>
          </div>
        </header>

        {/* Full width: pages use the whole screen beside the sidebar */}
        <main className="w-full min-w-0 px-3 pb-28 pt-5 sm:px-5 lg:px-6 lg:pb-10 lg:pt-6 2xl:px-8">
          <PageGate>{children}</PageGate>
        </main>
      </div>

      <BottomBar pathname={pathname} onSearch={openSearch} onMenu={() => setMenuOpen(true)} />
    </div>
  );
}
