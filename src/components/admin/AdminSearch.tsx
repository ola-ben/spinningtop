"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { routeAccess, useAdminSession, type Access } from "@/lib/admin-auth";
import { useAdminBookings } from "@/lib/admin-bookings";
import { useAdminCustomers } from "@/lib/admin-customers";
import { useAdminOrders } from "@/lib/admin-orders";
import { formatNaira } from "@/lib/shop-data";
import { AdminIcon, type AdminIconName } from "./AdminIcons";
import { ADMIN_NAV } from "./admin-nav";
import { useAdminProducts } from "./CatalogueForms";

/* Admin search (top bar, or Ctrl+K / "/").
   Finds screens, quick actions, orders, bookings, customers and products, and
   opens the right page — orders and bookings open straight on the record. */

type Result = { key: string; title: string; sub?: string; href: string; icon: AdminIconName; tag?: string };
type Group = { label: string; items: Result[] };

const MAX = 5;
const norm = (s: string) => s.toLowerCase();
const digits = (s: string) => s.replace(/\D/g, "");

/** Text match, plus phone numbers typed with or without spaces / leading 0. */
function matches(q: string, ...fields: (string | undefined | null)[]) {
  const text = norm(fields.filter(Boolean).join(" "));
  if (q.split(/\s+/).every((w) => text.includes(w))) return true;
  const d = digits(q);
  if (d.length >= 4) return fields.some((f) => f && digits(f).replace(/^234/, "0").includes(d.replace(/^234/, "0")));
  return false;
}

/** Ctrl+K / ⌘K or "/" opens search from anywhere in the admin. */
export function useSearchShortcut(open: () => void) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const typing = e.target instanceof HTMLElement && (e.target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName));
      if ((e.key === "k" && (e.ctrlKey || e.metaKey)) || (e.key === "/" && !typing)) {
        e.preventDefault();
        open();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);
}

/** The search box in the top bar (opens the search window). */
export function SearchTrigger({ onOpen, compact = false }: { onOpen: () => void; compact?: boolean }) {
  if (compact)
    return (
      <button
        type="button"
        onClick={onOpen}
        aria-label="Search"
        className="grid h-10 w-10 shrink-0 cursor-pointer place-items-center rounded-full text-ink/65 transition-colors hover:bg-ink/[0.05] hover:text-ink"
      >
        <AdminIcon name="search" className="h-5 w-5" />
      </button>
    );
  return (
    <button
      type="button"
      onClick={onOpen}
      className="group flex h-11 w-full max-w-md cursor-pointer items-center gap-3 rounded-full border border-ink/10 bg-[#f5f6fa] pl-4 pr-2 text-left text-sm text-ink/45 transition-colors hover:border-brand/30 hover:bg-paper"
    >
      <AdminIcon name="search" className="h-4 w-4 shrink-0" />
      <span className="flex-1 truncate">Search orders, customers, products…</span>
      <kbd className="hidden rounded-md border border-ink/10 bg-paper px-1.5 py-0.5 font-sans text-[11px] font-semibold text-ink/50 sm:block">Ctrl K</kbd>
    </button>
  );
}

