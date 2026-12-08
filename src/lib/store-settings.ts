"use client";

import { useEffect, useSyncExternalStore } from "react";
import { db, supabaseReady } from "./supabase";

/* Store switches on Admin → Settings (site_settings key "store", supabase/store-settings.sql).
   Read live in the browser, so flipping a switch changes the website straight away —
   no new upload. Until the setting has loaded (or if Supabase can't be reached),
   DEFAULTS are used. */

export type StoreSettings = {
  /** Paystack at checkout. Off = customers pay at pickup / on delivery. */
  onlinePayment: boolean;
  /** "Order on WhatsApp" button in the cart. */
  whatsappCart: boolean;
  /** ♡ save-for-later on products, and the Wishlist pages and links. */
  wishlist: boolean;
  /** Whole website shows "We'll be back soon" (the admin keeps working). */
  maintenance: boolean;
  /** /academy shows the courses from Admin → Academy. Off = "Coming soon". */
  academy: boolean;
};

export const STORE_DEFAULTS: StoreSettings = { onlinePayment: true, whatsappCart: true, wishlist: true, maintenance: false, academy: false };

let current: StoreSettings | null = null;
let loading: Promise<void> | null = null;
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());
const subscribe = (cb: () => void) => {
  listeners.add(cb);
  return () => {
    listeners.delete(cb);
  };
};

async function fetchStore(): Promise<StoreSettings> {
  if (!supabaseReady()) return STORE_DEFAULTS;
  const { data, error } = await db().from("site_settings").select("value").eq("key", "store").maybeSingle();
  if (error) throw new Error(error.message);
  return { ...STORE_DEFAULTS, ...((data?.value as Partial<StoreSettings> | undefined) ?? {}) };
}

function load() {
  loading ??= fetchStore()
    .then((s) => {
      current = s;
      emit();
    })
    .catch(() => {
      loading = null; // try again on the next page
    });
}

/** The store switches. `loaded` is false until Supabase has answered. */
export function useStoreSettings(): StoreSettings & { loaded: boolean } {
  useEffect(load, []);
  const s = useSyncExternalStore(
    subscribe,
    () => current,
    () => null,
  );
  return { ...(s ?? STORE_DEFAULTS), loaded: s !== null };
}

/** Admin: saves one switch (needs the settings.manage permission). */
export async function setStoreSetting<K extends keyof StoreSettings>(key: K, value: StoreSettings[K]): Promise<void> {
  if (!supabaseReady()) throw new Error("Supabase isn't configured for this site.");
  // Re-read first so two people changing different switches don't undo each other.
  const latest = await fetchStore().catch(() => current ?? STORE_DEFAULTS);
  const next = { ...latest, [key]: value };
  const { error } = await db().from("site_settings").upsert({ key: "store", value: next });
  if (error) throw new Error(/row-level security|permission/i.test(error.message) ? "Your role can't change store settings." : error.message);
  current = next;
  emit();
}
