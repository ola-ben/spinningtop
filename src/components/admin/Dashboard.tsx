"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { ShopBadge, ShopSwitch, useAdminProducts, useAdminServices } from "@/components/admin/CatalogueForms";
import { AdminIcon, type AdminIconName } from "@/components/admin/AdminIcons";
import { confirmAction, toast } from "@/components/admin/Toast";
import { Badge, STATUS_TONE, SearchInput, btn, grid } from "@/components/admin/ui";
import { useAdminOrders } from "@/lib/admin-orders";
import { BOOKING_STATUSES, logisticsLabel, setBookingStatus, useAdminBookings, type Booking, type BookingStatus } from "@/lib/admin-bookings";
import { setProductStock, setServiceVisible } from "@/lib/admin-catalogue";
import { formatOrderDate, orderCount, setOrderStatus, setPaymentStatus, type Order } from "@/lib/order-data";
import { useAdminSession } from "@/lib/admin-auth";
import { ORDER_STATUSES, type OrderStatus } from "@/lib/orders";
import { downloadCsv, today } from "@/lib/csv";
import { formatNaira, type Product } from "@/lib/shop-data";
import type { AdminProduct, AdminService } from "@/lib/catalogue-rows";

/* Admin dashboard — one place to monitor everything.
   Tabs: Orders · Service bookings · Products · Services.
   Each tab: number cards (click one to filter the list), date / status filters,
   search, sortable columns, change status right in the list, Export CSV.
   Everything is live from Supabase. */

/* ───────────────────────── shared pieces ───────────────────────── */

type Period = "all" | "today" | "yesterday" | "7d" | "30d" | "month" | "lastMonth" | "year";
const PERIODS: { value: Period; label: string }[] = [
  { value: "all", label: "All dates" },
  { value: "today", label: "Today" },
  { value: "yesterday", label: "Yesterday" },
  { value: "7d", label: "Last 7 days" },
  { value: "30d", label: "Last 30 days" },
  { value: "month", label: "This month" },
  { value: "lastMonth", label: "Last month" },
  { value: "year", label: "This year" },
];

function inPeriod(iso: string, p: Period) {
  if (p === "all") return true;
  const t = new Date(iso);
  const now = new Date();
  const day = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const back = (n: number) => new Date(day.getFullYear(), day.getMonth(), day.getDate() - n);
  switch (p) {
    case "today":
      return t >= day;
    case "yesterday":
      return t >= back(1) && t < day;
    case "7d":
      return t >= back(6);
    case "30d":
      return t >= back(29);
    case "month":
      return t >= new Date(now.getFullYear(), now.getMonth(), 1);
    case "lastMonth":
      return t >= new Date(now.getFullYear(), now.getMonth() - 1, 1) && t < new Date(now.getFullYear(), now.getMonth(), 1);
    case "year":
      return t >= new Date(now.getFullYear(), 0, 1);
  }
}

type Tone = "ink" | "brand" | "green" | "orange" | "red" | "violet" | "amber" | "grey" | "sky";
const TONE: Record<Tone, { text: string; icon: string }> = {
  ink: { text: "text-ink", icon: "text-ink/70" },
  brand: { text: "text-brand", icon: "text-brand" },
  green: { text: "text-emerald-600", icon: "text-emerald-600" },
  orange: { text: "text-orange-600", icon: "text-orange-500" },
  red: { text: "text-red-600", icon: "text-red-500" },
  violet: { text: "text-violet-600", icon: "text-violet-500" },
  amber: { text: "text-amber-600", icon: "text-amber-500" },
  grey: { text: "text-ink/45", icon: "text-ink/40" },
  sky: { text: "text-sky-600", icon: "text-sky-500" },
};

/** Number card. Click it to show only those rows; the active one is outlined. */
function FilterCard({
  label,
  value,
  sub,
  icon,
  tone,
  active,
  onClick,
}: {
  label: string;
  value: string;
  sub: string;
  icon: AdminIconName;
  tone: Tone;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={`flex cursor-pointer flex-col rounded-2xl border bg-paper p-4 text-left transition-all sm:p-5 ${
        active ? "border-brand shadow-[0_0_0_3px_rgba(0,0,254,0.10)]" : "border-ink/[0.08] hover:border-ink/20 hover:shadow-sm"
      }`}
    >
      <span className="flex items-start justify-between gap-2">
        <span className="text-[11px] font-semibold uppercase tracking-wider text-ink/55">{label}</span>
        <AdminIcon name={icon} className={`h-5 w-5 shrink-0 ${TONE[tone].icon}`} />
      </span>
      <span className={`mt-2 font-display text-[1.35rem] font-semibold leading-tight tabular-nums tracking-tight sm:text-[1.6rem] ${TONE[tone].text}`}>{value}</span>
      <span className="mt-1 text-xs text-ink/50">{sub}</span>
    </button>
  );
}

function Dropdown<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: { value: T; label: string }[]; onChange: (v: T) => void }) {
  return (
    <label className="relative">
      <span className="sr-only">{label}</span>
      <select
        value={value}
        onChange={(e) => onChange(e.target.value as T)}
        className="h-11 cursor-pointer appearance-none rounded-xl border border-ink/15 bg-paper pl-3.5 pr-9 text-sm text-ink outline-none transition-colors hover:border-ink/30 focus:border-brand focus:ring-2 focus:ring-brand/15"
      >
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
      <AdminIcon name="chevron" className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink/45" />
    </label>
  );
}

type Sort = { key: string; dir: 1 | -1 };

