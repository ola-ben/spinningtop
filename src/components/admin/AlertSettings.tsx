"use client";

import { useEffect, useState } from "react";
import Picker from "@/components/Picker";
import Busy from "@/components/Busy";
import { ALERT_DEFAULTS, getAlertSettings, saveAlertSettings, sendSummaryNow, type AlertSettings as Alerts } from "@/lib/admin-alerts";
import { toast } from "./Toast";
import { SettingRow, btn } from "./ui";

/** Admin → Settings: morning summary + reminder emails (supabase/admin-alerts.sql). */
export function AlertSettings() {
  const [s, setS] = useState<Alerts | null>(null);
  const [saving, setSaving] = useState(false);
  const [sending, setSending] = useState(false);

  useEffect(() => {
    let live = true;
    getAlertSettings()
      .then((v) => live && setS(v))
      .catch(() => live && setS(ALERT_DEFAULTS));
    return () => {
      live = false;
    };
  }, []);

  async function save(patch: Partial<Alerts>, msg: string) {
    if (!s) return;
    const prev = s;
    setS({ ...s, ...patch });
    setSaving(true);
    try {
      setS(await saveAlertSettings(patch));
      toast(msg, true, { kind: "notify" });
    } catch (err) {
      setS(prev);
      toast(err instanceof Error ? err.message : "Could not save.", false);
    } finally {
      setSaving(false);
    }
  }

  async function test() {
    setSending(true);
    try {
      await sendSummaryNow();
      toast("Test summary sent. Check the admin inbox in a minute (and the spam folder).", true, { kind: "notify", title: "Email on its way", ms: 7000 });
    } catch (err) {
      toast(err instanceof Error ? err.message : "Could not send.", false);
    } finally {
      setSending(false);
    }
  }

  const sw = (on: boolean, label: string, flip: () => void) => (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      disabled={!s || saving}
      onClick={flip}
      className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full transition-colors disabled:cursor-wait disabled:opacity-70 ${on ? "bg-brand" : "bg-ink/20"}`}
    >
      <span className={`inline-block h-5 w-5 rounded-full bg-paper shadow transition-transform ${on ? "translate-x-5" : "translate-x-0.5"}`} />
    </button>
  );
  const v = s ?? ALERT_DEFAULTS;

  return (
    <div className="divide-y divide-ink/10">
      <SettingRow title="Morning summary" description="Every day at 8:00am: yesterday's sales and everything still waiting.">
        {sw(v.summary, "Morning summary", () => void save({ summary: !v.summary }, `Morning summary ${v.summary ? "off" : "on"}.`))}
      </SettingRow>
      <SettingRow title="Reminders" description="Email (and phone alert) for orders and bookings nobody has started. Each one is reminded once.">
        {sw(v.reminders, "Reminders", () => void save({ reminders: !v.reminders }, `Reminders ${v.reminders ? "off" : "on"}.`))}
      </SettingRow>
      {v.reminders && (
        <div className="flex items-center justify-between gap-4 py-4">
          <p className="text-sm text-ink">Remind me after</p>
          <Picker
            label="Remind me after"
            value={String(v.remindHours)}
            disabled={!s || saving}
            onChange={(h) => void save({ remindHours: Number(h) }, `Reminders after ${h} hour${h === "1" ? "" : "s"}.`)}
            className="w-auto min-w-[8.5rem] rounded-xl border border-ink/15 bg-paper px-3 py-2 text-sm text-ink outline-none hover:border-ink/30"
            options={[1, 2, 4, 8, 24].map((h) => ({ value: String(h), label: h === 24 ? "1 day" : `${h} hour${h === 1 ? "" : "s"}` }))}
          />
        </div>
      )}
      <div className="pt-4">
        <button type="button" onClick={() => void test()} disabled={sending} className={`${btn.secondary} w-full disabled:opacity-60`}>
          {sending ? <Busy text="Sending" /> : "Send a test summary now"}
        </button>
        <p className="mt-2 text-xs leading-relaxed text-ink/50">Goes to the admin email address set up on the server.</p>
      </div>
    </div>
  );
}
