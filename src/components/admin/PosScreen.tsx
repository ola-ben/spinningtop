"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { useAdminProducts } from "@/components/admin/CatalogueForms";
import { loadAdminOrders } from "@/lib/admin-orders";
import { POS_PAYMENTS, paymentLabel, recordPosSale, type PosPayment } from "@/lib/pos";
import { useServicePrices, type ServicePrice } from "@/lib/service-prices";
import { formatNaira, type Product } from "@/lib/shop-data";
import { BRANCHES } from "@/lib/site";
import Busy from "@/components/Busy";
import CouponField, { type AppliedCoupon } from "@/components/CouponField";
import { checkCoupon } from "@/lib/coupons";
import { PageHeader, btn, inputClass } from "./ui";

/* Admin → Point of sale. Front desk rings up walk-in sales; each sale is saved as a
   paid "Walk-in" order (supabase/pos.sql), so it appears in Orders, the Dashboard and
   Reports immediately — the same records as online sales. */

/** custom = a service / item typed in at the desk (not a shop product). */
type Line = { uid: number; product: Product; qty: number; size: string; custom?: boolean; serviceId?: string };
type Receipt = { id: string; lines: Line[]; subtotal: number; coupon: string; discount: number; total: number; payment: PosPayment; outlet: string; customer: string; at: Date };

let uidSeq = 1;