function Th({ label, k, sort, onSort, right = false }: { label: string; k?: string; sort: Sort; onSort: (s: Sort) => void; right?: boolean }) {
  const cls = `whitespace-nowrap border-b border-ink/10 px-3 py-3 text-xs font-semibold text-ink/60 first:pl-5 last:pr-5 ${right ? "text-right" : "text-left"}`;
  if (!k) return <th className={cls}>{label}</th>;
  const on = sort.key === k;
  return (
    <th className={cls} aria-sort={on ? (sort.dir === 1 ? "ascending" : "descending") : "none"}>
      <button
        type="button"
        onClick={() => onSort({ key: k, dir: on ? (sort.dir === 1 ? -1 : 1) : -1 })}
        className={`inline-flex cursor-pointer items-center gap-1 hover:text-ink ${on ? "text-ink" : ""}`}
      >
        {label}
        <svg viewBox="0 0 12 12" className="h-3 w-3" aria-hidden="true">
          <path d="M6 1.5 9 5H3z" className={on && sort.dir === 1 ? "fill-brand" : "fill-ink/25"} />
          <path d="M6 10.5 3 7h6z" className={on && sort.dir === -1 ? "fill-brand" : "fill-ink/25"} />
        </svg>
      </button>
    </th>
  );
}

const td = "border-b border-ink/[0.06] px-3 py-3.5 align-middle first:pl-5 last:pr-5";

function sortRows<T>(rows: T[], sort: Sort, value: (r: T, key: string) => string | number) {
  return [...rows].sort((a, b) => {
    const x = value(a, sort.key);
    const y = value(b, sort.key);
    return (typeof x === "number" && typeof y === "number" ? x - y : String(x).localeCompare(String(y))) * sort.dir;
  });
}

const PAGE = 20;

function Pager({ page, total, onPage }: { page: number; total: number; onPage: (p: number) => void }) {
  const pages = Math.max(1, Math.ceil(total / PAGE));
  if (total <= PAGE) return null;
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 text-sm text-ink/60">
      <span>
        Showing {(page - 1) * PAGE + 1}–{Math.min(page * PAGE, total)} of {total}
      </span>
      <span className="flex items-center gap-1.5">
        <button type="button" disabled={page <= 1} onClick={() => onPage(page - 1)} className={`${btn.secondary} px-3 py-1.5 disabled:cursor-not-allowed disabled:opacity-40`}>
          ← Prev
        </button>
        <span className="px-2 tabular-nums">
          {page} / {pages}
        </span>
        <button type="button" disabled={page >= pages} onClick={() => onPage(page + 1)} className={`${btn.secondary} px-3 py-1.5 disabled:cursor-not-allowed disabled:opacity-40`}>
          Next →
        </button>
      </span>
    </div>
  );
}

/** White box with the list title, filters and the table. */
function ListBox({ title, icon, shown, total, filters, children, empty }: { title: string; icon: AdminIconName; shown: number; total: number; filters: ReactNode; children: ReactNode; empty: string | null }) {
  return (
    <section className="rounded-2xl border border-ink/[0.08] bg-paper">
      <div className="flex flex-wrap items-center gap-3 px-5 pb-4 pt-5">
        <h2 className="mr-auto flex items-center gap-2 font-display text-lg font-semibold text-ink">
          <AdminIcon name={icon} className="h-5 w-5 text-ink/60" />
          {title}
          <span className="text-sm font-normal text-ink/45">
            ({shown} of {total})
          </span>
        </h2>
        {filters}
      </div>
      <div className="overflow-x-auto">{children}</div>
      {empty && (
        <div className="px-4 py-14 text-center">
          <span className="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-[#f5f6fa] text-ink/40">
            <AdminIcon name="search" className="h-6 w-6" />
          </span>
          <p className="mt-3 text-sm font-medium text-ink">{empty}</p>
        </div>
      )}
    </section>
  );
}

const iconBtn = "grid h-9 w-9 shrink-0 place-items-center rounded-lg text-ink/55 transition-colors hover:bg-ink/[0.05] hover:text-brand";
const rowSelect =
  "h-9 cursor-pointer rounded-lg border border-ink/15 bg-paper px-2 text-xs font-medium text-ink outline-none transition-colors hover:border-ink/30 focus:border-brand disabled:cursor-wait disabled:opacity-50";

function ExportButton({ onClick, disabled }: { onClick: () => void; disabled: boolean }) {
  return (
    <button type="button" onClick={onClick} disabled={disabled} className={`${btn.secondary} h-11 rounded-xl disabled:cursor-not-allowed disabled:opacity-40`}>
      <AdminIcon name="download" className="h-4 w-4" />
      Export
    </button>
  );
}

/* ───────────────────────── page ───────────────────────── */

type TabKey = "orders" | "bookings" | "products" | "services";

export default function Dashboard({ initialProducts, initialShopOn }: { initialProducts: Product[]; initialShopOn: boolean }) {
  const { can } = useAdminSession();
  const { newCount: newBookings, loading: bookingsLoading } = useAdminBookings();
  const tabs = (
    [
      { key: "orders", label: "Orders", icon: "orders", allowed: can("orders.view") },
      { key: "bookings", label: "Service bookings", icon: "calendar", allowed: can("orders.view") },
      { key: "products", label: "Products", icon: "products", allowed: can("products.view") },
      { key: "services", label: "Services", icon: "services", allowed: can("services.view") },
    ] as { key: TabKey; label: string; icon: AdminIconName; allowed: boolean }[]
  ).filter((t) => t.allowed);
  const [picked, setPicked] = useState<TabKey | null>(null);
  const tab = tabs.find((t) => t.key === picked)?.key ?? tabs[0]?.key;

  // New booking requests: a notification for 5 seconds when the dashboard opens (once per visit).
  const told = useRef(false);
  const seeBookings = can("orders.view");
  useEffect(() => {
    if (told.current || bookingsLoading || !seeBookings || newBookings === 0) return;
    told.current = true;
    toast(`${newBookings} new booking ${newBookings === 1 ? "request is" : "requests are"} waiting for you to contact the customer.`, true, {
      kind: "booking",
      title: "New booking requests",
      ms: 5000,
      action: { label: "View", onClick: () => setPicked("bookings") },
    });
  }, [bookingsLoading, newBookings, seeBookings]);

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-semibold tracking-tight text-ink sm:text-[1.7rem]">Dashboard</h1>
          <p className="mt-1 text-sm text-ink/55">Monitor your orders, service bookings, products and services in one place.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {can("orders.update") && (
            <Link href="/admin/pos" className={btn.primary}>
              <AdminIcon name="plus" className="h-4 w-4" />
              Record sale
            </Link>
          )}
          {can("products.edit") && (
            <Link href="/admin/products/new" className={btn.secondary}>
              <AdminIcon name="plus" className="h-4 w-4" />
              Add product
            </Link>
          )}
        </div>
      </div>

      {tabs.length > 1 && (
        <div className="flex w-full gap-1 overflow-x-auto rounded-2xl bg-ink/[0.05] p-1 sm:w-fit" role="tablist" aria-label="What to monitor">
          {tabs.map((t) => (
            <button
              key={t.key}
              type="button"
              role="tab"
              aria-selected={tab === t.key}
              onClick={() => setPicked(t.key)}
              className={`flex shrink-0 cursor-pointer items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold transition-all ${
                tab === t.key ? "bg-paper text-ink shadow-sm" : "text-ink/55 hover:text-ink"
              }`}
            >
              <AdminIcon name={t.icon} className="h-4 w-4" />
              {t.label}
            </button>
          ))}
        </div>
      )}

      {tab === "orders" && <OrdersPanel />}
      {tab === "bookings" && <BookingsPanel />}
      {tab === "products" && <ProductsPanel initialProducts={initialProducts} initialShopOn={initialShopOn} />}
      {tab === "services" && <ServicesPanel />}
      {!tab && (
        <section className="rounded-2xl border border-ink/[0.08] bg-paper p-6">
          <h2 className="font-display text-lg font-semibold">Welcome</h2>
          <p className="mt-1 text-sm text-ink/60">Use the menu to open the parts of the admin your role includes.</p>
        </section>
      )}
    </div>
  );
}

