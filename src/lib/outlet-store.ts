"use client";

import { useSyncExternalStore } from "react";
import { BRANCHES } from "./site";

/* Which outlet the customer is shopping from (Oluyole or Dominion University).
   Picked in the shop header or at checkout; delivery fees follow it.
   Remembered in this browser. Values are outlet names, as saved on orders. */

const KEY = "st_outlet";
export const OUTLETS = BRANCHES.map((b) => b.name);
const DEFAULT = OUTLETS[0];
const listeners = new Set<() => void>();

function read(): string {
  try {
    const v = localStorage.getItem(KEY);
    return v && OUTLETS.includes(v) ? v : DEFAULT;
  } catch {
    return DEFAULT;
  }
}

function subscribe(l: () => void) {
  listeners.add(l);
  const onStorage = (e: StorageEvent) => e.key === KEY && l();
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(l);
    window.removeEventListener("storage", onStorage);
  };
}

export function useOutlet(): string {
  return useSyncExternalStore(subscribe, read, () => DEFAULT);
}

export function setOutlet(name: string) {
  if (!OUTLETS.includes(name)) return;
  try {
    localStorage.setItem(KEY, name);
  } catch {
    /* storage blocked — still works for this page */
  }
  listeners.forEach((l) => l());
}