export default function PosScreen() {
  const { products, loading } = useAdminProducts();
  const { items: priceList, loading: servicesLoading, error: servicesError } = useServicePrices();
  const services = priceList.filter((s) => s.active);
  const [tab, setTab] = useState<"services" | "products">("services");
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("All");
  const [lines, setLines] = useState<Line[]>([]);
  const [outlet, setOutlet] = useState(BRANCHES[0].name);
  const [payment, setPayment] = useState<PosPayment | "">("");
  const [customer, setCustomer] = useState("");
  const [phone, setPhone] = useState("");
  const [note, setNote] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [receipt, setReceipt] = useState<Receipt | null>(null);
  const [customName, setCustomName] = useState("");
  const [customPrice, setCustomPrice] = useState("");

  function addCustom() {
    const name = customName.trim();
    const price = Math.round(Number(customPrice.replace(/[^0-9.]/g, "")));
    if (!name) return setError("Type what was sold, e.g. Laundry — 5 shirts.");
    if (!Number.isFinite(price) || price < 0 || customPrice.trim() === "") return setError("Enter the price in naira.");
    const uid = uidSeq++;
    const product: Product = { id: `custom-${uid}`, name, category: "Service / custom", size: "", description: "", usage: "", price, inStock: true };
    setLines((cur) => [...cur, { uid, product, qty: 1, size: "", custom: true }]);
    setCustomName("");
    setCustomPrice("");
    setError("");
  }

  const categories = useMemo(() => ["All", ...new Set(products.map((p) => p.category))], [products]);
  const q = query.trim().toLowerCase();
  const serviceCats = ["All", ...[...new Set(services.map((s) => s.category).filter(Boolean))].sort()];
  const shownServices = services.filter(
    (sv) => (category === "All" || sv.category === category) && (!q || `${sv.name} ${sv.description} ${sv.category}`.toLowerCase().includes(q)),
  );
  const shown = products.filter(
    (p) => (category === "All" || p.category === category) && (!q || `${p.name} ${p.size} ${p.category}`.toLowerCase().includes(q)),
  );
  const subtotal = lines.reduce((n, l) => n + l.product.price * l.qty, 0);
  // Coupon split: shop products vs services (price list + typed-in lines).
  const productsTotal = lines.filter((l) => !l.custom).reduce((n, l) => n + l.product.price * l.qty, 0);
  const servicesTotal = subtotal - productsTotal;
  const [coupon, setCoupon] = useState<AppliedCoupon | null>(null);
  const [couponNote, setCouponNote] = useState("");
  const discount = coupon ? Math.min(coupon.discount, subtotal) : 0;
  const total = subtotal - discount;
  const couponCode = coupon?.code ?? "";
  // Sale changed → work the coupon out again.
  useEffect(() => {
    if (!couponCode) return;
    let live = true;
    void checkCoupon(couponCode, "pos", { amount: productsTotal, services: servicesTotal, phone }).then((r) => {
      if (!live) return;
      if (r.ok) setCoupon(r);
      else {
        setCoupon(null);
        setCouponNote(`Coupon removed: ${r.message}`);
      }
    });
    return () => {
      live = false;
    };
  }, [couponCode, productsTotal, servicesTotal, phone]);
  const count = lines.reduce((n, l) => n + l.qty, 0);

  function addService(sv: ServicePrice) {
    setError("");
    setLines((cur) => {
      const i = cur.findIndex((l) => l.serviceId === sv.id);
      if (i >= 0) return cur.map((l, j) => (j === i ? { ...l, qty: l.qty + 1 } : l));
      const name = sv.description ? `${sv.name} — ${sv.description}` : sv.name;
      const product: Product = { id: `service-${sv.id}`, name, category: sv.category || "Service", size: "", description: "", usage: "", price: sv.price, inStock: true };
      return [...cur, { uid: uidSeq++, product, qty: 1, size: "", custom: true, serviceId: sv.id }];
    });
  }

  function add(p: Product) {
    setError("");
    setLines((cur) => {
      // Same product (and, for sized products, a line still waiting for its size) → +1.
      const i = cur.findIndex((l) => l.product.id === p.id && ((p.sizes?.length ?? 0) === 0 || l.size === ""));
      if (i >= 0) return cur.map((l, j) => (j === i ? { ...l, qty: l.qty + 1 } : l));
      return [...cur, { uid: uidSeq++, product: p, qty: 1, size: "" }];
    });
  }
  const update = (uid: number, patch: Partial<Line>) => setLines((cur) => cur.map((l) => (l.uid === uid ? { ...l, ...patch } : l)));
  const removeLine = (uid: number) => setLines((cur) => cur.filter((l) => l.uid !== uid));

  function reset() {
    setLines([]);
    setPayment("");
    setCustomer("");
    setPhone("");
    setNote("");
    setCoupon(null);
    setCouponNote("");
    setError("");
  }

  async function complete() {
    if (!lines.length) return setError("Add at least one product.");
    const needSize = lines.find((l) => (l.product.sizes?.length ?? 0) > 0 && !l.size);
    if (needSize) return setError(`Choose a size for ${needSize.product.name}.`);
    if (!payment) return setError("Choose how the customer paid.");
    setBusy(true);
    setError("");
    const res = await recordPosSale({
      lines: lines.map((l) =>
        l.serviceId
          ? { serviceId: l.serviceId, qty: l.qty }
          : l.custom ? { customName: l.product.name, customPrice: l.product.price, qty: l.qty } : { productId: l.product.id, qty: l.qty, size: l.size || undefined },
      ),
      payment,
      outlet,
      customerName: customer.trim(),
      phone: phone.trim(),
      note: note.trim(),
      coupon: coupon?.code,
    });
    setBusy(false);
    if (res.error || !res.id) return setError(res.error ?? "Could not save the sale.");
    setReceipt({ id: res.id, lines, subtotal, coupon: coupon?.code ?? "", discount, total, payment, outlet, customer: customer.trim(), at: new Date() });
    reset();
    void loadAdminOrders(true); // refresh Orders / Dashboard straight away
  }

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Point of sale"
        description="Ring up walk-in sales at the front desk. Each sale is saved as a paid order and shows in Orders and Reports straight away."
        actions={
          <Link href="/admin/reports/" className={btn.secondary}>
            View reports
          </Link>
        }
      />

      <div className="grid gap-6 xl:grid-cols-[1fr_24rem] xl:items-start">
        {/* Products */}
        <section className="rounded-2xl border border-ink/10 bg-paper">
          <div className="flex flex-col gap-3 border-b border-ink/10 p-4">
            <div className="grid grid-cols-2 gap-1 rounded-full bg-ink/[0.05] p-1" role="tablist" aria-label="What to sell">
              {(["services", "products"] as const).map((t) => (
                <button
                  key={t}
                  type="button"
                  role="tab"
                  aria-selected={tab === t}
                  onClick={() => {
                    setTab(t);
                    setCategory("All");
                  }}
                  className={`cursor-pointer rounded-full py-2 text-sm font-semibold transition-colors ${tab === t ? "bg-paper text-brand shadow-sm" : "text-ink/60 hover:text-ink"}`}
                >
                  {t === "services" ? `Services (${services.length})` : `Shop products (${products.length})`}
                </button>
              ))}
            </div>
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={tab === "services" ? "Search services, e.g. suit, shirt, agbada" : "Search products"}
              aria-label="Search"
              className={inputClass.replace("rounded-xl", "rounded-full")}
            />
            <div className="no-scrollbar flex gap-2 overflow-x-auto">
              {(tab === "services" ? serviceCats : categories).map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setCategory(c)}
                  className={`shrink-0 cursor-pointer rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                    category === c ? "border-brand bg-brand text-paper" : "border-ink/15 text-ink/70 hover:border-brand hover:text-brand"
                  }`}
                >
                  {c}
                </button>
              ))}
            </div>
          </div>
          {tab === "services" && (
            <div className="grid grid-cols-1 gap-2 border-b border-ink/10 p-4 sm:grid-cols-2 lg:grid-cols-3">
              {servicesLoading && <p className="col-span-full py-8 text-center text-sm text-ink/50">Loading services…</p>}
              {servicesError && <p className="col-span-full rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700">{servicesError}</p>}
              {!servicesLoading && !servicesError && services.length === 0 && (
                <p className="col-span-full py-8 text-center text-sm text-ink/50">
                  No services on the price list yet. Add them on{" "}
                  <Link href="/admin/price-list/" className="font-semibold text-brand hover:underline">
                    Admin → Price list
                  </Link>
                  , or type one below.
                </p>
              )}
              {!servicesLoading && services.length > 0 && shownServices.length === 0 && (
                <p className="col-span-full py-8 text-center text-sm text-ink/50">No services match.</p>
              )}
              {shownServices.map((sv) => {
                const inSale = lines.filter((l) => l.serviceId === sv.id).reduce((n, l) => n + l.qty, 0);
                return (
                  <button
                    key={sv.id}
                    type="button"
                    onClick={() => addService(sv)}
                    className={`relative flex cursor-pointer items-start justify-between gap-3 rounded-xl border p-3 text-left transition-colors ${
                      inSale ? "border-brand bg-brand/[0.04] ring-2 ring-brand/20" : "border-ink/10 hover:border-brand"
                    }`}
                  >
                    <span className="min-w-0">
                      <span className="block text-sm font-semibold leading-snug">{sv.name}</span>
                      {sv.description && <span className="block text-xs text-ink/55">{sv.description}</span>}
                    </span>
                    <span className="flex shrink-0 flex-col items-end gap-1">
                      <span className="text-sm font-bold tabular-nums">{formatNaira(sv.price)}</span>
                      {inSale > 0 && <span className="grid h-6 min-w-6 place-items-center rounded-full bg-brand px-1.5 text-xs font-bold text-paper">{inSale}</span>}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
          {/* Anything not on the price list: type a name and price */}
          {tab === "services" && (
          <div className="bg-tint/60 p-4">
            <p className="text-sm font-semibold">+ Service / custom item</p>
            <p className="text-xs text-ink/55">For anything not on the price list.</p>
            <div className="mt-2.5 flex flex-col gap-2 sm:flex-row">
              <input
                value={customName}
                onChange={(e) => setCustomName(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && addCustom()}
                placeholder="e.g. Laundry — 5 shirts, 2 trousers"
                maxLength={120}
                className={`${inputClass} sm:flex-1`}
              />
              <input
                value={customPrice}
                onChange={(e) => setCustomPrice(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && addCustom()}
                inputMode="numeric"
                placeholder="Price (₦)"
                className={`${inputClass} sm:w-36`}
              />
              <button type="button" onClick={addCustom} className={btn.primary}>
                Add to sale
              </button>
            </div>
          </div>
          )}
          {tab === "products" && (
          <div className="grid grid-cols-2 gap-3 p-4 sm:grid-cols-3 lg:grid-cols-4">
            {loading && <p className="col-span-full py-10 text-center text-sm text-ink/50">Loading products…</p>}
            {!loading && shown.length === 0 && <p className="col-span-full py-10 text-center text-sm text-ink/50">No products match.</p>}
            {shown.map((p) => {
              const inSale = lines.filter((l) => l.product.id === p.id).reduce((n, l) => n + l.qty, 0);
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => add(p)}
                  className={`group relative flex cursor-pointer flex-col overflow-hidden rounded-xl border text-left transition-colors ${
                    inSale ? "border-brand ring-2 ring-brand/20" : "border-ink/10 hover:border-brand"
                  }`}
                >
                  <span className="relative block aspect-square bg-ink/[0.04]">
                    {p.image && <Image src={p.image.src} alt="" fill sizes="160px" className="object-cover" />}
                    {inSale > 0 && (
                      <span className="absolute right-2 top-2 grid h-7 min-w-7 place-items-center rounded-full bg-brand px-1.5 text-xs font-bold text-paper">{inSale}</span>
                    )}
                  </span>
                  <span className="flex flex-1 flex-col p-2.5">
                    <span className="line-clamp-2 text-sm font-semibold leading-snug">{p.name}</span>
                    <span className="text-xs text-ink/50">{p.sizes?.length ? `Sizes: ${p.sizes.join(", ")}` : p.size}</span>
                    <span className="mt-auto pt-1.5 text-sm font-bold tabular-nums">{formatNaira(p.price)}</span>
                  </span>
                </button>
              );
            })}
          </div>
          )}
        </section>

        {/* Current sale */}
        <section className="flex flex-col rounded-2xl border border-ink/10 bg-paper xl:sticky xl:top-6">
          <div className="flex items-center justify-between border-b border-ink/10 px-5 py-4">
            <h2 className="font-display text-lg font-semibold">Current sale</h2>
            {lines.length > 0 && (
              <button type="button" onClick={reset} className="cursor-pointer text-xs font-semibold text-red-700 hover:underline">
                Clear
              </button>
            )}
          </div>

          <ul className="max-h-[22rem] divide-y divide-ink/10 overflow-y-auto px-5">
            {lines.length === 0 && <li className="py-10 text-center text-sm text-ink/50">Tap a product to add it.</li>}
            {lines.map((l) => (
              <li key={l.uid} className="py-3">
                <div className="flex items-start justify-between gap-2">
                  <p className="text-sm font-semibold leading-snug">
                    {l.product.name}
                    {l.custom && <span className="ml-1.5 rounded bg-ink/[0.06] px-1.5 py-0.5 text-[10px] font-semibold text-ink/60">Service</span>}
                    {l.custom && <span className="block text-xs font-normal text-ink/50">{formatNaira(l.product.price)} each</span>}
                  </p>
                  <button type="button" onClick={() => removeLine(l.uid)} aria-label={`Remove ${l.product.name}`} className="cursor-pointer px-1 text-lg leading-none text-ink/40 hover:text-red-600">
                    ×
                  </button>
                </div>
                {(l.product.sizes?.length ?? 0) > 0 && (
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    {l.product.sizes!.map((s) => (
                      <button
                        key={s}
                        type="button"
                        onClick={() => update(l.uid, { size: s })}
                        className={`min-w-9 cursor-pointer rounded-lg border px-2 py-1 text-xs font-semibold ${
                          l.size === s ? "border-brand bg-brand text-paper" : "border-ink/15 hover:border-brand"
                        }`}
                      >
                        {s}
                      </button>
                    ))}
                    {!l.size && <span className="self-center text-xs font-semibold text-amber-700">Pick size</span>}
                  </div>
                )}
                <div className="mt-2 flex items-center justify-between">
                  <div className="flex items-center rounded-full border border-ink/15">
                    <button type="button" onClick={() => (l.qty > 1 ? update(l.uid, { qty: l.qty - 1 }) : removeLine(l.uid))} aria-label="One less" className="grid h-8 w-8 cursor-pointer place-items-center text-lg">
                      −
                    </button>
                    <input
                      value={l.qty}
                      onChange={(e) => {
                        const n = parseInt(e.target.value.replace(/\D/g, ""), 10);
                        update(l.uid, { qty: Number.isFinite(n) ? Math.min(Math.max(n, 1), 999) : 1 });
                      }}
                      inputMode="numeric"
                      aria-label="Quantity"
                      className="w-10 bg-transparent text-center text-sm font-semibold tabular-nums outline-none"
                    />
                    <button type="button" onClick={() => update(l.uid, { qty: Math.min(l.qty + 1, 999) })} aria-label="One more" className="grid h-8 w-8 cursor-pointer place-items-center text-lg">
                      +
                    </button>
                  </div>
                  <p className="text-sm font-semibold tabular-nums">{formatNaira(l.product.price * l.qty)}</p>
                </div>
              </li>
            ))}
          </ul>

          <div className="flex flex-col gap-4 border-t border-ink/10 px-5 py-4">
            <div>
              <CouponField
                applied={coupon}
                onApply={(c) => {
                  setCoupon(c);
                  setCouponNote("");
                }}
                check={(code) => checkCoupon(code, "pos", { amount: productsTotal, services: servicesTotal, phone })}
              />
              {couponNote && <p className="mt-1.5 text-xs text-ink/55">{couponNote}</p>}
              {discount > 0 && (
                <div className="mt-2 flex justify-between text-sm">
                  <span className="text-ink/60">Subtotal {formatNaira(subtotal)}</span>
                  <span className="font-semibold tabular-nums text-emerald-700">−{formatNaira(discount)}</span>
                </div>
              )}
            </div>

            <div className="flex items-baseline justify-between">
              <span className="text-sm text-ink/60">
                Total · {count} item{count === 1 ? "" : "s"}
              </span>
              <span className="font-display text-2xl font-bold tabular-nums">{formatNaira(total)}</span>
            </div>

            <div>
              <p className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-ink/55">Paid by</p>
              <div className="grid grid-cols-3 gap-2">
                {POS_PAYMENTS.map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setPayment(m.id)}
                    className={`cursor-pointer rounded-xl border-2 px-2 py-2.5 text-xs font-semibold transition-colors ${
                      payment === m.id ? "border-brand bg-brand text-paper" : "border-ink/15 hover:border-brand"
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
            </div>

            <label className="block">
              <span className="mb-1.5 block text-xs font-semibold uppercase tracking-wide text-ink/55">Outlet</span>
              <select value={outlet} onChange={(e) => setOutlet(e.target.value)} className={`${inputClass} cursor-pointer`}>
                {BRANCHES.map((b) => (
                  <option key={b.id} value={b.name}>
                    {b.name}
                  </option>
                ))}
              </select>
            </label>

            <details className="rounded-xl border border-ink/10 px-3 py-2">
              <summary className="cursor-pointer text-sm font-semibold text-ink/75">Customer details (optional)</summary>
              <div className="mt-3 flex flex-col gap-2 pb-1">
                <input value={customer} onChange={(e) => setCustomer(e.target.value)} placeholder="Customer name" maxLength={120} className={inputClass} />
                <input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="Phone number" type="tel" maxLength={40} className={inputClass} />
                <input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Note" maxLength={300} className={inputClass} />
              </div>
            </details>

            {error && (
              <p role="alert" className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700">
                {error}
              </p>
            )}

            <button type="button" disabled={busy || !lines.length} onClick={() => void complete()} className={`${btn.primary} w-full py-3.5 text-base disabled:cursor-not-allowed disabled:opacity-50`}>
              {busy ? <Busy text="Saving sale" /> : `Complete sale · ${formatNaira(total)}`}
            </button>
          </div>
        </section>
      </div>

      {receipt && <ReceiptModal receipt={receipt} onClose={() => setReceipt(null)} />}
    </div>
  );
}

function ReceiptModal({ receipt: r, onClose }: { receipt: Receipt; onClose: () => void }) {
  return (
    <div className="fixed inset-0 z-[90] flex items-start justify-center overflow-y-auto bg-ink/40 p-4 print:static print:bg-transparent" role="dialog" aria-modal="true" aria-label="Sale complete">
      {/* Print only the receipt */}
      <style>{`@media print { body * { visibility: hidden !important; } #pos-receipt, #pos-receipt * { visibility: visible !important; } #pos-receipt { position: absolute; left: 0; top: 0; width: 80mm; } }`}</style>
      <div id="pos-receipt" className="my-auto w-full max-w-sm rounded-2xl bg-paper p-6 shadow-2xl print:max-w-none print:shadow-none">
        <p className="text-center text-xs font-semibold uppercase tracking-wider text-emerald-700 print:hidden">Sale saved ✓</p>
        <p className="mt-1 text-center font-display text-lg font-bold">Spinning Top</p>
        <p className="text-center text-xs text-ink/55">
          {r.outlet} · {r.at.toLocaleString("en-NG", { timeZone: "Africa/Lagos", dateStyle: "medium", timeStyle: "short" })}
        </p>
        <p className="mt-1 text-center text-sm font-semibold">Receipt {r.id}</p>
        {r.customer && <p className="text-center text-xs text-ink/60">Customer: {r.customer}</p>}
        <ul className="mt-4 divide-y divide-dashed divide-ink/15 border-y border-dashed border-ink/20 text-sm">
          {r.lines.map((l) => (
            <li key={l.uid} className="flex justify-between gap-3 py-2">
              <span>
                {l.qty} × {l.product.name}
                {l.size && ` (${l.size})`}
              </span>
              <span className="tabular-nums">{formatNaira(l.product.price * l.qty)}</span>
            </li>
          ))}
        </ul>
        {r.discount > 0 && (
          <>
            <div className="mt-3 flex justify-between text-sm">
              <span>Subtotal</span>
              <span className="tabular-nums">{formatNaira(r.subtotal)}</span>
            </div>
            <div className="mt-1 flex justify-between text-sm">
              <span>Coupon {r.coupon}</span>
              <span className="tabular-nums">−{formatNaira(r.discount)}</span>
            </div>
          </>
        )}
        <div className="mt-3 flex justify-between font-bold">
          <span>Total</span>
          <span className="tabular-nums">{formatNaira(r.total)}</span>
        </div>
        <p className="mt-1 text-right text-xs text-ink/60">Paid by {paymentLabel(r.payment)}</p>
        <p className="mt-4 text-center text-xs text-ink/50">Thank you for shopping with us.</p>
        <div className="mt-5 flex gap-2 print:hidden">
          <a href={`/print/order/?id=${encodeURIComponent(r.id)}&doc=receipt&paper=80mm&print=1`} target="_blank" rel="noopener" className={`${btn.secondary} flex-1`}>
            Print receipt
          </a>
          <a href={`/print/order/?id=${encodeURIComponent(r.id)}&doc=invoice&paper=a4`} target="_blank" rel="noopener" className={`${btn.secondary} flex-1`}>
            A4 invoice
          </a>
          <button type="button" onClick={onClose} className={`${btn.primary} flex-1`}>
            New sale
          </button>
        </div>
      </div>
    </div>
  );
}
