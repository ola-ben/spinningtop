"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { getOrder, type Order } from "@/lib/order-data";
import { paymentLabel } from "@/lib/pos";
import { formatNaira } from "@/lib/shop-data";
import { DocFooter, Letterhead, PrintStyles, PrintToolbar, Sheet, toolBtn, toolBtnOn, toolPrimary, type Paper } from "./PrintDoc";

/* Receipt or invoice for one order (online or walk-in), with the letterhead.
   /print/order/?id=ST-1234&doc=receipt|invoice&paper=a4|80mm  (&print=1 opens the print dialog) */

const when = (iso: string) => new Date(iso).toLocaleString("en-NG", { timeZone: "Africa/Lagos", dateStyle: "medium", timeStyle: "short" });
const dateOnly = (iso: string) => new Date(iso).toLocaleDateString("en-NG", { timeZone: "Africa/Lagos", day: "numeric", month: "long", year: "numeric" });

export default function OrderDocument() {
  const params = useSearchParams();
  const router = useRouter();
  const id = params.get("id") ?? "";
  const doc = params.get("doc") === "invoice" ? "invoice" : "receipt";
  const paper: Paper = params.get("paper") === "80mm" ? "80mm" : "a4";
  const [order, setOrder] = useState<Order | null | undefined>(undefined);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    getOrder(id)
      .then((o) => active && setOrder(o))
      .catch((e) => active && setError(e instanceof Error ? e.message : "Could not load the order."));
    return () => {
      active = false;
    };
  }, [id]);

  // Opened from a "Print" button → show the print dialog once the document is ready.
  const autoPrint = params.get("print") === "1";
  useEffect(() => {
    if (!autoPrint || !order) return;
    const t = setTimeout(() => window.print(), 400);
    return () => clearTimeout(t);
  }, [autoPrint, order]);

  const go = (patch: Record<string, string>) => {
    const q = new URLSearchParams(params.toString());
    Object.entries(patch).forEach(([k, v]) => q.set(k, v));
    q.delete("print");
    router.replace(`/print/order/?${q.toString()}`);
  };

  if (error || order === null)
    return (
      <div className="grid min-h-screen place-items-center p-6 text-center">
        <div>
          <p className="font-semibold">{error || "Order not found, or you're not signed in."}</p>
          <Link href="/admin/login/" className="mt-3 inline-block text-sm font-semibold text-brand hover:underline">
            Sign in to the admin
          </Link>
        </div>
      </div>
    );
  if (order === undefined) return <p className="p-10 text-center text-sm text-ink/50">Loading…</p>;

  const o = order;
  const paid = o.paymentStatus === "paid";
  const walkIn = o.channel !== "Website";
  const title = doc === "invoice" ? "INVOICE" : "RECEIPT";
  const compact = paper === "80mm";
  const payment = paymentLabel(o.paymentMethod);

  return (
    <>
      <PrintStyles paper={paper} />
      <PrintToolbar>
        <button type="button" onClick={() => window.print()} className={toolPrimary}>
          Print / Save as PDF
        </button>
        <span className="mx-1 h-6 w-px bg-ink/15" />
        <button type="button" onClick={() => go({ doc: "receipt" })} className={`${toolBtn} ${doc === "receipt" ? toolBtnOn : ""}`}>
          Receipt
        </button>
        <button type="button" onClick={() => go({ doc: "invoice" })} className={`${toolBtn} ${doc === "invoice" ? toolBtnOn : ""}`}>
          Invoice
        </button>
        <span className="mx-1 h-6 w-px bg-ink/15" />
        <button type="button" onClick={() => go({ paper: "a4" })} className={`${toolBtn} ${paper === "a4" ? toolBtnOn : ""}`}>
          A4
        </button>
        <button type="button" onClick={() => go({ paper: "80mm" })} className={`${toolBtn} ${paper === "80mm" ? toolBtnOn : ""}`}>
          80 mm receipt printer
        </button>
        <span className="ml-auto text-xs text-ink/50">Tip: choose “Save as PDF” as the printer to get a PDF file.</span>
      </PrintToolbar>

      <Sheet paper={paper}>
        <Letterhead
          compact={compact}
          title={title}
          meta={
            compact ? (
              <p className="mt-1 text-[10px]">
                {o.id} · {when(o.createdAt)}
              </p>
            ) : (
              <>
                <p>
                  <span className="text-ink/50">{doc === "invoice" ? "Invoice no." : "Receipt no."}</span> <b className="text-ink">{o.id}</b>
                </p>
                <p>
                  <span className="text-ink/50">Date</span> <b className="text-ink">{dateOnly(o.createdAt)}</b>
                </p>
                {doc === "invoice" && (
                  <p>
                    <span className="text-ink/50">Due</span> <b className="text-ink">{paid ? "Paid" : "On receipt"}</b>
                  </p>
                )}
              </>
            )
          }
        />

        {/* Customer + order details */}
        {compact ? (
          <div className="mt-2 text-[10px] leading-relaxed">
            {o.customerName && <p>Customer: {o.customerName}</p>}
            {o.phone && <p>Phone: {o.phone}</p>}
            <p>{walkIn ? `Walk-in · ${o.outlet}` : o.fulfilment === "pickup" ? `Pickup · ${o.outlet}` : `Delivery · ${o.deliveryArea}`}</p>
          </div>
        ) : (
          <div className="mt-6 grid grid-cols-2 gap-6">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-wider text-ink/50">{doc === "invoice" ? "Bill to" : "Customer"}</p>
              <p className="mt-1 font-semibold">{o.customerName || "Walk-in customer"}</p>
              {o.phone && <p className="text-ink/75">{o.phone}</p>}
              {o.email && <p className="text-ink/75">{o.email}</p>}
              {o.fulfilment === "delivery" && o.deliveryAddress && <p className="mt-1 whitespace-pre-line text-ink/75">{o.deliveryAddress}</p>}
            </div>
            <div className="text-right">
              <p className="text-[11px] font-bold uppercase tracking-wider text-ink/50">Order</p>
              <p className="mt-1 text-ink/75">{walkIn ? `Walk-in sale · ${o.outlet}` : "Online order (spinningtop.ng)"}</p>
              <p className="text-ink/75">
                {o.fulfilment === "pickup" ? `Pickup at ${o.outlet}` : `Delivery · ${o.deliveryArea}`}
              </p>
              <p className="text-ink/75">Placed {when(o.createdAt)}</p>
            </div>
          </div>
        )}

        {/* Items */}
        {compact ? (
          <div className="mt-2 border-t border-dashed border-ink/40 pt-2">
            {o.items.map((i, n) => (
              <div key={n} className="py-0.5">
                <p className="text-[11px]">{i.name}</p>
                <p className="flex justify-between text-[10px] text-ink/70">
                  <span>
                    {i.qty} × {formatNaira(i.unitPrice)}
                  </span>
                  <span className="tabular-nums">{formatNaira(i.qty * i.unitPrice)}</span>
                </p>
              </div>
            ))}
          </div>
        ) : (
          <table className="mt-8 w-full border-collapse text-sm">
            <thead>
              <tr className="bg-brand text-left text-xs uppercase tracking-wider text-paper">
                <th className="px-3 py-2 font-semibold">#</th>
                <th className="px-3 py-2 font-semibold">Item</th>
                <th className="px-3 py-2 text-right font-semibold">Qty</th>
                <th className="px-3 py-2 text-right font-semibold">Unit price</th>
                <th className="px-3 py-2 text-right font-semibold">Amount</th>
              </tr>
            </thead>
            <tbody>
              {o.items.map((i, n) => (
                <tr key={n} className="border-b border-ink/10 even:bg-tint/60">
                  <td className="px-3 py-2.5 text-ink/50">{n + 1}</td>
                  <td className="px-3 py-2.5">
                    {i.name}
                    {i.size && <span className="text-ink/50"> · {i.size}</span>}
                  </td>
                  <td className="px-3 py-2.5 text-right tabular-nums">{i.qty}</td>
                  <td className="px-3 py-2.5 text-right tabular-nums">{formatNaira(i.unitPrice)}</td>
                  <td className="px-3 py-2.5 text-right font-semibold tabular-nums">{formatNaira(i.qty * i.unitPrice)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}

        {/* Totals */}
        <div className={compact ? "mt-2 border-t border-dashed border-ink/40 pt-2 text-[11px]" : "mt-4 ml-auto w-full max-w-xs text-sm"}>
          <Row label="Subtotal" value={formatNaira(o.subtotal)} />
          {o.discount > 0 && <Row label={`Coupon ${o.couponCode}`} value={`−${formatNaira(o.discount)}`} />}
          {o.deliveryFee > 0 && <Row label={`Delivery${o.deliveryArea ? ` (${o.deliveryArea})` : ""}`} value={formatNaira(o.deliveryFee)} />}
          <div className={compact ? "mt-1 flex justify-between text-sm font-bold" : "mt-2 flex justify-between border-t-2 border-ink pt-2 text-base font-bold"}>
            <span>Total</span>
            <span className="tabular-nums">{formatNaira(o.total)}</span>
          </div>
          {paid ? (
            <Row label="Paid" value={`${payment}${o.paidAt ? ` · ${dateOnly(o.paidAt)}` : ""}`} />
          ) : (
            <Row label="Balance due" value={formatNaira(o.total)} strong />
          )}
        </div>

        {/* Stamp */}
        <div className={compact ? "mt-3 text-center" : "mt-6"}>
          <span
            className={`inline-block -rotate-6 rounded-lg border-[3px] px-4 py-1 text-lg font-black tracking-[0.2em] ${
              paid ? "border-emerald-600 text-emerald-600" : "border-red-600 text-red-600"
            } ${o.status === "Cancelled" ? "!border-ink/40 !text-ink/40" : ""}`}
          >
            {o.status === "Cancelled" ? "CANCELLED" : paid ? "PAID" : "UNPAID"}
          </span>
        </div>

        {!compact && doc === "invoice" && !paid && (
          <div className="mt-6 rounded-lg bg-tint p-4 text-xs text-ink/75">
            <p className="font-semibold text-ink">How to pay</p>
            <p className="mt-1">Pay online from your Spinning Top account, or pay at any of our outlets. Quote invoice number {o.id}.</p>
          </div>
        )}

        <DocFooter compact={compact} note={doc === "receipt" ? "Thank you for choosing Spinning Top." : "Thank you for your business."} />
      </Sheet>
    </>
  );
}

function Row({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className={`flex justify-between gap-4 py-0.5 ${strong ? "font-bold text-red-700" : "text-ink/75"}`}>
      <span>{label}</span>
      <span className="text-right tabular-nums">{value}</span>
    </div>
  );
}