export function SearchPalette({ onClose }: { onClose: () => void }) {
  const router = useRouter();
  const { can } = useAdminSession();
  const [query, setQuery] = useState("");
  const [active, setActive] = useState(0);
  const listRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const { orders, loading: ordersLoading } = useAdminOrders();
  const { bookings } = useAdminBookings();
  const { customers } = useAdminCustomers();
  const { products } = useAdminProducts();

  useEffect(() => {
    inputRef.current?.focus();
    const html = document.documentElement;
    const prev = html.style.overflow;
    html.style.overflow = "hidden";
    return () => {
      html.style.overflow = prev;
    };
  }, []);

  const allowed = (href: string) => {
    const need = routeAccess(href);
    return !need || can(need);
  };
  const q = norm(query.trim());

  /* ── build the result groups ── */
  const groups: Group[] = [];
  const pages: Result[] = ADMIN_NAV.flatMap((g) => g.items)
    .filter((i) => allowed(i.href) && (!q || matches(q, i.label, i.hint, i.href.replace("/admin/", ""))))
    .map((i) => ({ key: i.href, title: i.label, sub: i.hint, href: i.href, icon: i.icon, tag: "Page" }));

  const actions: (Result & { need: Access })[] = [
    { key: "a-sale", title: "Record a walk-in sale", href: "/admin/pos", icon: "pos", need: "orders.update" },
    { key: "a-product", title: "Add a product", href: "/admin/products/new", icon: "plus", need: "products.edit" },
    { key: "a-service", title: "Add a service", href: "/admin/services/new", icon: "plus", need: "services.edit" },
    { key: "a-coupon", title: "Create a coupon", href: "/admin/coupons", icon: "vouchers", need: "settings.manage" },
    { key: "a-course", title: "Add an Academy course", href: "/admin/academy", icon: "academy", need: "academy.edit" },
    { key: "a-profile", title: "My profile", href: "/admin/profile", icon: "user", need: "orders.view" },
  ];
  const quick = actions
    .filter((a) => (a.key === "a-profile" || can(a.need)) && (!q || matches(q, a.title)))
    .map((a) => ({ ...a, tag: "Action" }));

  if (!q) {
    if (quick.length) groups.push({ label: "Quick actions", items: quick });
    groups.push({ label: "Go to", items: pages });
  } else {
    if (can("orders.view")) {
      const o = orders
        .filter((x) => matches(q, x.id, x.customerName, x.phone, x.email))
        .slice(0, MAX)
        .map((x) => ({
          key: `o-${x.id}`,
          title: `#${x.id} · ${x.customerName || "Walk-in"}`,
          sub: `${formatNaira(x.total)} · ${x.status}${x.paymentStatus === "paid" ? " · Paid" : ""}`,
          href: `/admin/orders/?q=${encodeURIComponent(x.id)}&open=${encodeURIComponent(x.id)}`,
          icon: "orders" as const,
          tag: x.channel,
        }));
      if (o.length) groups.push({ label: "Orders", items: o });
      const b = bookings
        .filter((x) => matches(q, x.id, x.fullName, x.phone, x.email, x.serviceNames.join(" ")))
        .slice(0, MAX)
        .map((x) => ({
          key: `b-${x.id}`,
          title: `${x.id} · ${x.fullName}`,
          sub: `${x.serviceNames.slice(0, 2).join(", ")}${x.serviceNames.length > 2 ? "…" : ""} · ${x.status}`,
          href: `/admin/orders/?view=bookings&q=${encodeURIComponent(x.id)}&open=${encodeURIComponent(x.id)}`,
          icon: "calendar" as const,
          tag: "Booking",
        }));
      if (b.length) groups.push({ label: "Bookings", items: b });
    }
    if (can("customers.view")) {
      const c = customers
        .filter((x) => matches(q, x.name, x.email, x.phone))
        .slice(0, MAX)
        .map((x) => ({
          key: `c-${x.id}`,
          title: x.name || x.email,
          sub: [x.email, x.phone].filter(Boolean).join(" · "),
          href: `/admin/customers/?q=${encodeURIComponent(x.email || x.phone)}`,
          icon: "user" as const,
          tag: "Customer",
        }));
      if (c.length) groups.push({ label: "Customers", items: c });
    }
    if (can("products.view")) {
      const p = products
        .filter((x) => matches(q, x.name, x.category, x.size))
        .slice(0, MAX)
        .map((x) => ({
          key: `p-${x.id}`,
          title: x.name,
          sub: `${x.category} · ${formatNaira(x.price)}${x.inStock ? "" : " · Out of stock"}`,
          href: can("products.edit") ? `/admin/products/edit/?id=${encodeURIComponent(x.id)}` : "/admin/products",
          icon: "products" as const,
          tag: "Product",
        }));
      if (p.length) groups.push({ label: "Products", items: p });
    }
    if (quick.length) groups.push({ label: "Actions", items: quick });
    if (pages.length) groups.push({ label: "Pages", items: pages });
  }

  const flat = groups.flatMap((g) => g.items);
  const current = Math.min(active, Math.max(0, flat.length - 1));

  function go(r: Result | undefined) {
    if (!r) return;
    onClose();
    router.push(r.href);
  }

  // Keep the highlighted row in view.
  useEffect(() => {
    listRef.current?.querySelector(`[data-i="${current}"]`)?.scrollIntoView({ block: "nearest" });
  }, [current]);

  let i = -1;
  return createPortal(
    <div className="fixed inset-0 z-[250] flex items-start justify-center p-0 sm:p-6 sm:pt-[10vh]" role="dialog" aria-modal="true" aria-label="Search the admin">
      <button type="button" tabIndex={-1} aria-label="Close search" onClick={onClose} className="absolute inset-0 animate-[fade-in_.15s_ease-out] bg-ink/40 backdrop-blur-[2px]" />
      <div className="relative flex h-full w-full flex-col overflow-hidden bg-paper shadow-2xl sm:h-auto sm:max-h-[75vh] sm:max-w-xl sm:animate-[toast-in_.2s_ease-out] sm:rounded-3xl">
        <div className="flex items-center gap-3 border-b border-ink/10 px-4 sm:px-5">
          <AdminIcon name="search" className="h-5 w-5 shrink-0 text-brand" />
          <input
            ref={inputRef}
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setActive(0);
            }}
            onKeyDown={(e) => {
              if (e.key === "ArrowDown") {
                e.preventDefault();
                setActive((current + 1) % Math.max(1, flat.length));
              } else if (e.key === "ArrowUp") {
                e.preventDefault();
                setActive((current - 1 + flat.length) % Math.max(1, flat.length));
              } else if (e.key === "Enter") {
                e.preventDefault();
                go(flat[current]);
              } else if (e.key === "Escape") onClose();
            }}
            placeholder="Order number, name, phone, email, product…"
            aria-label="Search"
            role="combobox"
            aria-expanded="true"
            aria-controls="admin-search-results"
            aria-activedescendant={flat.length ? `sr-${current}` : undefined}
            className="h-14 min-w-0 flex-1 bg-transparent text-[15px] text-ink outline-none placeholder:text-ink/40 sm:h-16"
          />
          <button type="button" onClick={onClose} className="shrink-0 cursor-pointer rounded-lg px-2 py-1 text-xs font-semibold text-ink/50 hover:bg-ink/[0.05] hover:text-ink">
            <span className="sm:hidden">Close</span>
            <kbd className="hidden font-sans sm:inline">Esc</kbd>
          </button>
        </div>

        <div ref={listRef} id="admin-search-results" role="listbox" className="flex-1 overflow-y-auto px-2 py-2 sm:px-3">
          {flat.length === 0 && (
            <div className="px-4 py-12 text-center">
              <span className="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-[#f5f6fa] text-ink/40">
                <AdminIcon name="search" className="h-6 w-6" />
              </span>
              <p className="mt-3 text-sm font-semibold text-ink">No results for “{query.trim()}”</p>
              <p className="mt-1 text-xs text-ink/50">{ordersLoading ? "Still loading — try again in a moment." : "Try an order number, a name, a phone number or an email."}</p>
            </div>
          )}
          {groups.map((g) => (
            <div key={g.label} className="mb-2 last:mb-0">
              <p className="px-3 pb-1 pt-2 text-[11px] font-semibold uppercase tracking-wider text-ink/40">{g.label}</p>
              {g.items.map((r) => {
                i += 1;
                const idx = i;
                const on = idx === current;
                return (
                  <Row key={r.key} id={`sr-${idx}`} idx={idx} on={on} onHover={() => setActive(idx)} onPick={() => go(r)} icon={r.icon} tag={r.tag}>
                    <span className="block truncate text-sm font-semibold text-ink">
                      <Highlight text={r.title} q={q} />
                    </span>
                    {r.sub && <span className="block truncate text-xs text-ink/50">{r.sub}</span>}
                  </Row>
                );
              })}
            </div>
          ))}
        </div>

        <div className="hidden items-center gap-4 border-t border-ink/10 px-5 py-2.5 text-[11px] text-ink/45 sm:flex">
          <span>
            <kbd className="rounded border border-ink/15 px-1 font-sans">↑</kbd> <kbd className="rounded border border-ink/15 px-1 font-sans">↓</kbd> to move
          </span>
          <span>
            <kbd className="rounded border border-ink/15 px-1 font-sans">Enter</kbd> to open
          </span>
          <span className="ml-auto">
            Tip: press <kbd className="rounded border border-ink/15 px-1 font-sans">/</kbd> anywhere to search
          </span>
        </div>
      </div>
    </div>,
    document.body,
  );
}

