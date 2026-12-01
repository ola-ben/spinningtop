"use client";

import { useCallback, useMemo, useSyncExternalStore } from "react";
import { db } from "./supabase";

/* Which orders / bookings have been opened (clicked) in /admin — shared by the
   whole team on every device (supabase/opened.sql: opened_at / opened_by).
   A click shows as opened straight away; the list reloads from Supabase after.
   (admin-seen.ts is different: it tracks when a whole list was last viewed, for badges.) */

export type OpenedKind = "orders" | "bookings";
type Item = { id: string; openedAt: string | null };

// Clicked here but not yet confirmed by a reload (so the row changes instantly).
const pending: Record<OpenedKind, Set<string>> = { orders: new Set(), bookings: new Set() };
const undone: Record<OpenedKind, Set<string>> = { orders: new Set(), bookings: new Set() };
let version = 0;
const listeners = new Set<() => void>();
const bump = () => {
  version++;
  listeners.forEach((l) => l());
};
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
};

const friendly = (m: string) =>
  /admin_mark_|opened_at|schema cache|does not exist/i.test(m) ? "Run supabase/opened.sql in Supabase so “opened” is shared by the team." : m;

export function useOpened(kind: OpenedKind, items: Item[], reload: () => unknown, onError?: (message: string) => void) {
  const v = useSyncExternalStore(subscribe, () => version, () => 0);

  const opened = useMemo(() => {
    void v;
    const set = new Set<string>();
    for (const i of items) if ((i.openedAt || pending[kind].has(i.id)) && !undone[kind].has(i.id)) set.add(i.id);
    return set;
  }, [items, kind, v]);

  const markOpened = useCallback(
    async (ids: string | string[]) => {
      const list = (Array.isArray(ids) ? ids : [ids]).filter((id) => !opened.has(id));
      if (!list.length) return;
      list.forEach((id) => {
        pending[kind].add(id);
        undone[kind].delete(id);
      });
      bump();
      const { error } = await db().rpc("admin_mark_opened", { p_kind: kind, p_ids: list });
      if (error) {
        list.forEach((id) => pending[kind].delete(id));
        bump();
        onError?.(friendly(error.message));
        return;
      }
      await reload();
      list.forEach((id) => pending[kind].delete(id));
      bump();
    },
    [kind, opened, reload, onError],
  );

  const markUnopened = useCallback(
    async (id: string) => {
      undone[kind].add(id);
      pending[kind].delete(id);
      bump();
      const { error } = await db().rpc("admin_mark_unopened", { p_kind: kind, p_id: id });
      if (error) onError?.(friendly(error.message));
      await reload();
      undone[kind].delete(id);
      bump();
    },
    [kind, reload, onError],
  );

  return { opened, markOpened, markUnopened };
}

export type OpenedFilter = "All" | "Not opened" | "Opened";
export const OPENED_FILTERS: OpenedFilter[] = ["All", "Not opened", "Opened"];
