"use client";

import { db, supabaseReady } from "./supabase";

/* Admin email alerts (supabase/admin-alerts.sql): morning summary at 8am and
   reminders for orders / bookings nobody has started. Saved in site_settings "alerts". */

export type AlertSettings = {
  /** Daily summary email at 8:00am Lagos time. */
  summary: boolean;
  /** Reminder email for orders / bookings still waiting after `remindHours`. */
  reminders: boolean;
  remindHours: number;
};

export const ALERT_DEFAULTS: AlertSettings = { summary: true, reminders: true, remindHours: 2 };

export async function getAlertSettings(): Promise<AlertSettings> {
  if (!supabaseReady()) return ALERT_DEFAULTS;
  const { data, error } = await db().from("site_settings").select("value").eq("key", "alerts").maybeSingle();
  if (error) throw new Error(error.message);
  return { ...ALERT_DEFAULTS, ...((data?.value as Partial<AlertSettings> | undefined) ?? {}) };
}

export async function saveAlertSettings(patch: Partial<AlertSettings>): Promise<AlertSettings> {
  if (!supabaseReady()) throw new Error("Supabase isn't configured for this site.");
  const next = { ...(await getAlertSettings()), ...patch };
  const { error } = await db().from("site_settings").upsert({ key: "alerts", value: next });
  if (error) throw new Error(/row-level security|permission/i.test(error.message) ? "Your role can't change settings." : error.message);
  return next;
}

/** Sends yesterday's summary right now (to check the emails arrive). */
export async function sendSummaryNow(): Promise<string> {
  if (!supabaseReady()) throw new Error("Supabase isn't configured for this site.");
  const { data, error } = await db().rpc("send_admin_summary_now");
  if (error) {
    if (/send_admin_summary_now|schema cache|does not exist/i.test(error.message)) throw new Error("Run supabase/admin-alerts.sql in Supabase first.");
    throw new Error(/settings/i.test(error.message) ? "Your role can't change settings." : error.message);
  }
  return String(data ?? "Sent.");
}
