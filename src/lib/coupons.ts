"use client";

import { db, supabaseReady } from "./supabase";

/* Coupons (supabase/coupons.sql). The admin creates them and switches them on/off
   on Admin → Coupons — changes show on the live site straight away. A coupon takes
   money off products and/or services, never the delivery fee. The real discount is
   always worked out by the database when the order is placed. */

export type CouponKind = "percent" | "fixed";
export type CouponScope = "products" | "services" | "both";

export type Coupon = {
  id: string;
  code: string;
  description: string;
  kind: CouponKind;
  amount: number;
  appliesTo: CouponScope;
  minOrder: number;
  startsOn: string | null; // YYYY-MM-DD
  endsOn: string | null;
  maxUses: number | null;
  oncePerCustomer: boolean;
  active: boolean;
  uses: number;
  discountGiven: number;
  createdAt: string;
};

export const SCOPE_LABELS: Record<CouponScope, string> = {
  products: "Shop products",
  services: "Services",
  both: "Products & services",
};

export const couponValue = (c: Pick<Coupon, "kind" | "amount">) =>
  c.kind === "percent" ? `${c.amount}% off` : `₦${c.amount.toLocaleString("en-NG")} off`;

export const normalizeCode = (code: string) => code.trim().toUpperCase().replace(/\s+/g, "");

const SETUP = "Coupons aren't set up yet — run supabase/coupons.sql in Supabase.";
const friendly = (m: string) => (/coupon|schema cache|does not exist/i.test(m) && /function|relation|column|schema/i.test(m) ? SETUP : m);

type Row = {
  id: string;
  code: string;
  description: string;
  kind: CouponKind;
  amount: number;
  applies_to: CouponScope;
  min_order: number;
  starts_on: string | null;
  ends_on: string | null;
  max_uses: number | null;
  once_per_customer: boolean;
  active: boolean;
  uses: number;
  discount_given: number;
  created_at: string;
};

export async function listCoupons(): Promise<Coupon[]> {
  if (!supabaseReady()) return [];
  const { data, error } = await db().rpc("admin_coupons");
  if (error) throw new Error(friendly(error.message));
  return ((data as Row[]) ?? []).map((r) => ({
    id: r.id,
    code: r.code,
    description: r.description,
    kind: r.kind,
    amount: r.amount,
    appliesTo: r.applies_to,
    minOrder: r.min_order,
    startsOn: r.starts_on,
    endsOn: r.ends_on,
    maxUses: r.max_uses,
    oncePerCustomer: r.once_per_customer,
    active: r.active,
    uses: r.uses ?? 0,
    discountGiven: r.discount_given ?? 0,
    createdAt: r.created_at,
  }));
}

export type CouponInput = Omit<Coupon, "id" | "uses" | "discountGiven" | "createdAt">;

/** Creates (no id) or updates a coupon. Returns an error message or null. */
export async function saveCoupon(c: CouponInput, id?: string): Promise<string | null> {
  const row = {
    code: normalizeCode(c.code),
    description: c.description.trim(),
    kind: c.kind,
    amount: c.amount,
    applies_to: c.appliesTo,
    min_order: c.minOrder,
    starts_on: c.startsOn || null,
    ends_on: c.endsOn || null,
    max_uses: c.maxUses,
    once_per_customer: c.oncePerCustomer,
    active: c.active,
  };
  const { error } = id ? await db().from("coupons").update(row).eq("id", id) : await db().from("coupons").insert(row);
  if (!error) return null;
  if (/duplicate|unique/i.test(error.message)) return `There's already a coupon called ${row.code}.`;
  if (/coupons_code_check|check constraint.*code/i.test(error.message)) return "Use 3–30 letters, numbers, - or _ for the code.";
  return friendly(error.message);
}

export async function setCouponActive(id: string, active: boolean): Promise<string | null> {
  const { error } = await db().from("coupons").update({ active }).eq("id", id);
  return error ? friendly(error.message) : null;
}

export async function deleteCoupon(id: string): Promise<string | null> {
  const { error } = await db().from("coupons").delete().eq("id", id);
  return error ? friendly(error.message) : null;
}

/* ── Customers / front desk: check a code before placing the order ── */

export type CouponCheck = { ok: true; code: string; discount: number; label: string } | { ok: false; message: string };

export async function checkCoupon(
  code: string,
  scope: "shop" | "booking" | "pos",
  /** amount: products total (shop / pos); services: services total (pos only). */
  opts: { amount?: number; services?: number; email?: string; phone?: string } = {},
): Promise<CouponCheck> {
  if (!supabaseReady()) return { ok: false, message: "Coupons aren't available right now." };
  const { data, error } = await db().rpc("check_coupon", {
    p_code: normalizeCode(code),
    p_scope: scope,
    p_amount: opts.amount ?? 0,
    p_email: opts.email ?? "",
    p_phone: opts.phone ?? "",
    p_services: opts.services ?? 0,
  });
  if (error) return { ok: false, message: /check_coupon/i.test(error.message) ? "Coupons aren't available right now." : error.message };
  const r = data as { ok: boolean; message?: string; code?: string; discount?: number; label?: string };
  return r.ok ? { ok: true, code: r.code ?? normalizeCode(code), discount: r.discount ?? 0, label: r.label ?? "" } : { ok: false, message: r.message ?? "That coupon code isn't valid." };
}
