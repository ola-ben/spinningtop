"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { paymentLabel } from "@/lib/pos";
import { isOffline, loadReportOrders, periodFor, summarize, type ReportOrder } from "@/lib/reports";
import { formatNaira } from "@/lib/shop-data";
import { db } from "@/lib/supabase";
import { DocFooter, Letterhead, PrintStyles, PrintToolbar, Sheet, toolPrimary } from "./PrintDoc";

/* Printable sales report with the letterhead: /print/report/?p=7d | 30d | 2026-11 (&print=1). */

const longDay = (ymd: string) =>
  new Date(`${ymd}T12:00:00Z`).toLocaleDateString("en-NG", { weekday: "short", day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
const when = (iso: string) => new Date(iso).toLocaleString("en-NG", { timeZone: "Africa/Lagos", dateStyle: "medium", timeStyle: "short" });

export default function ReportDocument() {
  const params = useSearchParams();
  const key = params.get("p") ?? "7d";
  const period = useMemo(() => periodFor(key), [key]);
  const [orders, setOrders] = useState<ReportOrder[] | null>(null);
  const [error, setError] = useState("");
  const [by, setBy] = useState("");
  const [generated] = useState(() => new Date().toISOString());

  useEffect(() => {
    let active = true;
    loadReportOrders(period)
      .then((list) => active && setOrders(list))
      .catch((e) => active && setError(e instanceof Error ? e.message : "Could not load sales."));
    void db()
      .auth.getUser()
      .then(({ data }) => active && setBy((data.user?.user_metadata?.full_name as string | undefined) || data.user?.email || ""));
    return () => {
      active = false;
    };
  }, [period]);

  const autoPrint = params.get("print") === "1";
  useEffect(() => {
    if (!autoPrint || !orders) return;
    const t = setTimeout(() => window.print(), 500);
    return () => clearTimeout(t);
  }, [autoPrint, orders]);

  if (error)
    return (
      <div className="grid min-h-screen place-items-center p-6 text-center">
        <div>
          <p className="font-semibold">{error}</p>
          <Link href="/admin/login/" className="mt-3 inline-block text-sm font-semibold text-brand hover:underline">
            Sign in to the admin
          </Link>
        </div>
      </div>
    );
  if (!orders) return <p className="p-10 text-center text-sm text-ink/50">Loading report…</p>;

  const s = summarize(orders, period);
  const th = "px-2.5 py-2 text-left text-[11px] font-semibold uppercase tracking-wider";
  const td = "px-2.5 py-1.5";

  return (
    <>
      <PrintStyles paper="a4" />
      <PrintToolbar>
        <button type="button" onClick={() => window.print()} className={toolPrimary}>
          Print / Save as PDF
        </button>
        <Link href="/admin/reports/" className="text-sm font-semibold text-brand hover:underline">
          ← Back to Reports
        </Link>
        <span className="ml-auto text-xs text-ink/50">Tip: choose “Save as PDF” as the printer to get a PDF file.</span>
      </PrintToolbar>

      <Sheet paper="a4">
        <Letterhead
          title="SALES REPORT"
          meta={
            <>
              <p>
                <span className="text-ink/50">Period</span> <b className="text-ink">{period.label}</b>
              </p>
              <p>
                <span className="text-ink/50">Generated</span> <b className="text-ink">{when(generated)}</b>
              </p>
              {by && (
                <p>
                  <span className="text-ink/50">By</span> <b className="text-ink">{by}</b>
                </p>
              )}
            </>
          }
        />

        {/* Summary */}
        <section className="mt-6 grid grid-cols-3 gap-3">
          {[
            ["Total sales", formatNaira(s.total), `${s.sales.length} paid orders`],
            ["Online sales", formatNaira(s.onlineTotal), `${s.onlineCount} orders`],
            ["Walk-in sales", formatNaira(s.offlineTotal), `${s.offlineCount} sales`],
          ].map(([label, value, sub]) => (
            <div key={label} className="rounded-lg border border-ink/15 p-3">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-ink/50">{label}</p>
              <p className="mt-1 text-xl font-bold tabular-nums">{value}</p>
              <p className="text-[11px] text-ink/55">{sub}</p>
            </div>
          ))}
        </section>
        <p className="mt-2 text-[11px] text-ink/55">
          Average sale {formatNaira(s.average)}. Sales = paid orders that were not cancelled. Online = website; Walk-in = front desk (Point of sale).
        </p>

        {/* Daily */}
        <h2 className="mt-8 text-sm font-bold uppercase tracking-wider text-brand">Daily breakdown</h2>
        <table className="mt-2 w-full border-collapse text-xs">
          <thead>
            <tr className="bg-brand text-paper">
              <th className={th}>Day</th>
              <th className={`${th} text-right`}>Online</th>
              <th className={`${th} text-right`}>Walk-in</th>
              <th className={`${th} text-right`}>Total</th>
              <th className={`${th} text-right`}>Orders</th>
            </tr>
          </thead>
          <tbody>
            {s.byDay.map((d) => (
              <tr key={d.day} className="border-b border-ink/10 even:bg-tint/60">
                <td className={td}>{longDay(d.day)}</td>
                <td className={`${td} text-right tabular-nums`}>{formatNaira(d.online)}</td>
                <td className={`${td} text-right tabular-nums`}>{formatNaira(d.offline)}</td>
                <td className={`${td} text-right font-semibold tabular-nums`}>{formatNaira(d.total)}</td>
                <td className={`${td} text-right tabular-nums`}>{d.count}</td>
              </tr>
            ))}
            <tr className="border-t-2 border-ink font-bold">
              <td className={td}>Total</td>
              <td className={`${td} text-right tabular-nums`}>{formatNaira(s.onlineTotal)}</td>
              <td className={`${td} text-right tabular-nums`}>{formatNaira(s.offlineTotal)}</td>
              <td className={`${td} text-right tabular-nums`}>{formatNaira(s.total)}</td>
              <td className={`${td} text-right tabular-nums`}>{s.sales.length}</td>
            </tr>
          </tbody>
        </table>

        <div className="mt-8 grid grid-cols-2 gap-6">
          <section>
            <h2 className="text-sm font-bold uppercase tracking-wider text-brand">Top products & services</h2>
            <table className="mt-2 w-full border-collapse text-xs">
              <thead>
                <tr className="bg-brand text-paper">
                  <th className={th}>Item</th>
                  <th className={`${th} text-right`}>Qty</th>
                  <th className={`${th} text-right`}>Revenue</th>
                </tr>
              </thead>
              <tbody>
                {s.products.slice(0, 15).map((p) => (
                  <tr key={p.name} className="border-b border-ink/10">
                    <td className={td}>{p.name}</td>
                    <td className={`${td} text-right tabular-nums`}>{p.qty}</td>
                    <td className={`${td} text-right tabular-nums`}>{formatNaira(p.revenue)}</td>
                  </tr>
                ))}
                {s.products.length === 0 && (
                  <tr>
                    <td colSpan={3} className={`${td} text-ink/50`}>
                      No sales.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </section>
          <section>
            <h2 className="text-sm font-bold uppercase tracking-wider text-brand">Payment methods</h2>
            <table className="mt-2 w-full border-collapse text-xs">
              <thead>
                <tr className="bg-brand text-paper">
                  <th className={th}>Method</th>
                  <th className={`${th} text-right`}>Sales</th>
                  <th className={`${th} text-right`}>Amount</th>
                </tr>
              </thead>
              <tbody>
                {s.methods.map(([m, v]) => (
                  <tr key={m} className="border-b border-ink/10">
                    <td className={td}>{paymentLabel(m)}</td>
                    <td className={`${td} text-right tabular-nums`}>{v.count}</td>
                    <td className={`${td} text-right tabular-nums`}>{formatNaira(v.amount)}</td>
                  </tr>
                ))}
                {s.methods.length === 0 && (
                  <tr>
                    <td colSpan={3} className={`${td} text-ink/50`}>
                      No sales.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </section>
        </div>

        {/* All orders */}
        <h2 className="mt-8 break-before-auto text-sm font-bold uppercase tracking-wider text-brand">All orders in this period ({orders.length})</h2>
        <table className="mt-2 w-full border-collapse text-[11px]">
          <thead>
            <tr className="bg-brand text-paper">
              <th className={th}>Order</th>
              <th className={th}>Date</th>
              <th className={th}>Channel</th>
              <th className={th}>Customer</th>
              <th className={th}>Status</th>
              <th className={`${th} text-right`}>Total</th>
            </tr>
          </thead>
          <tbody>
            {[...orders].reverse().map((o) => (
              <tr key={o.id} className="border-b border-ink/10 even:bg-tint/60" style={{ breakInside: "avoid" }}>
                <td className={`${td} font-semibold`}>{o.id}</td>
                <td className={td}>{when(o.createdAt)}</td>
                <td className={td}>{isOffline(o) ? `${o.channel} · ${o.outlet}` : "Online"}</td>
                <td className={td}>{o.customerName || "—"}</td>
                <td className={td}>
                  {o.status}
                  {!o.paid && o.status !== "Cancelled" ? " · unpaid" : ""}
                </td>
                <td className={`${td} text-right tabular-nums`}>{formatNaira(o.total)}</td>
              </tr>
            ))}
          </tbody>
        </table>

        <div className="mt-12 grid grid-cols-2 gap-10 text-xs text-ink/60">
          <div className="border-t border-ink/40 pt-1">Prepared by</div>
          <div className="border-t border-ink/40 pt-1">Approved by</div>
        </div>

        <DocFooter />
      </Sheet>
    </>
  );
}