/* ───────────────────────── orders ───────────────────────── */

type OrderView = "all" | "paid" | "outstanding" | "Received" | "Processing" | "ready" | "Delivered" | "Cancelled";
const ORDER_VIEWS: { key: OrderView; label: string; icon: AdminIconName; tone: Tone; test: (o: Order) => boolean }[] = [
  { key: "all", label: "Total", icon: "layers", tone: "ink", test: () => true },
  { key: "paid", label: "Paid", icon: "check", tone: "green", test: (o) => o.paymentStatus === "paid" && o.status !== "Cancelled" },
  { key: "outstanding", label: "Outstanding", icon: "wallet", tone: "orange", test: (o) => o.paymentStatus === "unpaid" && o.status !== "Cancelled" },
  { key: "Received", label: "New / to confirm", icon: "bell", tone: "brand", test: (o) => o.status === "Received" },
  { key: "Processing", label: "Processing", icon: "clock", tone: "violet", test: (o) => o.status === "Processing" },
  { key: "ready", label: "Ready / on the way", icon: "truck", tone: "amber", test: (o) => o.status === "Ready for pickup" || o.status === "Out for delivery" },
  { key: "Delivered", label: "Delivered", icon: "check", tone: "sky", test: (o) => o.status === "Delivered" },
  { key: "Cancelled", label: "Cancelled", icon: "xcircle", tone: "grey", test: (o) => o.status === "Cancelled" },
];

const outstanding = (o: Order) => (o.paymentStatus === "unpaid" && o.status !== "Cancelled" ? o.total : 0);

