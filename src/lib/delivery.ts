"use client";

import { useCallback, useEffect, useState } from "react";
import { db, supabaseReady } from "./supabase";

/* Delivery areas and prices (supabase/delivery.sql).
   The team keeps a list of areas + delivery fees on Admin → Delivery; the fee is
   charged per area at checkout. No courier company is shown to customers.
   ("courier" is an internal database value — always "holt" — kept so the
   existing Supabase table and orders keep working without an SQL change.) */

type Courier = "holt";

/** outletPrices: fee per outlet name (supabase/delivery-outlets.sql). Empty = one fee (price) for every outlet. */
export type DeliveryZone = { id: string; courier: Courier; area: string; price: number; outletPrices: Record<string, number>; active: boolean; sortOrder: number };

type Row = { id: string; courier: Courier; area: string; price: number; outlet_prices?: Record<string, number> | null; active: boolean; sort_order: number };
const toZone = (r: Row): DeliveryZone => ({
  id: r.id,
  courier: r.courier,
  area: r.area,
  price: r.price,
  outletPrices: r.outlet_prices ?? {},
  active: r.active,
  sortOrder: r.sort_order,
});

/** Delivery fee to this area from the given outlet, or null if that outlet doesn't deliver there. */
export function feeFor(z: DeliveryZone, outlet: string): number | null {
  if (Object.keys(z.outletPrices).length === 0) return z.price;
  const v = z.outletPrices[outlet];
  return typeof v === "number" && Number.isFinite(v) ? v : null;
}

const friendly = (m: string) =>
  /outlet_prices/.test(m) ? "Per-outlet fees aren't set up yet — run supabase/delivery-outlets.sql in Supabase." :
  /delivery_zones/.test(m) && /does not exist|schema cache/i.test(m)
    ? "Delivery areas aren't set up yet — run supabase/delivery.sql in Supabase."
    : m;

async function fetchZones(): Promise<{ zones: DeliveryZone[]; error: string }> {
  if (!supabaseReady()) return { zones: [], error: "" };
  const { data, error } = await db().from("delivery_zones").select("*").order("sort_order").order("area");
  if (error) return { zones: [], error: friendly(error.message) };
  return { zones: (data as Row[]).map(toZone), error: "" };
}

/**
 * Delivery areas. Customers only get the active ones (Supabase rules);
 * team members who manage delivery get all of them.
 */
export function useDeliveryZones() {
  const [state, setState] = useState<{ zones: DeliveryZone[]; error: string; loading: boolean }>({ zones: [], error: "", loading: true });

  const reload = useCallback(async () => {
    const res = await fetchZones();
    setState({ ...res, loading: false });
  }, []);

  useEffect(() => {
    let active = true;
    void fetchZones().then((res) => {
      if (active) setState({ ...res, loading: false });
    });
    return () => {
      active = false;
    };
  }, []);

  return { ...state, reload };
}

/* ───────────────────────── admin ───────────────────────── */

/** Adds (no id) or updates an area. Returns an error message or null. */
export async function saveZone(z: {
  id?: string;
  area: string;
  price?: number;
  /** Fee per outlet name; leave an outlet out if it doesn't deliver to this area. */
  outletPrices?: Record<string, number>;
  active?: boolean;
  sortOrder?: number;
}): Promise<string | null> {
  const area = z.area.trim();
  if (area.length < 2) return "Enter the area name.";
  const prices = z.outletPrices ? Object.fromEntries(Object.entries(z.outletPrices).filter(([, v]) => Number.isFinite(v) && v >= 0).map(([k, v]) => [k, Math.round(v)])) : undefined;
  if (prices && Object.keys(prices).length === 0) return "Enter a delivery fee for at least one outlet.";
  // The single "price" column stays filled (first outlet's fee) for older parts of the system.
  const price = prices ? Object.values(prices)[0] : z.price;
  if (price === undefined || !Number.isFinite(price) || price < 0) return "Enter a price of ₦0 or more.";
  const row = {
    area,
    price: Math.round(price),
    ...(prices ? { outlet_prices: prices } : {}),
    ...(z.active === undefined ? {} : { active: z.active }),
  };
  const { data, error } = z.id
    ? await db().from("delivery_zones").update(row).eq("id", z.id).select("id")
    : await db()
        .from("delivery_zones")
        .insert({ courier: "holt", ...row, sort_order: z.sortOrder ?? 0 })
        .select("id");
  if (error) return /duplicate|unique/i.test(error.message) ? `"${area}" is already on the list.` : friendly(error.message);
  return data?.length ? null : "Not allowed — your role can't change delivery settings.";
}

export async function deleteZone(id: string): Promise<string | null> {
  const { data, error } = await db().from("delivery_zones").delete().eq("id", id).select("id");
  if (error) return friendly(error.message);
  return data?.length ? null : "Not allowed — your role can't change delivery settings.";
}
