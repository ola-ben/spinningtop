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

function Nav({ pathname, onNavigate }: { pathname: string; onNavigate?: () => void }) {
  const allowed = useAllowed();
  const badges = useBadges();
  return (
    <nav aria-label="Admin" className="flex flex-col gap-5">
      {ADMIN_NAV.map((section) => {
        const items = section.items.filter((i) => allowed(i.href));
        if (!items.length) return null;
        return (
          <div key={section.group}>
            <p className="px-3 pb-1.5 text-[11px] font-semibold uppercase tracking-wider text-ink/35">{section.group}</p>
            <ul className="flex flex-col gap-0.5">
              {items.map((item) => (
                <NavLink key={item.href} item={item} active={isActive(pathname, item.href)} count={badges[item.href] ?? 0} onNavigate={onNavigate} />
              ))}
            </ul>
          </div>
        );
      })}
    </nav>
  );
}

function NavLink({ item, active, count, onNavigate }: { item: NavItem; active: boolean; count: number; onNavigate?: () => void }) {
  return (
    <li>
      <Link
        href={item.href}
        onClick={onNavigate}
        aria-current={active ? "page" : undefined}
        className={`group relative flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm transition-colors ${
          active ? "bg-brand/[0.08] font-semibold text-brand" : "font-medium text-ink/70 hover:bg-[#f5f6fa] hover:text-ink"
        }`}
      >
        {active && <span className="absolute inset-y-2 left-0 w-[3px] rounded-full bg-brand" aria-hidden="true" />}
        <AdminIcon name={item.icon} className={`h-5 w-5 shrink-0 ${active ? "text-brand" : "text-ink/45 group-hover:text-ink/70"}`} />
        <span className="flex-1 truncate">{item.label}</span>
        <Count n={count} active={active} />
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
function AccountBox({ onNavigate }: { onNavigate?: () => void }) {
  const router = useRouter();
  const { email, role } = useAdminSession();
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
    <div className="min-h-screen bg-[#f5f6fa] text-ink">
      <AdminToaster />
      {searchOpen && <SearchPalette onClose={() => setSearchOpen(false)} />}

      {/* Desktop sidebar */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 flex-col border-r border-ink/[0.07] bg-paper lg:flex">
        <Link href="/admin" className="flex h-[68px] shrink-0 items-center px-6" aria-label="Spinning Top admin — dashboard">
          <Image src="/spinning-top-logo.jpg" alt="Spinning Top" width={1168} height={424} className="h-9 w-auto" />
        </Link>
        <div className="flex flex-1 flex-col overflow-y-auto px-3 pb-4 pt-2">
          <Nav pathname={pathname} />
          <div className="mt-auto">
            <AccountBox />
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

      <div className="lg:pl-64">
        {/* Top bar */}
        <header className="sticky top-0 z-20 border-b border-ink/[0.07] bg-paper/90 backdrop-blur">
          <div className="mx-auto flex h-16 max-w-[1400px] items-center gap-2 px-3 sm:px-5 lg:h-[68px] lg:px-8">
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
                title="Admin guide"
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

        <main className="mx-auto min-w-0 max-w-[1400px] px-3 pb-28 pt-5 sm:px-5 lg:px-8 lg:pb-10 lg:pt-7">
          <PageGate>{children}</PageGate>
        </main>
      </div>

      <BottomBar pathname={pathname} onSearch={openSearch} onMenu={() => setMenuOpen(true)} />
    </div>
  );
}
