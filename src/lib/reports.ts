"use client";

import { db, supabaseReady } from "./supabase";

/* Sales reports for Admin → Reports. Orders are loaded for the chosen period and
   added up in the browser. "Sales" = paid orders that weren't cancelled.
   Online = website orders; Walk-in = Point of sale (front desk). Days are Lagos time. */

export type ReportOrder = {
  id: string;
  createdAt: string;
  day: string; // YYYY-MM-DD (Lagos)
  channel: string; // Website | Walk-in | WhatsApp | Phone
  status: string;
  paid: boolean;
  paymentMethod: string;
  fulfilment: string;
  outlet: string;
  customerName: string;
  phone: string;
  email: string;
  subtotal: number;
  deliveryFee: number;
  /** Coupon discount (never on delivery). */
  discount: number;
  couponCode: string;
  total: number;
  items: { productId: string | null; name: string; qty: number; unitPrice: number }[];
};

export type Period = { key: string; label: string; from: Date; to: Date; days: string[] };

const LAGOS_OFFSET_MS = 60 * 60 * 1000; // UTC+1, no daylight saving
export const lagosDay = (d: Date | string) =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Lagos" }).format(typeof d === "string" ? new Date(d) : d);

/** Midnight (Lagos) of the given YYYY-MM-DD, as a real instant. */
const dayStart = (ymd: string) => {
  const [y, m, d] = ymd.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d) - LAGOS_OFFSET_MS);
};
const addDays = (ymd: string, n: number) => {
  const [y, m, d] = ymd.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
};
const daysBetween = (fromYmd: string, toYmdExclusive: string) => {
  const out: string[] = [];
  for (let d = fromYmd; d < toYmdExclusive; d = addDays(d, 1)) out.push(d);
  return out;
};

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];

/** Choices for the period picker: last 7 days, last 30 days, then the last 12 months. */
export function periodOptions(now = new Date()): { key: string; label: string }[] {
  const today = lagosDay(now);
  const [y, m] = today.split("-").map(Number);
  const months = Array.from({ length: 12 }, (_, i) => {
    const d = new Date(Date.UTC(y, m - 1 - i, 1));
    const key = d.toISOString().slice(0, 7);
    return { key, label: `${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}${i === 0 ? " (this month)" : ""}` };
  });
  return [{ key: "7d", label: "Last 7 days" }, { key: "30d", label: "Last 30 days" }, ...months];
}

export function periodFor(key: string, now = new Date()): Period {
  const today = lagosDay(now);
  const label = periodOptions(now).find((p) => p.key === key)?.label ?? key;
  if (key === "7d" || key === "30d") {
    const n = key === "7d" ? 7 : 30;
    const fromYmd = addDays(today, -(n - 1));
    const toYmd = addDays(today, 1);
    return { key, label, from: dayStart(fromYmd), to: dayStart(toYmd), days: daysBetween(fromYmd, toYmd) };
  }
  const [y, m] = key.split("-").map(Number);
  const fromYmd = `${key}-01`;
  const next = new Date(Date.UTC(y, m, 1)).toISOString().slice(0, 10);
  // This month: only show days up to today.
  const lastShown = next > addDays(today, 1) ? addDays(today, 1) : next;
  return { key, label, from: dayStart(fromYmd), to: dayStart(next), days: daysBetween(fromYmd, lastShown) };
}

type Row = {
  id: string;
  created_at: string;
  channel: string;
  status: string;
  payment_status: string;
  payment_method: string;
  fulfilment: string;
  outlet: string;
  customer_name: string;
  phone: string;
  email: string;
  subtotal: number;
  delivery_fee: number | null;
  discount?: number | null;
  coupon_code?: string | null;
  order_items: { product_id: string | null; name: string; qty: number; unit_price: number }[];
};

export async function loadReportOrders(p: Period): Promise<ReportOrder[]> {
  if (!supabaseReady()) return [];
  const { data, error } = await db()
    .from("orders")
    .select(
      // "*" so it keeps working before coupons.sql adds discount / coupon_code.
      "*, order_items(product_id, name, qty, unit_price)",
    )
    .gte("created_at", p.from.toISOString())
    .lt("created_at", p.to.toISOString())
    .order("created_at", { ascending: true })
    .limit(10000);
  if (error) throw new Error(error.message);
  return (data as Row[]).map((r) => ({
    id: r.id,
    createdAt: r.created_at,
    day: lagosDay(r.created_at),
    channel: r.channel,
    status: r.status,
    paid: r.payment_status === "paid",
    paymentMethod: r.payment_method,
    fulfilment: r.fulfilment,
    outlet: r.outlet,
    customerName: r.customer_name,
    phone: r.phone,
    email: r.email,
    subtotal: r.subtotal,
    deliveryFee: r.delivery_fee ?? 0,
    discount: r.discount ?? 0,
    couponCode: r.coupon_code ?? "",
    total: r.subtotal - (r.discount ?? 0) + (r.delivery_fee ?? 0),
    items: (r.order_items ?? []).map((i) => ({ productId: i.product_id, name: i.name, qty: i.qty, unitPrice: i.unit_price })),
  }));
}

/** Counted as a sale: paid and not cancelled. */
export const isSale = (o: ReportOrder) => o.paid && o.status !== "Cancelled";
export const isOffline = (o: ReportOrder) => o.channel !== "Website";

/** Totals for a period: overall, online vs walk-in, per day, products and payment methods. */
export function summarize(orders: ReportOrder[], period: Period) {
  const sales = orders.filter(isSale);
  const sum = (list: ReportOrder[]) => list.reduce((n, o) => n + o.total, 0);
  const online = sales.filter((o) => !isOffline(o));
  const offline = sales.filter(isOffline);
  const byDay = period.days.map((day) => {
    const d = sales.filter((o) => o.day === day);
    return { day, online: sum(d.filter((o) => !isOffline(o))), offline: sum(d.filter(isOffline)), total: sum(d), count: d.length };
  });
  const productMap = new Map<string, { name: string; qty: number; revenue: number }>();
  const methodMap = new Map<string, { count: number; amount: number }>();
  for (const o of sales) {
    for (const i of o.items) {
      const cur = productMap.get(i.name) ?? { name: i.name, qty: 0, revenue: 0 };
      cur.qty += i.qty;
      cur.revenue += i.qty * i.unitPrice;
      productMap.set(i.name, cur);
    }
    const m = methodMap.get(o.paymentMethod) ?? { count: 0, amount: 0 };
    m.count++;
    m.amount += o.total;
    methodMap.set(o.paymentMethod, m);
  }
  return {
    sales,
    total: sum(sales),
    onlineTotal: sum(online),
    offlineTotal: sum(offline),
    onlineCount: online.length,
    offlineCount: offline.length,
    average: sales.length ? Math.round(sum(sales) / sales.length) : 0,
    byDay,
    products: [...productMap.values()].sort((a, b) => b.revenue - a.revenue),
    methods: [...methodMap.entries()].sort((a, b) => b[1].amount - a[1].amount),
  };
}
