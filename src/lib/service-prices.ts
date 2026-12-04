"use client";

import { useCallback, useEffect, useState } from "react";
import { parseCsv } from "./csv";
import { db, supabaseReady } from "./supabase";

/* Service price list (supabase/pos.sql → service_prices): fixed-price services the
   front desk sells in the till, e.g. "2 pieces Suit — Complete Service, Coloured" ₦3,000. */

export type ServicePrice = {
  id: string;
  name: string;
  description: string;
  category: string;
  price: number;
  active: boolean;
  createdAt: string;
  updatedAt: string;
};

type Row = { id: string; name: string; description: string; category: string; price: number; active: boolean; created_at: string; updated_at: string };
const toItem = (r: Row): ServicePrice => ({
  id: r.id,
  name: r.name,
  description: r.description,
  category: r.category,
  price: r.price,
  active: r.active,
  createdAt: r.created_at,
  updatedAt: r.updated_at,
});

const friendly = (m: string) =>
  /service_prices/.test(m) && /does not exist|schema cache/i.test(m)
    ? "The price list isn't set up yet — run supabase/pos.sql in Supabase."
    : /row-level security|permission denied/i.test(m)
      ? "Not allowed — your role can't change the price list."
      : m;

export function useServicePrices() {
  const [state, setState] = useState<{ items: ServicePrice[]; loading: boolean; error: string }>({ items: [], loading: true, error: "" });
  const reload = useCallback(async () => {
    if (!supabaseReady()) return setState({ items: [], loading: false, error: "" });
    const { data, error } = await db().from("service_prices").select("*").order("category").order("sort_order").order("name");
    setState({ items: error ? [] : (data as Row[]).map(toItem), loading: false, error: error ? friendly(error.message) : "" });
  }, []);
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- initial load from Supabase
    void reload();
  }, [reload]);
  return { ...state, reload };
}

export type ServiceInput = { name: string; description: string; category: string; price: number; active?: boolean };

function clean(i: ServiceInput): ServiceInput | string {
  const name = i.name.trim().slice(0, 120);
  if (!name) return "Enter the service name.";
  if (!Number.isFinite(i.price) || i.price < 0) return `Enter a valid price for ${name}.`;
  return { name, description: i.description.trim().slice(0, 300), category: i.category.trim().slice(0, 60), price: Math.round(i.price), ...(i.active === undefined ? {} : { active: i.active }) };
}

export async function saveService(input: ServiceInput, id?: string): Promise<string | null> {
  const row = clean(input);
  if (typeof row === "string") return row;
  const { data, error } = id
    ? await db().from("service_prices").update(row).eq("id", id).select("id")
    : await db().from("service_prices").insert(row).select("id");
  if (error) return friendly(error.message);
  return data?.length ? null : "Not allowed — your role can't change the price list.";
}

export async function setServiceActive(id: string, active: boolean) {
  const { error } = await db().from("service_prices").update({ active }).eq("id", id);
  return error ? friendly(error.message) : null;
}

export async function deleteServices(ids: string[]): Promise<string | null> {
  const { data, error } = await db().from("service_prices").delete().in("id", ids).select("id");
  if (error) return friendly(error.message);
  return data?.length ? null : "Not allowed — your role can't change the price list.";
}

/** Price from a CSV cell: "₦3,000", "3000", "3,200.00" → 3000 / 3200. */
const toPrice = (s: string) => Math.round(Number(s.replace(/[^0-9.]/g, "")));

/**
 * Bulk upload from a CSV (e.g. exported from another system). Columns are matched by
 * header name: Name (required), Price / Unit Price (required), Description, Category / Type.
 * Rows whose name + description already exist get their price updated; others are added.
 */
export async function bulkUploadServices(
  text: string,
  existing: ServicePrice[],
): Promise<{ added: number; updated: number; skipped: number; error?: string }> {
  const rows = parseCsv(text);
  if (rows.length < 2) return { added: 0, updated: 0, skipped: 0, error: "The file is empty." };
  const head = rows[0].map((h) => h.trim().toLowerCase());
  const col = (...names: string[]) => head.findIndex((h) => names.some((n) => h === n || h.includes(n)));
  const iName = col("name", "service", "item");
  const iPrice = col("unit price", "price", "amount", "rate");
  const iDesc = col("description", "details");
  const iCat = col("category", "group", "type");
  if (iName < 0 || iPrice < 0) return { added: 0, updated: 0, skipped: 0, error: "The file needs a “Name” column and a “Price” column." };

  const key = (n: string, d: string) => `${n.trim().toLowerCase()}|${d.trim().toLowerCase()}`;
  const byKey = new Map(existing.map((e) => [key(e.name, e.description), e]));
  const inserts: ServiceInput[] = [];
  const updates: { id: string; row: ServiceInput }[] = [];
  let skipped = 0;
  for (const r of rows.slice(1)) {
    const name = (r[iName] ?? "").trim();
    const price = toPrice(r[iPrice] ?? "");
    const description = iDesc >= 0 ? (r[iDesc] ?? "").trim() : "";
    const categoryRaw = iCat >= 0 ? (r[iCat] ?? "").trim() : "";
    const category = /^(service|product|item)s?$/i.test(categoryRaw) ? "" : categoryRaw;
    if (!name || !Number.isFinite(price)) {
      skipped++;
      continue;
    }
    const row = clean({ name, description, category, price });
    if (typeof row === "string") {
      skipped++;
      continue;
    }
    const hit = byKey.get(key(name, description));
    if (hit) updates.push({ id: hit.id, row });
    else inserts.push(row);
  }

  for (let i = 0; i < inserts.length; i += 200) {
    const { error } = await db().from("service_prices").insert(inserts.slice(i, i + 200));
    if (error) return { added: i, updated: 0, skipped, error: friendly(error.message) };
  }
  for (const u of updates) {
    const { error } = await db().from("service_prices").update(u.row).eq("id", u.id);
    if (error) return { added: inserts.length, updated: 0, skipped, error: friendly(error.message) };
  }
  return { added: inserts.length, updated: updates.length, skipped };
}