function OrdersPanel() {
  const { orders, loading, reload } = useAdminOrders();
  const { can } = useAdminSession();
  const money = can("dashboard.sales");
  const canUpdate = can("orders.update");
  const canCancel = can("orders.cancel");
  const canPay = can("orders.payment");

  const [view, setView] = useState<OrderView>("all");
  const [period, setPeriod] = useState<Period>("all");
  const [channel, setChannel] = useState("all");
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<Sort>({ key: "date", dir: -1 });
  const [page, setPage] = useState(1);
  const [busy, setBusy] = useState("");
  const reset = <T,>(set: (v: T) => void) => (v: T) => {
    set(v);
    setPage(1);
  };

  const channels = [...new Set(orders.map((o) => o.channel).filter(Boolean))];
  const base = orders.filter((o) => inPeriod(o.createdAt, period) && (channel === "all" || o.channel === channel));
  const q = query.trim().toLowerCase();
  const d = q.replace(/\D/g, "");
  const test = ORDER_VIEWS.find((v) => v.key === view)!.test;
  const rows = sortRows(
    base.filter(
      (o) =>
        test(o) &&
        (!q ||
          `${o.id} ${o.customerName} ${o.email} ${o.couponCode} ${o.items.map((i) => i.name).join(" ")}`.toLowerCase().includes(q) ||
          (d.length >= 4 && o.phone.replace(/\D/g, "").includes(d))),
    ),
    sort,
    (o, k) =>
      k === "id" ? o.id : k === "customer" ? o.customerName.toLowerCase() : k === "channel" ? o.channel : k === "status" ? o.status : k === "amount" ? o.total : k === "due" ? outstanding(o) : o.createdAt,
  );
  const shown = rows.slice((page - 1) * PAGE, page * PAGE);

  async function changeStatus(o: Order, s: OrderStatus) {
    if (s === "Cancelled" && !(await confirmAction({ title: `Cancel order #${o.id}?`, message: "The customer is emailed that the order was cancelled.", confirmLabel: "Cancel order", danger: true })))
      return;
    setBusy(o.id);
    const err = await setOrderStatus(o.id, s);
    await reload();
    setBusy("");
    toast(err ?? `Order #${o.id} is now “${s}”. The customer has been emailed.`, !err, err ? {} : { kind: "order" });
  }

  async function markPaid(o: Order) {
    if (!(await confirmAction({ title: `Mark order #${o.id} as paid?`, message: `${formatNaira(o.total)} received from ${o.customerName || "the customer"}.`, confirmLabel: "Mark paid" }))) return;
    setBusy(o.id);
    const err = await setPaymentStatus(o.id, "paid");
    await reload();
    setBusy("");
    toast(err ?? `Order #${o.id} marked as paid.`, !err, err ? {} : { kind: "payment" });
  }

  function exportCsv() {
    downloadCsv(
      `orders-${today()}`,
      ["Order", "Date", "Customer", "Phone", "Email", "Channel", "Status", "Payment", "Items", "Coupon", "Discount", "Delivery fee", "Total", "Outstanding"],
      rows.map((o) => [
        o.id,
        formatOrderDate(o.createdAt),
        o.customerName,
        o.phone,
        o.email,
        o.channel,
        o.status,
        o.paymentStatus,
        o.items.map((i) => `${i.qty} × ${i.name}${i.size ? ` (${i.size})` : ""}`).join("; "),
        o.couponCode,
        o.discount,
        o.deliveryFee,
        o.total,
        outstanding(o),
      ]),
    );
  }

  return (
    <>
      <div className={grid.stats}>
        {ORDER_VIEWS.map((v) => {
          const list = base.filter(v.test);
          const sum = list.filter((o) => v.key !== "all" || o.status !== "Cancelled").reduce((n, o) => n + (v.key === "outstanding" ? outstanding(o) : o.total), 0);
          return (
            <FilterCard
              key={v.key}
              label={v.label}
              icon={v.icon}
              tone={v.tone}
              active={view === v.key}
              onClick={() => reset(setView)(view === v.key && v.key !== "all" ? "all" : v.key)}
              value={loading ? "—" : money ? formatNaira(sum) : String(list.length)}
              sub={loading ? "Loading" : money ? `${list.length} order${list.length === 1 ? "" : "s"}` : v.key === "all" ? "orders" : "orders"}
            />
          );
        })}
      </div>

      <ListBox
        title="All orders"
        icon="orders"
        shown={rows.length}
        total={orders.length}
        empty={loading ? "Loading orders" : rows.length ? null : q || view !== "all" || period !== "all" ? "No orders match these filters." : "No orders yet."}
        filters={
          <>
            <Dropdown label="Date" value={period} options={PERIODS} onChange={reset(setPeriod)} />
            <Dropdown
              label="Status"
              value={view}
              options={ORDER_VIEWS.map((v) => ({ value: v.key, label: v.key === "all" ? "All statuses" : v.label }))}
              onChange={reset(setView)}
            />
            {channels.length > 1 && (
              <Dropdown label="Channel" value={channel} options={[{ value: "all", label: "All channels" }, ...channels.map((c) => ({ value: c, label: c }))]} onChange={reset(setChannel)} />
            )}
            <div className="w-full sm:w-64">
              <SearchInput placeholder="Search order no., customer, phone" value={query} onChange={reset(setQuery)} />
            </div>
            <ExportButton onClick={exportCsv} disabled={!rows.length} />
          </>
        }
      >
        {shown.length > 0 && (
          <table className="w-full min-w-[960px] border-separate border-spacing-0 text-sm">
            <thead>
              <tr>
                <Th label="Order #" k="id" sort={sort} onSort={setSort} />
                <Th label="Customer" k="customer" sort={sort} onSort={setSort} />
                <Th label="Channel" k="channel" sort={sort} onSort={setSort} />
                <Th label="Date" k="date" sort={sort} onSort={setSort} />
                <Th label="Status" k="status" sort={sort} onSort={setSort} />
                <Th label="Amount" k="amount" sort={sort} onSort={setSort} right />
                <Th label="Outstanding" k="due" sort={sort} onSort={setSort} right />
                <Th label="Actions" sort={sort} onSort={setSort} right />
              </tr>
            </thead>
            <tbody>
              {shown.map((o) => {
                const due = outstanding(o);
                const href = `/admin/orders/?q=${encodeURIComponent(o.id)}&open=${encodeURIComponent(o.id)}`;
                return (
                  <tr key={o.id} className="transition-colors hover:bg-[#fafbfc]">
                    <td className={td}>
                      <Link href={href} className="font-semibold text-brand hover:underline">
                        #{o.id}
                      </Link>
                    </td>
                    <td className={td}>
                      <p className="max-w-[13rem] truncate font-medium text-ink">{o.customerName || "Walk-in customer"}</p>
                      <p className="text-xs text-ink/50">{orderCount(o)} item{orderCount(o) === 1 ? "" : "s"}</p>
                    </td>
                    <td className={`${td} text-ink/65`}>{o.channel}</td>
                    <td className={`${td} whitespace-nowrap text-ink/65`}>{formatOrderDate(o.createdAt)}</td>
                    <td className={td}>
                      <div className="flex flex-col items-start gap-1">
                        <Badge tone={STATUS_TONE[o.status] ?? "grey"}>{o.status}</Badge>
                        <Badge tone={o.paymentStatus === "paid" ? "green" : o.paymentStatus === "refunded" ? "violet" : o.status === "Cancelled" ? "grey" : "amber"}>
                          {o.paymentStatus === "paid" ? "Paid" : o.paymentStatus === "refunded" ? "Refunded" : "Unpaid"}
                        </Badge>
                      </div>
                    </td>
                    <td className={`${td} text-right font-semibold tabular-nums text-ink`}>{formatNaira(o.total)}</td>
                    <td className={`${td} text-right font-semibold tabular-nums ${due ? "text-orange-600" : "text-emerald-600"}`}>{formatNaira(due)}</td>
                    <td className={td}>
                      <div className="flex items-center justify-end gap-1.5">
                        <Link href={href} className={iconBtn} aria-label={`Open order ${o.id}`} title="Open order">
                          <AdminIcon name="eye" className="h-[18px] w-[18px]" />
                        </Link>
                        {canPay && due > 0 && (
                          <button
                            type="button"
                            disabled={busy === o.id}
                            onClick={() => void markPaid(o)}
                            className="h-9 cursor-pointer rounded-lg bg-emerald-50 px-2.5 text-xs font-semibold text-emerald-700 transition-colors hover:bg-emerald-100 disabled:opacity-50"
                          >
                            Mark paid
                          </button>
                        )}
                        {canUpdate && (
                          <select
                            aria-label={`Status of order ${o.id}`}
                            value={o.status}
                            disabled={busy === o.id}
                            onChange={(e) => void changeStatus(o, e.target.value as OrderStatus)}
                            className={rowSelect}
                          >
                            {ORDER_STATUSES.filter((s) => s !== "Cancelled" || canCancel || o.status === "Cancelled").map((s) => (
                              <option key={s}>{s}</option>
                            ))}
                          </select>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
        <Pager page={page} total={rows.length} onPage={setPage} />
      </ListBox>
    </>
  );
}

/* ───────────────────────── service bookings ───────────────────────── */

const BOOKING_ICON: Record<BookingStatus, { icon: AdminIconName; tone: Tone }> = {
  New: { icon: "bell", tone: "brand" },
  Contacted: { icon: "messages", tone: "sky" },
  Quoted: { icon: "tag", tone: "amber" },
  Scheduled: { icon: "calendar", tone: "violet" },
  "In progress": { icon: "clock", tone: "orange" },
  Completed: { icon: "check", tone: "green" },
  Cancelled: { icon: "xcircle", tone: "grey" },
};

function BookingsPanel() {
  const { bookings, loading, reload } = useAdminBookings();
  const { can } = useAdminSession();
  const canUpdate = can("orders.update");
  const [view, setView] = useState<BookingStatus | "all">("all");
  const [period, setPeriod] = useState<Period>("all");
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<Sort>({ key: "date", dir: -1 });
  const [page, setPage] = useState(1);
  const [busy, setBusy] = useState("");
  const reset = <T,>(set: (v: T) => void) => (v: T) => {
    set(v);
    setPage(1);
  };

  const base = bookings.filter((b) => inPeriod(b.createdAt, period));
  const q = query.trim().toLowerCase();
  const d = q.replace(/\D/g, "");
  const rows = sortRows(
    base.filter(
      (b) =>
        (view === "all" || b.status === view) &&
        (!q || `${b.id} ${b.fullName} ${b.email} ${b.area} ${b.serviceNames.join(" ")}`.toLowerCase().includes(q) || (d.length >= 4 && b.phone.replace(/\D/g, "").includes(d))),
    ),
    sort,
    (b, k) => (k === "id" ? b.id : k === "customer" ? b.fullName.toLowerCase() : k === "status" ? BOOKING_STATUSES.indexOf(b.status) : b.createdAt),
  );
  const shown = rows.slice((page - 1) * PAGE, page * PAGE);

  async function changeStatus(b: Booking, s: BookingStatus) {
    if (s === "Cancelled" && !(await confirmAction({ title: `Cancel booking ${b.id}?`, confirmLabel: "Cancel booking", danger: true }))) return;
    setBusy(b.id);
    const err = await setBookingStatus(b.id, s);
    await reload();
    setBusy("");
    toast(err ?? `Booking ${b.id} is now “${s}”.`, !err, err ? {} : { kind: "booking" });
  }

  function exportCsv() {
    downloadCsv(
      `bookings-${today()}`,
      ["Booking", "Date", "Customer", "Phone", "Email", "Area", "Services", "Pickup / drop-off", "Coupon", "Status", "Notes"],
      rows.map((b) => [b.id, formatOrderDate(b.createdAt), b.fullName, b.phone, b.email, b.area, b.serviceNames.join("; "), logisticsLabel(b.logistics, b.outlet), b.couponCode, b.status, b.notes]),
    );
  }

  return (
    <>
      <div className={grid.stats}>
        <FilterCard label="Total" icon="layers" tone="ink" active={view === "all"} onClick={() => reset(setView)("all")} value={loading ? "—" : String(base.length)} sub="bookings" />
        {BOOKING_STATUSES.map((s) => {
          const n = base.filter((b) => b.status === s).length;
          return (
            <FilterCard
              key={s}
              label={s}
              icon={BOOKING_ICON[s].icon}
              tone={BOOKING_ICON[s].tone}
              active={view === s}
              onClick={() => reset(setView)(view === s ? "all" : s)}
              value={loading ? "—" : String(n)}
              sub={n === 1 ? "booking" : "bookings"}
            />
          );
        })}
      </div>

      <ListBox
        title="All bookings"
        icon="calendar"
        shown={rows.length}
        total={bookings.length}
        empty={loading ? "Loading bookings" : rows.length ? null : q || view !== "all" || period !== "all" ? "No bookings match these filters." : "No bookings yet."}
        filters={
          <>
            <Dropdown label="Date" value={period} options={PERIODS} onChange={reset(setPeriod)} />
            <Dropdown
              label="Status"
              value={view}
              options={[{ value: "all" as const, label: "All statuses" }, ...BOOKING_STATUSES.map((s) => ({ value: s, label: s }))]}
              onChange={reset(setView)}
            />
            <div className="w-full sm:w-64">
              <SearchInput placeholder="Search booking, customer, service" value={query} onChange={reset(setQuery)} />
            </div>
            <ExportButton onClick={exportCsv} disabled={!rows.length} />
          </>
        }
      >
        {shown.length > 0 && (
          <table className="w-full min-w-[900px] border-separate border-spacing-0 text-sm">
            <thead>
              <tr>
                <Th label="Booking #" k="id" sort={sort} onSort={setSort} />
                <Th label="Customer" k="customer" sort={sort} onSort={setSort} />
                <Th label="Services" sort={sort} onSort={setSort} />
                <Th label="Pickup / drop-off" sort={sort} onSort={setSort} />
                <Th label="Date" k="date" sort={sort} onSort={setSort} />
                <Th label="Status" k="status" sort={sort} onSort={setSort} />
                <Th label="Actions" sort={sort} onSort={setSort} right />
              </tr>
            </thead>
            <tbody>
              {shown.map((b) => {
                const href = `/admin/orders/?view=bookings&q=${encodeURIComponent(b.id)}&open=${encodeURIComponent(b.id)}`;
                return (
                  <tr key={b.id} className="transition-colors hover:bg-[#fafbfc]">
                    <td className={td}>
                      <Link href={href} className="font-semibold text-brand hover:underline">
                        {b.id}
                      </Link>
                    </td>
                    <td className={td}>
                      <p className="max-w-[12rem] truncate font-medium text-ink">{b.fullName}</p>
                      <p className="text-xs text-ink/50">{b.phone}</p>
                    </td>
                    <td className={`${td} max-w-[16rem] text-ink/70`}>
                      <p className="truncate">{b.serviceNames.join(", ")}</p>
                      {b.couponCode && <p className="text-xs font-semibold text-emerald-700">Coupon {b.couponCode}</p>}
                    </td>
                    <td className={`${td} text-ink/65`}>{logisticsLabel(b.logistics, b.outlet)}</td>
                    <td className={`${td} whitespace-nowrap text-ink/65`}>{formatOrderDate(b.createdAt)}</td>
                    <td className={td}>
                      <Badge tone={STATUS_TONE[b.status] ?? "grey"}>{b.status}</Badge>
                    </td>
                    <td className={td}>
                      <div className="flex items-center justify-end gap-1.5">
                        <Link href={href} className={iconBtn} aria-label={`Open booking ${b.id}`} title="Open booking">
                          <AdminIcon name="eye" className="h-[18px] w-[18px]" />
                        </Link>
                        {canUpdate && (
                          <select aria-label={`Status of booking ${b.id}`} value={b.status} disabled={busy === b.id} onChange={(e) => void changeStatus(b, e.target.value as BookingStatus)} className={rowSelect}>
                            {BOOKING_STATUSES.map((s) => (
                              <option key={s}>{s}</option>
                            ))}
                          </select>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
        <Pager page={page} total={rows.length} onPage={setPage} />
      </ListBox>
    </>
  );
}

/* ───────────────────────── products ───────────────────────── */

type ProductView = "all" | "inStock" | "out" | "draft" | "selling";

function ProductsPanel({ initialProducts, initialShopOn }: { initialProducts: Product[]; initialShopOn: boolean }) {
  const { products, loading, reload } = useAdminProducts(initialProducts);
  const { orders } = useAdminOrders();
  const { can } = useAdminSession();
  const money = can("dashboard.sales");
  const canEdit = can("products.edit");
  const [view, setView] = useState<ProductView>("all");
  const [period, setPeriod] = useState<Period>("30d");
  const [category, setCategory] = useState("all");
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<Sort>({ key: "sold", dir: -1 });
  const [page, setPage] = useState(1);
  const [busy, setBusy] = useState("");
  const reset = <T,>(set: (v: T) => void) => (v: T) => {
    set(v);
    setPage(1);
  };

  // Units sold and money taken per product in the chosen period (cancelled orders left out).
  const sales = new Map<string, { qty: number; value: number }>();
  for (const o of orders) {
    if (o.status === "Cancelled" || !inPeriod(o.createdAt, period)) continue;
    for (const i of o.items) {
      if (!i.productId) continue;
      const s = sales.get(i.productId) ?? { qty: 0, value: 0 };
      s.qty += i.qty;
      s.value += i.qty * i.unitPrice;
      sales.set(i.productId, s);
    }
  }
  const sold = (p: AdminProduct) => sales.get(p.id) ?? { qty: 0, value: 0 };

  const categories = [...new Set(products.map((p) => p.category))].sort();
  const base = products.filter((p) => category === "all" || p.category === category);
  const tests: Record<ProductView, (p: AdminProduct) => boolean> = {
    all: () => true,
    inStock: (p) => p.inStock,
    out: (p) => !p.inStock,
    draft: (p) => p.status === "draft",
    selling: (p) => sold(p).qty > 0,
  };
  const q = query.trim().toLowerCase();
  const rows = sortRows(
    base.filter((p) => tests[view](p) && (!q || `${p.name} ${p.category} ${p.size}`.toLowerCase().includes(q))),
    sort,
    (p, k) => (k === "name" ? p.name.toLowerCase() : k === "category" ? p.category : k === "price" ? p.price : k === "value" ? sold(p).value : sold(p).qty),
  );
  const shown = rows.slice((page - 1) * PAGE, page * PAGE);
  const totalSold = base.reduce((n, p) => n + sold(p).qty, 0);
  const totalValue = base.reduce((n, p) => n + sold(p).value, 0);
  const periodLabel = PERIODS.find((p) => p.value === period)!.label.toLowerCase();

  async function toggleStock(p: AdminProduct) {
    setBusy(p.id);
    try {
      await setProductStock(p.id, !p.inStock);
      await reload();
      toast(`“${p.name}” is now ${p.inStock ? "out of stock" : "in stock"}.`, true, { kind: p.inStock ? "warning" : "success" });
    } catch (err) {
      toast(err instanceof Error ? err.message : "Could not update stock.", false);
    } finally {
      setBusy("");
    }
  }

  function exportCsv() {
    downloadCsv(
      `products-${today()}`,
      ["Product", "Size", "Category", "Price", "Stock", "Status", `Sold (${periodLabel})`, ...(money ? [`Sales (${periodLabel})`] : [])],
      rows.map((p) => [p.name, p.size, p.category, p.price, p.inStock ? "In stock" : "Out of stock", p.status === "draft" ? "Draft" : "Published", sold(p).qty, ...(money ? [sold(p).value] : [])]),
    );
  }

  const cards: { key: ProductView; label: string; icon: AdminIconName; tone: Tone; value: string; sub: string }[] = [
    { key: "all", label: "All products", icon: "layers", tone: "ink", value: String(base.length), sub: `${categories.length} categories` },
    { key: "inStock", label: "In stock", icon: "check", tone: "green", value: String(base.filter(tests.inStock).length), sub: "can be ordered" },
    { key: "out", label: "Out of stock", icon: "alert", tone: "red", value: String(base.filter(tests.out).length), sub: "customers can't order" },
    { key: "draft", label: "Drafts", icon: "eyeOff", tone: "grey", value: String(base.filter(tests.draft).length), sub: "hidden from the shop" },
    {
      key: "selling",
      label: `Sold · ${PERIODS.find((p) => p.value === period)!.label}`,
      icon: "trending",
      tone: "brand",
      value: money ? formatNaira(totalValue) : `${totalSold} units`,
      sub: money ? `${totalSold} units · ${base.filter(tests.selling).length} products` : `${base.filter(tests.selling).length} products sold`,
    },
  ];

  return (
    <>
      {can("settings.manage") && (
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-ink/[0.08] bg-paper px-5 py-4">
          <div className="min-w-0">
            <p className="text-sm font-semibold text-ink">Online shop</p>
            <div className="mt-1 flex flex-wrap items-center gap-3">
              <ShopBadge initialOn={initialShopOn} />
              <Link href="/shop" target="_blank" className="flex items-center gap-1 text-xs font-medium text-brand hover:underline">
                Open shop <AdminIcon name="external" className="h-3.5 w-3.5" />
              </Link>
            </div>
          </div>
          <ShopSwitch initialOn={initialShopOn} />
        </div>
      )}

      <div className={grid.stats}>
        {cards.map((c) => (
          <FilterCard key={c.key} label={c.label} icon={c.icon} tone={c.tone} sub={c.sub} value={loading ? "—" : c.value} active={view === c.key} onClick={() => reset(setView)(view === c.key && c.key !== "all" ? "all" : c.key)} />
        ))}
      </div>

      <ListBox
        title="Products"
        icon="products"
        shown={rows.length}
        total={products.length}
        empty={loading ? "Loading products" : rows.length ? null : "No products match these filters."}
        filters={
          <>
            <Dropdown label="Sales period" value={period} options={PERIODS} onChange={setPeriod} />
            <Dropdown
              label="Category"
              value={category}
              options={[{ value: "all", label: "All categories" }, ...categories.map((c) => ({ value: c, label: c }))]}
              onChange={reset(setCategory)}
            />
            <div className="w-full sm:w-60">
              <SearchInput placeholder="Search products" value={query} onChange={reset(setQuery)} />
            </div>
            <ExportButton onClick={exportCsv} disabled={!rows.length} />
          </>
        }
      >
        {shown.length > 0 && (
          <table className="w-full min-w-[900px] border-separate border-spacing-0 text-sm">
            <thead>
              <tr>
                <Th label="Product" k="name" sort={sort} onSort={setSort} />
                <Th label="Category" k="category" sort={sort} onSort={setSort} />
                <Th label="Price" k="price" sort={sort} onSort={setSort} right />
                <Th label="Sold" k="sold" sort={sort} onSort={setSort} right />
                {money && <Th label="Sales" k="value" sort={sort} onSort={setSort} right />}
                <Th label="Stock" sort={sort} onSort={setSort} />
                <Th label="Actions" sort={sort} onSort={setSort} right />
              </tr>
            </thead>
            <tbody>
              {shown.map((p) => (
                <tr key={p.id} className="transition-colors hover:bg-[#fafbfc]">
                  <td className={td}>
                    <div className="flex items-center gap-3">
                      <span className="relative h-10 w-10 shrink-0 overflow-hidden rounded-lg bg-tint">
                        {p.image?.src && <Image src={p.image.src} alt="" fill sizes="40px" className="object-cover" />}
                      </span>
                      <span className="min-w-0">
                        <span className="block max-w-[15rem] truncate font-medium text-ink">{p.name}</span>
                        <span className="flex items-center gap-1.5 text-xs text-ink/50">
                          {p.size}
                          {p.status === "draft" && <Badge tone="grey">Draft</Badge>}
                        </span>
                      </span>
                    </div>
                  </td>
                  <td className={`${td} text-ink/65`}>{p.category}</td>
                  <td className={`${td} text-right tabular-nums`}>{formatNaira(p.price)}</td>
                  <td className={`${td} text-right font-semibold tabular-nums`}>{sold(p).qty}</td>
                  {money && <td className={`${td} text-right tabular-nums text-ink/75`}>{formatNaira(sold(p).value)}</td>}
                  <td className={td}>
                    <div className="flex items-center gap-2">
                      {canEdit && <MiniSwitch on={p.inStock} busy={busy === p.id} label={`${p.name} in stock`} onChange={() => void toggleStock(p)} />}
                      <Badge tone={p.inStock ? "green" : "red"}>{p.inStock ? "In stock" : "Out of stock"}</Badge>
                    </div>
                  </td>
                  <td className={td}>
                    <div className="flex items-center justify-end gap-1.5">
                      <Link href={`/shop/${encodeURIComponent(p.id)}/`} target="_blank" className={iconBtn} aria-label={`View ${p.name} in the shop`} title="View in shop">
                        <AdminIcon name="eye" className="h-[18px] w-[18px]" />
                      </Link>
                      {canEdit && (
                        <Link href={`/admin/products/edit/?id=${encodeURIComponent(p.id)}`} className={btn.ghost}>
                          Edit
                        </Link>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        <Pager page={page} total={rows.length} onPage={setPage} />
      </ListBox>
    </>
  );
}

function MiniSwitch({ on, busy, label, onChange }: { on: boolean; busy: boolean; label: string; onChange: () => void }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      disabled={busy}
      onClick={onChange}
      className={`relative h-5 w-9 shrink-0 cursor-pointer rounded-full transition-colors disabled:cursor-wait disabled:opacity-60 ${on ? "bg-brand" : "bg-ink/20"}`}
    >
      <span className={`absolute left-0.5 top-0.5 h-4 w-4 rounded-full bg-paper shadow transition-transform ${on ? "translate-x-4" : ""}`} />
    </button>
  );
}

/* ───────────────────────── services ───────────────────────── */

type ServiceView = "all" | "live" | "hidden" | "booked";

function ServicesPanel() {
  const { services, loading, reload } = useAdminServices();
  const { bookings } = useAdminBookings();
  const { can } = useAdminSession();
  const canEdit = can("services.edit");
  const [view, setView] = useState<ServiceView>("all");
  const [period, setPeriod] = useState<Period>("30d");
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<Sort>({ key: "booked", dir: -1 });
  const [busy, setBusy] = useState("");

  // Booking requests per service in the period (cancelled left out).
  const booked = new Map<string, { n: number; last: string }>();
  for (const b of bookings) {
    if (b.status === "Cancelled" || !inPeriod(b.createdAt, period)) continue;
    for (const name of b.serviceNames) {
      const key = name.toLowerCase();
      const cur = booked.get(key) ?? { n: 0, last: "" };
      cur.n += 1;
      if (b.createdAt > cur.last) cur.last = b.createdAt;
      booked.set(key, cur);
    }
  }
  const stat = (s: AdminService) => booked.get(s.name.toLowerCase()) ?? { n: 0, last: "" };

  const tests: Record<ServiceView, (s: AdminService) => boolean> = {
    all: () => true,
    live: (s) => s.status === "published",
    hidden: (s) => s.status !== "published",
    booked: (s) => stat(s).n > 0,
  };
  const q = query.trim().toLowerCase();
  const rows = sortRows(
    services.filter((s) => tests[view](s) && (!q || `${s.name} ${s.category} ${s.summary}`.toLowerCase().includes(q))),
    sort,
    (s, k) => (k === "name" ? s.name.toLowerCase() : k === "category" ? s.category : k === "last" ? stat(s).last : stat(s).n),
  );
  const periodName = PERIODS.find((p) => p.value === period)!.label;
  const totalBooked = services.reduce((n, s) => n + stat(s).n, 0);

  async function toggle(s: AdminService) {
    const live = s.status === "published";
    setBusy(s.id);
    try {
      await setServiceVisible(s.id, !live);
      await reload();
      toast(`“${s.name}” is now ${live ? "hidden from" : "shown on"} the website.`, true, { kind: live ? "warning" : "success" });
    } catch (err) {
      toast(err instanceof Error ? err.message : "Could not update the service.", false);
    } finally {
      setBusy("");
    }
  }

  function exportCsv() {
    downloadCsv(
      `services-${today()}`,
      ["Service", "Category", "On website", `Bookings (${periodName.toLowerCase()})`, "Last booked"],
      rows.map((s) => [s.name, s.category, s.status === "published" ? "Yes" : "No", stat(s).n, stat(s).last ? formatOrderDate(stat(s).last) : ""]),
    );
  }

  const cards: { key: ServiceView; label: string; icon: AdminIconName; tone: Tone; value: string; sub: string }[] = [
    { key: "all", label: "All services", icon: "layers", tone: "ink", value: String(services.length), sub: "on the admin" },
    { key: "live", label: "On the website", icon: "check", tone: "green", value: String(services.filter(tests.live).length), sub: "customers can book" },
    { key: "hidden", label: "Hidden", icon: "eyeOff", tone: "grey", value: String(services.filter(tests.hidden).length), sub: "not offered now" },
    { key: "booked", label: `Booked · ${periodName}`, icon: "trending", tone: "violet", value: String(totalBooked), sub: `${services.filter(tests.booked).length} services requested` },
  ];

  return (
    <>
      <div className={grid.stats}>
        {cards.map((c) => (
          <FilterCard key={c.key} label={c.label} icon={c.icon} tone={c.tone} sub={c.sub} value={loading ? "—" : c.value} active={view === c.key} onClick={() => setView(view === c.key && c.key !== "all" ? "all" : c.key)} />
        ))}
      </div>

      <ListBox
        title="Services"
        icon="services"
        shown={rows.length}
        total={services.length}
        empty={loading ? "Loading services" : rows.length ? null : "No services match these filters."}
        filters={
          <>
            <Dropdown label="Bookings period" value={period} options={PERIODS} onChange={setPeriod} />
            <div className="w-full sm:w-60">
              <SearchInput placeholder="Search services" value={query} onChange={setQuery} />
            </div>
            <Link href="/admin/price-list" className={`${btn.secondary} h-11 rounded-xl`}>
              <AdminIcon name="tag" className="h-4 w-4" />
              Front-desk prices
            </Link>
            <ExportButton onClick={exportCsv} disabled={!rows.length} />
          </>
        }
      >
        {rows.length > 0 && (
          <table className="w-full min-w-[820px] border-separate border-spacing-0 text-sm">
            <thead>
              <tr>
                <Th label="Service" k="name" sort={sort} onSort={setSort} />
                <Th label="Category" k="category" sort={sort} onSort={setSort} />
                <Th label="Bookings" k="booked" sort={sort} onSort={setSort} right />
                <Th label="Last booked" k="last" sort={sort} onSort={setSort} />
                <Th label="On website" sort={sort} onSort={setSort} />
                <Th label="Actions" sort={sort} onSort={setSort} right />
              </tr>
            </thead>
            <tbody>
              {rows.map((s) => {
                const live = s.status === "published";
                return (
                  <tr key={s.id} className="transition-colors hover:bg-[#fafbfc]">
                    <td className={td}>
                      <div className="flex items-center gap-3">
                        <span className="relative h-10 w-10 shrink-0 overflow-hidden rounded-lg bg-tint">
                          {s.image?.src && <Image src={s.image.src} alt="" fill sizes="40px" className="object-cover" />}
                        </span>
                        <span className="block max-w-[16rem] truncate font-medium text-ink">{s.name}</span>
                      </div>
                    </td>
                    <td className={`${td} text-ink/65`}>{s.category}</td>
                    <td className={`${td} text-right font-semibold tabular-nums`}>{stat(s).n}</td>
                    <td className={`${td} whitespace-nowrap text-ink/65`}>{stat(s).last ? formatOrderDate(stat(s).last) : "—"}</td>
                    <td className={td}>
                      <div className="flex items-center gap-2">
                        {canEdit && <MiniSwitch on={live} busy={busy === s.id} label={`${s.name} on the website`} onChange={() => void toggle(s)} />}
                        <Badge tone={live ? "green" : "grey"}>{live ? "Live" : "Hidden"}</Badge>
                      </div>
                    </td>
                    <td className={td}>
                      <div className="flex items-center justify-end gap-1.5">
                        <Link href={`/services/${s.id}/`} target="_blank" className={iconBtn} aria-label={`View ${s.name} on the website`} title="View on website">
                          <AdminIcon name="eye" className="h-[18px] w-[18px]" />
                        </Link>
                        {canEdit && (
                          <Link href={`/admin/services/edit/?id=${encodeURIComponent(s.id)}`} className={btn.ghost}>
                            Edit
                          </Link>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </ListBox>
    </>
  );
}
