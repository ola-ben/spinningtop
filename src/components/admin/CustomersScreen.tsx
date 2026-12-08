"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { useAdminBookings } from "@/lib/admin-bookings";
import { useAdminOrders } from "@/lib/admin-orders";
import { formatNaira } from "@/lib/shop-data";
import { markCustomersSeen, readSeen, useAdminCustomers, type AdminCustomer } from "@/lib/admin-customers";
import { Badge, Card, PageHeader, StatCard, grid, Toolbar, btn, inputClass, table } from "./ui";
import Busy from "@/components/Busy";
import { downloadCsv, today } from "@/lib/csv";

/* /admin/customers — everyone who created an account on the website,
   newest first. New sign-ups since your last visit are marked "New". */

const formatDate = (iso: string | null) =>
  iso ? new Date(iso).toLocaleDateString("en-NG", { day: "2-digit", month: "short", year: "numeric" }) : "—";

const initials = (c: AdminCustomer) =>
  (c.name || c.email)
    .split(/[\s@._-]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0].toUpperCase())
    .join("") || "?";

/** "0803 123 4567" → "2348031234567" for WhatsApp links. */
const toWhatsApp = (phone: string) => {
  const d = phone.replace(/\D/g, "");
  return d.startsWith("0") ? `234${d.slice(1)}` : d;
};

/** A row on this page: a website account, a guest who only sent bookings, or a
    walk-in customer from the front desk till (matched by phone number). */
type Person = AdminCustomer & { guest: boolean; walkIn: boolean; bookings: number; visits: number; spent: number };

/** "+234 803 123 4567" / "08031234567" → "08031234567", so the same number matches. */
const phoneKey = (p: string) => {
  const d = p.replace(/[^0-9]/g, "");
  return d.startsWith("234") ? `0${d.slice(3)}` : d;
};

const WEEK = 7 * 24 * 60 * 60 * 1000;

/** Customers page: reads ?q= from the admin search (top bar). */
export function CustomersFromUrl() {
  const q = useSearchParams().get("q") ?? "";
  return <CustomersScreen key={q} initialQuery={q} />;
}

