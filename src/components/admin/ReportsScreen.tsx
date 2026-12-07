"use client";

import { useEffect, useMemo, useState } from "react";
import { downloadCsv } from "@/lib/csv";
import { paymentLabel } from "@/lib/pos";
import { formatOrderDate } from "@/lib/order-data";
import { isOffline, isSale, loadReportOrders, periodFor, periodOptions, type ReportOrder } from "@/lib/reports";
import { formatNaira } from "@/lib/shop-data";
import { Badge, Card, PageHeader, STATUS_TONE, StatCard, btn, inputClass, table } from "./ui";

/* Admin → Reports: sales for the last 7 / 30 days or a month, online vs walk-in
   (Point of sale), with CSV export and print / save as PDF. */

const shortDay = (ymd: string) =>
  new Date(`${ymd}T12:00:00Z`).toLocaleDateString("en-NG", { day: "numeric", month: "short", timeZone: "UTC" });
const longDay = (ymd: string) =>
  new Date(`${ymd}T12:00:00Z`).toLocaleDateString("en-NG", { weekday: "short", day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

export default function ReportsScreen() {
  const options = useMemo(() => periodOptions(), []);
  const [key, setKey] = useState("7d");
  const period = useMemo(() => periodFor(key), [key]);
  const [orders, setOrders] = useState<ReportOrder[] | null>(null);
  const [error, setError] = useState("");
  // Printing shows every order (not just the latest 50).
  const [printAll, setPrintAll] = useState(false);
  useEffect(() => {
    const after = () => setPrintAll(false);
    window.addEventListener("afterprint", after);
    return () => window.removeEventListener("afterprint", after);
  }, []);
  // Letterhead PDF (logo, address, all orders) opens in a new tab with the print dialog.
  function printReport() {
    window.open(`/print/report/?p=${encodeURIComponent(key)}&print=1`, "_blank", "noopener");
  }

  useEffect(() => {
    let active = true;
    loadReportOrders(period)
      .then((list) => {
        if (!active) return;
        setOrders(list);
        setError("");
      })
      .catch((e) => active && setError(e instanceof Error ? e.message : "Could not load sales."));
    return () => {
      active = false;
    };
  }, [period]);

  const loading = orders === null && !error;
  const all = orders ?? [];
  const sales = all.filter(isSale);
  const sum = (list: ReportOrder[]) => list.reduce((n, o) => n + o.total, 0);
  const online = sales.filter((o) => !isOffline(o));
  const offline = sales.filter(isOffline);
  const totalSales = sum(sales);

  const byDay = period.days.map((day) => {
    const d = sales.filter((o) => o.day === day);
    return { day, online: sum(d.filter((o) => !isOffline(o))), offline: sum(d.filter(isOffline)), total: sum(d), count: d.length };
  });
  const maxDay = Math.max(1, ...byDay.map((d) => d.total));

  const productMap = new Map<string, { name: string; qty: number; revenue: number }>();
  {
    const m = productMap;
    for (const o of sales)
      for (const i of o.items) {
        const k = i.name;
        const cur = m.get(k) ?? { name: i.name, qty: 0, revenue: 0 };
        cur.qty += i.qty;
        cur.revenue += i.qty * i.unitPrice;
        m.set(k, cur);
      }
  }
  const products = [...productMap.values()].sort((a, b) => b.revenue - a.revenue);

  const methodMap = new Map<string, { count: number; amount: number }>();
  {
    const m = methodMap;
    for (const o of sales) {
      const cur = m.get(o.paymentMethod) ?? { count: 0, amount: 0 };
      cur.count++;
      cur.amount += o.total;
      m.set(o.paymentMethod, cur);
    }
  }
  const methods = [...methodMap.entries()].sort((a, b) => b[1].amount - a[1].amount);

  const fileBase = `spinning-top-${period.key}`;

  function exportOrders() {
    downloadCsv(
      `${fileBase}-orders`,
      ["Order", "Date", "Channel", "Status", "Paid", "Payment method", "Pickup / delivery", "Outlet", "Customer", "Phone", "Email", "Items", "Subtotal (NGN)", "Coupon", "Discount (NGN)", "Delivery (NGN)", "Total (NGN)"],
      all.map((o) => [
        o.id,
        new Date(o.createdAt).toLocaleString("en-NG", { timeZone: "Africa/Lagos" }),
        o.channel === "Website" ? "Online" : o.channel,
        o.status,
        o.paid ? "Yes" : "No",
        paymentLabel(o.paymentMethod),
        o.fulfilment,
        o.outlet,
        o.customerName,
        o.phone,
        o.email,
        o.items.map((i) => `${i.qty} x ${i.name}`).join("; "),
        o.subtotal,
        o.couponCode,
        o.discount,
        o.deliveryFee,
        o.total,
      ]),
    );
  }

  function exportDaily() {
    downloadCsv(
      `${fileBase}-daily-sales`,
      ["Day", "Online sales (NGN)", "Walk-in sales (NGN)", "Total sales (NGN)", "Paid orders"],
      [...byDay.map((d) => [d.day, d.online, d.offline, d.total, d.count]), ["TOTAL", sum(online), sum(offline), totalSales, sales.length]],
    );
  }

  function exportProducts() {
    downloadCsv(`${fileBase}-products`, ["Product", "Quantity sold", "Revenue (NGN)"], products.map((p) => [p.name, p.qty, p.revenue]));
  }

  return (
    <div id="report-print" className="flex flex-col gap-6">
      <style>{`@media print { body * { visibility: hidden !important; } #report-print, #report-print * { visibility: visible !important; } #report-print { position: absolute; left: 0; top: 0; width: 100%; } .no-print { display: none !important; } }`}</style>
      <PageHeader
        title="Reports"
        description={`Sales ${period.label.toLowerCase()} — online orders and walk-in (front desk) sales together.`}
        actions={
          <div className="no-print flex flex-wrap items-center gap-2">
            <select value={key} onChange={(e) => setKey(e.target.value)} aria-label="Report period" className={`${inputClass.replace("w-full ", "").replace("rounded-xl", "rounded-full")} w-auto cursor-pointer pr-8`}>
              {options.map((o) => (
                <option key={o.key} value={o.key}>
                  {o.label}
                </option>
              ))}
            </select>
            <details className="relative">
              <summary className={`${btn.primary} list-none`}>Generate report ▾</summary>
              <div className="absolute right-0 z-20 mt-2 flex w-60 flex-col rounded-xl border border-ink/10 bg-paper p-1.5 shadow-xl">
                {[
                  { label: "Daily sales (CSV)", run: exportDaily },
                  { label: "All orders (CSV)", run: exportOrders },
                  { label: "Products sold (CSV)", run: exportProducts },
                  { label: "PDF report with logo (print / save)", run: printReport },
                  {
                    label: "Everything — all 3 CSVs",
                    run: () => {
                      exportDaily();
                      setTimeout(exportOrders, 400);
                      setTimeout(exportProducts, 800);
                    },
                  },
                ].map((a) => (
                  <button key={a.label} type="button" disabled={loading} onClick={a.run} className="cursor-pointer rounded-lg px-3 py-2 text-left text-sm font-medium hover:bg-tint disabled:opacity-50">
                    {a.label}
                  </button>
                ))}
              </div>
            </details>
          </div>
        }
      />

      {error && (
        <p role="alert" className="rounded-xl bg-red-50 px-3.5 py-2.5 text-sm text-red-700">
          {error}
        </p>
      )}

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-5 lg:gap-4">
        <StatCard label="Total sales" value={loading ? "…" : formatNaira(totalSales)} icon="orders" />
        <StatCard label="Paid orders" value={loading ? "…" : String(sales.length)} />
        <StatCard label="Online sales" value={loading ? "…" : formatNaira(sum(online))} />
        <StatCard label="Walk-in sales" value={loading ? "…" : formatNaira(sum(offline))} />
        <StatCard label="Average sale" value={loading ? "…" : formatNaira(sales.length ? Math.round(totalSales / sales.length) : 0)} />
      </div>

      {/* Daily sales chart: one series (total), split shown on hover and in the table */}
      <Card title="Sales by day" description="Paid orders, excluding cancelled. Hover a bar for the online / walk-in split.">
        <div className="relative">
          <div className="flex h-56 items-end gap-[2px] border-b border-ink/15 pt-6" role="img" aria-label={`Daily sales, ${period.label}`}>
            {byDay.map((d) => (
              <div key={d.day} className="group relative flex h-full min-w-0 flex-1 items-end">
                {/* hit target = full column height */}
                <div
                  className="w-full rounded-t-[4px] bg-brand transition-opacity group-hover:opacity-80"
                  style={{ height: d.total ? `${Math.max(2, (d.total / maxDay) * 100)}%` : "0" }}
                />
                <div className="pointer-events-none absolute bottom-full left-1/2 z-10 mb-1 hidden w-44 -translate-x-1/2 rounded-lg bg-ink px-3 py-2 text-xs text-paper shadow-lg group-hover:block">
                  <p className="font-semibold">{longDay(d.day)}</p>
                  <p className="mt-1 flex justify-between">
                    <span className="text-paper/70">Total</span>
                    <span className="tabular-nums">{formatNaira(d.total)}</span>
                  </p>
                  <p className="flex justify-between">
                    <span className="text-paper/70">Online</span>
                    <span className="tabular-nums">{formatNaira(d.online)}</span>
                  </p>
                  <p className="flex justify-between">
                    <span className="text-paper/70">Walk-in</span>
                    <span className="tabular-nums">{formatNaira(d.offline)}</span>
                  </p>
                  <p className="flex justify-between">
                    <span className="text-paper/70">Orders</span>
                    <span className="tabular-nums">{d.count}</span>
                  </p>
                </div>
              </div>
            ))}
          </div>
          <div className="mt-1.5 flex justify-between text-[11px] text-ink/50">
            <span>{byDay[0] && shortDay(byDay[0].day)}</span>
            {byDay.length > 2 && <span>{shortDay(byDay[Math.floor(byDay.length / 2)].day)}</span>}
            <span>{byDay.at(-1) && shortDay(byDay.at(-1)!.day)}</span>
          </div>
        </div>
      </Card>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card title="Top products" flush>
          <div className={table.wrap}>
            <table className={table.table}>
              <thead>
                <tr>
                  <th className={table.th}>Product</th>
                  <th className={`${table.th} text-right`}>Qty</th>
                  <th className={`${table.th} text-right`}>Revenue</th>
                </tr>
              </thead>
              <tbody>
                {products.slice(0, 10).map((p) => (
                  <tr key={p.name} className={table.row}>
                    <td className={table.td}>{p.name}</td>
                    <td className={`${table.td} text-right tabular-nums`}>{p.qty}</td>
                    <td className={`${table.td} text-right font-semibold tabular-nums`}>{formatNaira(p.revenue)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {!loading && products.length === 0 && <p className="px-4 py-8 text-center text-sm text-ink/50">No sales in this period.</p>}
          </div>
        </Card>

        <Card title="How customers paid" flush>
          <div className={table.wrap}>
            <table className={table.table}>
              <thead>
                <tr>
                  <th className={table.th}>Method</th>
                  <th className={`${table.th} text-right`}>Sales</th>
                  <th className={`${table.th} text-right`}>Amount</th>
                </tr>
              </thead>
              <tbody>
                {methods.map(([m, v]) => (
                  <tr key={m} className={table.row}>
                    <td className={table.td}>{paymentLabel(m)}</td>
                    <td className={`${table.td} text-right tabular-nums`}>{v.count}</td>
                    <td className={`${table.td} text-right font-semibold tabular-nums`}>{formatNaira(v.amount)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {!loading && methods.length === 0 && <p className="px-4 py-8 text-center text-sm text-ink/50">No sales in this period.</p>}
          </div>
        </Card>
      </div>

      <Card title="Daily breakdown" flush>
        <div className={table.wrap}>
          <table className={table.table}>
            <thead>
              <tr>
                <th className={table.th}>Day</th>
                <th className={`${table.th} text-right`}>Online</th>
                <th className={`${table.th} text-right`}>Walk-in</th>
                <th className={`${table.th} text-right`}>Total</th>
                <th className={`${table.th} text-right`}>Orders</th>
              </tr>
            </thead>
            <tbody>
              {[...byDay].reverse().map((d) => (
                <tr key={d.day} className={table.row}>
                  <td className={table.td}>{longDay(d.day)}</td>
                  <td className={`${table.td} text-right tabular-nums`}>{formatNaira(d.online)}</td>
                  <td className={`${table.td} text-right tabular-nums`}>{formatNaira(d.offline)}</td>
                  <td className={`${table.td} text-right font-semibold tabular-nums`}>{formatNaira(d.total)}</td>
                  <td className={`${table.td} text-right tabular-nums`}>{d.count}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <Card title="Activity — online and walk-in" description="Every order in this period, newest first." flush>
        <div className={table.wrap}>
          <table className={table.table}>
            <thead>
              <tr>
                <th className={table.th}>Order</th>
                <th className={table.th}>When</th>
                <th className={table.th}>Where</th>
                <th className={table.th}>Customer</th>
                <th className={table.th}>Status</th>
                <th className={`${table.th} text-right`}>Total</th>
              </tr>
            </thead>
            <tbody>
              {[...all].reverse().slice(0, printAll ? undefined : 50).map((o) => (
                <tr key={o.id} className={table.row}>
                  <td className={`${table.td} font-semibold`}>{o.id}</td>
                  <td className={`${table.td} whitespace-nowrap text-ink/60`}>{formatOrderDate(o.createdAt)}</td>
                  <td className={table.td}>
                    <Badge tone={isOffline(o) ? "amber" : "blue"}>{isOffline(o) ? `${o.channel} · ${o.outlet || "front desk"}` : "Online"}</Badge>
                  </td>
                  <td className={table.td}>{o.customerName || "—"}</td>
                  <td className={table.td}>
                    <Badge tone={STATUS_TONE[o.status] ?? "grey"}>{o.status}</Badge>
                    {!o.paid && o.status !== "Cancelled" && <span className="ml-1.5 text-xs font-semibold text-amber-700">Unpaid</span>}
                  </td>
                  <td className={`${table.td} text-right font-semibold tabular-nums`}>{formatNaira(o.total)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {!loading && all.length === 0 && <p className="px-4 py-8 text-center text-sm text-ink/50">No orders in this period.</p>}
          {all.length > 50 && !printAll && <p className="px-4 py-3 text-center text-xs text-ink/50">Showing the latest 50. Use Generate report → All orders (CSV) for the full list.</p>}
        </div>
      </Card>
    </div>
  );
}
