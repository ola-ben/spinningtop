"use client";

import { db, supabaseReady } from "./supabase";

/* Point of sale (supabase/pos.sql): front desk sales saved as paid "Walk-in" orders. */

export type PosPayment = "cash" | "transfer" | "card";
export const POS_PAYMENTS: { id: PosPayment; label: string }[] = [
  { id: "cash", label: "Cash" },
  { id: "transfer", label: "Bank transfer" },
  { id: "card", label: "Card (POS machine)" },
];

export const paymentLabel = (m: string) =>
  ({ cash: "Cash", transfer: "Bank transfer", card: "Card (POS)", paystack: "Paystack (online)", pay_on_collection: "Pay on collection" })[m] ?? m;

/** A shop product, a service from the price list, or a line typed in at the front desk. */
export type PosLine =
  | { productId: string; qty: number; size?: string }
  | { serviceId: string; qty: number }
  | { customName: string; customPrice: number; qty: number };

export async function recordPosSale(s: {
  lines: PosLine[];
  payment: PosPayment;
  outlet: string;
  customerName: string;
  phone: string;
  note: string;
  /** Coupon code (optional), checked and applied by the database. */
  coupon?: string;
}): Promise<{ id?: string; error?: string }> {
  if (!supabaseReady()) return { error: "Not connected." };
  const coupon = (s.coupon ?? "").trim();
  const { data, error } = await db().rpc(coupon ? "admin_pos_sale_coupon" : "admin_pos_sale", {
    p_items: s.lines.map((l) =>
      "serviceId" in l
        ? { service_id: l.serviceId, qty: l.qty }
        : "customName" in l
        ? { custom_name: l.customName, custom_price: l.customPrice, qty: l.qty }
        : { product_id: l.productId, qty: l.qty, ...(l.size ? { size: l.size } : {}) },
    ),
    p_payment_method: s.payment,
    p_outlet: s.outlet,
    p_customer_name: s.customerName,
    p_phone: s.phone,
    p_note: s.note,
    ...(coupon ? { p_coupon: coupon } : {}),
  });
  if (error)
    return {
      error: /admin_pos_sale_coupon/i.test(error.message)
        ? "Coupons aren't set up yet — run supabase/coupons.sql in Supabase."
        : /admin_pos_sale|schema cache|does not exist/i.test(error.message)
        ? "The till isn't set up yet — run supabase/pos.sql in Supabase."
        : error.message,
    };
  return { id: data as string };
}