export default function CustomersScreen({ initialQuery = "" }: { initialQuery?: string } = {}) {
  const { customers: accounts, loading: accountsLoading, error, reload } = useAdminCustomers();
  const { bookings, loading: bookingsLoading, reload: reloadBookings } = useAdminBookings();
  const { orders, loading: ordersLoading, reload: reloadOrders } = useAdminOrders();
  const loading = accountsLoading || bookingsLoading || ordersLoading;
  const [query, setQuery] = useState(initialQuery);
  // Who counts as "new" is fixed when the page opens, so the labels stay put while you look.
  const [newSince] = useState(() => readSeen());
  const [openedAt] = useState(() => Date.now());
  const [refreshing, setRefreshing] = useState(false);

  // Opening this page marks everyone as seen (clears the sidebar badge).
  useEffect(() => {
    if (!accountsLoading) markCustomersSeen();
  }, [accountsLoading, accounts.length]);

  // Accounts + guests from the booking form, matched by email (one row per person).
  const customers = useMemo<Person[]>(() => {
    const byEmail = new Map<string, typeof bookings>();
    for (const b of bookings) {
      const key = b.email.toLowerCase();
      byEmail.set(key, [...(byEmail.get(key) ?? []), b]);
    }
    const rows: Person[] = accounts.map((c) => ({ ...c, guest: false, walkIn: false, bookings: byEmail.get(c.email.toLowerCase())?.length ?? 0, visits: 0, spent: 0 }));
    const known = new Set(accounts.map((c) => c.email.toLowerCase()));
    for (const [email, list] of byEmail) {
      if (known.has(email)) continue;
      const latest = list[0]; // bookings are newest first
      const first = list[list.length - 1];
      rows.push({
        id: `guest:${email}`,
        name: latest.fullName,
        email: latest.email,
        phone: latest.phone,
        address: latest.area,
        newsletter: "none",
        joined: first.createdAt,
        lastSignIn: null,
        guest: true,
        walkIn: false,
        bookings: list.length,
        visits: 0,
        spent: 0,
      });
    }

    // Walk-in sales (Point of sale) with a phone number: add to the person with that
    // number, or list them as a walk-in customer.
    const byPhone = new Map<string, Person>();
    for (const r of rows) if (phoneKey(r.phone).length >= 7) byPhone.set(phoneKey(r.phone), r);
    const walkIns = orders.filter((o) => o.channel !== "Website" && o.status !== "Cancelled" && phoneKey(o.phone).length >= 7);
    for (const o of [...walkIns].sort((a, b) => a.createdAt.localeCompare(b.createdAt))) {
      const key = phoneKey(o.phone);
      let p = byPhone.get(key);
      if (!p) {
        p = {
          id: `walkin:${key}`,
          name: "",
          email: "",
          phone: o.phone,
          address: o.outlet ? `Buys at ${o.outlet}` : "",
          newsletter: "none",
          joined: o.createdAt,
          lastSignIn: null,
          guest: true,
          walkIn: true,
          bookings: 0,
          visits: 0,
          spent: 0,
        };
        rows.push(p);
        byPhone.set(key, p);
      }
      p.visits += 1;
      p.spent += o.total;
      // Latest name they gave at the desk.
      if (p.walkIn && o.customerName && o.customerName !== "Walk-in customer") p.name = o.customerName;
    }
    return rows.sort((a, b) => b.joined.localeCompare(a.joined));
  }, [accounts, bookings, orders]);

  const isNew = (c: Person) => !c.guest && (!newSince || Date.parse(c.joined) > Date.parse(newSince));
  const withPhone = customers.filter((c) => c.phone.trim()).length;
  const guests = customers.filter((c) => c.guest && !c.walkIn).length;
  const walkInCount = customers.filter((c) => c.walkIn).length;
  const thisWeek = customers.filter((c) => openedAt - Date.parse(c.joined) < WEEK).length;

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return customers;
    return customers.filter((c) => [c.name, c.email, c.phone, c.address].join(" ").toLowerCase().includes(q));
  }, [customers, query]);

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Customers"
        description="Website accounts, guests who sent a booking request, and walk-in customers from the front desk (by phone number) — newest first."
        actions={
          <>
          <button
            type="button"
            onClick={() =>
              downloadCsv(
                `spinning-top-customers-${today()}`,
                ["Name", "Email", "Phone", "Address", "Type", "Bookings", "Walk-in purchases", "Walk-in spend (NGN)", "Newsletter", "First seen", "Last sign-in"],
                shown.map((c) => [
                  c.name,
                  c.email,
                  c.phone,
                  c.address,
                  c.walkIn ? "Walk-in" : c.guest ? "Guest (booking only)" : "Account",
                  c.bookings,
                  c.visits,
                  c.spent,
                  c.guest ? "" : c.newsletter,
                  formatDate(c.joined),
                  formatDate(c.lastSignIn),
                ]),
              )
            }
            disabled={!shown.length}
            className={`${btn.secondary} disabled:opacity-50`}
          >
            Export CSV
          </button>
          <button
            type="button"
            disabled={refreshing}
            onClick={async () => {
              setRefreshing(true);
              await Promise.all([reload(), reloadBookings(), reloadOrders()]);
              setRefreshing(false);
            }}
            className={`${btn.secondary} disabled:opacity-60`}
          >
            {refreshing ? <Busy text="Refreshing" /> : "Refresh"}
          </button>
          </>
        }
      />

      {error && (
        <p role="alert" className="rounded-xl bg-red-50 px-3.5 py-2.5 text-sm text-red-700">
          {error}
        </p>
      )}

      <div className={grid.stats}>
        <StatCard
          label="Total customers"
          icon="customers"
          value={loading ? "…" : String(customers.length)}
          sub={`${customers.length - guests - walkInCount} with accounts · ${guests} booking ${guests === 1 ? "guest" : "guests"} · ${walkInCount} walk-in`}
        />
        <StatCard label="New this week" value={loading ? "…" : String(thisWeek)} tone={thisWeek ? "good" : "default"} />
        <StatCard label="Added a phone number" value={loading ? "…" : String(withPhone)} />
      </div>

      <Card flush>
        <Toolbar>
          <div className="relative min-w-[12rem] flex-1">
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search name, email, phone or address"
              aria-label="Search customers"
              className={`${inputClass.replace("rounded-xl", "rounded-full")} pl-4`}
            />
          </div>
        </Toolbar>
        <div className={table.wrap}>
          <table className={table.table}>
            <thead>
              <tr>
                <th className={table.th}>Customer</th>
                <th className={table.th}>Type</th>
                <th className={table.th}>Phone</th>
                <th className={table.th}>Address / area</th>
                <th className={table.th}>Bookings</th>
                <th className={table.th}>Walk-in buys</th>
                <th className={table.th}>Joined</th>
                <th className={table.th}>Last sign-in</th>
              </tr>
            </thead>
            <tbody>
              {loading && (
                <tr>
                  <td colSpan={8} className="px-5 py-12 text-center text-sm text-ink/50">
                    Loading customers…
                  </td>
                </tr>
              )}
              {!loading && shown.length === 0 && (
                <tr>
                  <td colSpan={8} className="px-5 py-12 text-center text-sm text-ink/50">
                    {query ? "No customers match your search." : "No customers yet. New website sign-ups and booking requests will appear here."}
                  </td>
                </tr>
              )}
              {shown.map((c) => (
                <tr key={c.id} className={`${table.row} ${isNew(c) ? "bg-brand/[0.03]" : ""}`}>
                  <td className={table.td}>
                    <div className="flex items-center gap-3">
                      <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-tint text-xs font-bold text-brand">
                        {initials(c)}
                      </span>
                      <div className="min-w-0">
                        <p className="flex items-center gap-2 font-semibold">
                          {c.name || <span className="text-ink/45">No name</span>}
                          {isNew(c) && <Badge tone="blue">New</Badge>}
                        </p>
                        {c.email ? (
                          <a href={`mailto:${c.email}`} className="text-xs text-ink/50 hover:text-brand">
                            {c.email}
                          </a>
                        ) : (
                          <span className="text-xs text-ink/40">No email</span>
                        )}
                      </div>
                    </div>
                  </td>
                  <td className={table.td}>
                    {c.walkIn ? <Badge tone="violet">Walk-in</Badge> : c.guest ? <Badge tone="amber">Guest</Badge> : <Badge tone="green">Account</Badge>}
                  </td>
                  <td className={table.td}>
                    {c.phone ? (
                      <a
                        href={`https://wa.me/${toWhatsApp(c.phone)}?text=${encodeURIComponent(`Hello ${c.name.split(" ")[0] || ""}, this is Spinning Top.`)}`}
                        title="Message on WhatsApp"
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-sm font-medium text-brand hover:underline"
                      >
                        {c.phone}
                      </a>
                    ) : (
                      <span className="text-ink/40">—</span>
                    )}
                  </td>
                  <td className={`${table.td} max-w-[16rem] truncate text-ink/65`} title={c.address}>
                    {c.address || <span className="text-ink/40">—</span>}
                  </td>
                  <td className={`${table.td} tabular-nums`}>
                    {c.bookings ? (
                      <Link href="/admin/orders?view=bookings" className="font-semibold text-brand hover:underline">
                        {c.bookings}
                      </Link>
                    ) : (
                      <span className="text-ink/40">0</span>
                    )}
                  </td>
                  <td className={`${table.td} tabular-nums`}>
                    {c.visits ? (
                      <>
                        <span className="font-semibold">{c.visits}</span>
                        <span className="block text-xs text-ink/50">{formatNaira(c.spent)}</span>
                      </>
                    ) : (
                      <span className="text-ink/40">0</span>
                    )}
                  </td>
                  <td className={`${table.td} tabular-nums`}>{formatDate(c.joined)}</td>
                  <td className={`${table.td} tabular-nums text-ink/60`}>{c.guest ? <span className="text-ink/40">No account</span> : formatDate(c.lastSignIn)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