function Row({
  id,
  idx,
  on,
  onHover,
  onPick,
  icon,
  tag,
  children,
}: {
  id: string;
  idx: number;
  on: boolean;
  onHover: () => void;
  onPick: () => void;
  icon: AdminIconName;
  tag?: string;
  children: ReactNode;
}) {
  return (
    <button
      id={id}
      data-i={idx}
      type="button"
      role="option"
      aria-selected={on}
      onMouseMove={onHover}
      onClick={onPick}
      className={`flex w-full cursor-pointer items-center gap-3 rounded-xl px-3 py-2.5 text-left transition-colors ${on ? "bg-brand/[0.07]" : ""}`}
    >
      <span className={`grid h-9 w-9 shrink-0 place-items-center rounded-xl ${on ? "bg-brand text-paper" : "bg-[#f5f6fa] text-ink/60"}`}>
        <AdminIcon name={icon} className="h-[18px] w-[18px]" />
      </span>
      <span className="min-w-0 flex-1">{children}</span>
      {tag && <span className="hidden shrink-0 rounded-full bg-ink/[0.05] px-2 py-0.5 text-[10px] font-semibold text-ink/50 sm:block">{tag}</span>}
      <AdminIcon name="enter" className={`h-4 w-4 shrink-0 text-brand ${on ? "opacity-100" : "opacity-0"}`} />
    </button>
  );
}

/** Bolds the part of the text that matches what was typed. */
function Highlight({ text, q }: { text: string; q: string }) {
  if (!q) return <>{text}</>;
  const at = norm(text).indexOf(q);
  if (at < 0) return <>{text}</>;
  return (
    <>
      {text.slice(0, at)}
      <mark className="rounded bg-accent/25 px-0.5 text-ink">{text.slice(at, at + q.length)}</mark>
      {text.slice(at + q.length)}
    </>
  );
}
