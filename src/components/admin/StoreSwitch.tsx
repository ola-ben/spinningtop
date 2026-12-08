"use client";

import { useState } from "react";
import { setStoreSetting, useStoreSettings, type StoreSettings } from "@/lib/store-settings";
import { confirmAction, toast } from "./Toast";

type Key = keyof StoreSettings;

/** A live switch on Admin → Settings — saved to Supabase straight away; the website follows it. */
export function StoreSwitch({ setting, label, confirmOn, confirmOff }: { setting: Key; label: string; confirmOn?: string; confirmOff?: string }) {
  const s = useStoreSettings();
  const [pending, setPending] = useState<boolean | null>(null);
  const [error, setError] = useState("");
  const on = pending ?? s[setting];

  async function flip() {
    const next = !on;
    const ask = next ? confirmOn : confirmOff;
    if (ask && !(await confirmAction({ title: `Turn ${next ? "on" : "off"} ${label.toLowerCase()}?`, message: ask, confirmLabel: next ? "Turn on" : "Turn off", danger: !next }))) return;
    setError("");
    setPending(next);
    try {
      await setStoreSetting(setting, next);
      toast(`${label}: ${next ? "on" : "off"}.`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Could not save.";
      setError(msg);
      toast(msg, false);
    } finally {
      setPending(null);
    }
  }

  return (
    <span className="inline-flex flex-col items-end gap-1">
      <button
        type="button"
        role="switch"
        aria-checked={on}
        aria-label={label}
        disabled={pending !== null || !s.loaded}
        onClick={() => void flip()}
        className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full transition-colors disabled:cursor-wait disabled:opacity-70 ${
          on ? "bg-brand" : "bg-ink/20"
        }`}
      >
        <span className={`inline-block h-5 w-5 rounded-full bg-paper shadow transition-transform ${on ? "translate-x-5" : "translate-x-0.5"}`} />
      </button>
      {error && <span className="max-w-48 whitespace-normal text-right text-xs text-red-600">{error}</span>}
    </span>
  );
}

/** Danger zone: maintenance mode on/off. */
export function MaintenanceButton() {
  const { maintenance, loaded } = useStoreSettings();
  const [busy, setBusy] = useState(false);

  async function flip() {
    const next = !maintenance;
    const ok = await confirmAction(
      next
        ? {
            title: "Turn on maintenance mode?",
            message: "Every page of the website will show “We'll be back soon” until you turn it off. The admin keeps working.",
            confirmLabel: "Turn on",
            danger: true,
          }
        : { title: "Turn off maintenance mode?", message: "The website will show again to everyone.", confirmLabel: "Show website" },
    );
    if (!ok) return;
    setBusy(true);
    try {
      await setStoreSetting("maintenance", next);
      toast(next ? "Maintenance mode is on. The website shows “We'll be back soon”." : "Maintenance mode is off. The website is back.");
    } catch (err) {
      toast(err instanceof Error ? err.message : "Could not save.", false);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      {maintenance && (
        <p className="mt-3 rounded-xl bg-amber-50 px-3 py-2 text-xs font-semibold text-amber-800">Maintenance mode is ON — customers can&rsquo;t see the website.</p>
      )}
      <button
        type="button"
        disabled={busy || !loaded}
        onClick={() => void flip()}
        className={`mt-3 inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-full border px-4 py-2.5 text-sm font-semibold transition-colors disabled:cursor-wait disabled:opacity-60 ${
          maintenance ? "border-brand bg-brand text-paper hover:bg-brand-deep" : "border-red-200 bg-paper text-red-700 hover:bg-red-50"
        }`}
      >
        {busy ? "Saving" : maintenance ? "Turn off maintenance mode" : "Enable maintenance mode"}
      </button>
    </>
  );
}
