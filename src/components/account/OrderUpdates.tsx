"use client";

import { useCallback, useEffect, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import Busy from "@/components/Busy";
import {
  disableCustomerPush,
  dismissPrompt,
  enableCustomerPush,
  getCustomerPushState,
  isIOS,
  promptDismissed,
  type CustomerPushState,
} from "@/lib/customer-push";

/* "Get order updates on your phone" — the website's own invitation, shown BEFORE the
   browser's permission question, plus a switch in My account. Only after the customer
   taps "Turn on updates" here does the phone ask "Allow notifications?". */

type Help = "ios" | "blocked" | null;

export function useOrderUpdates() {
  const [state, setState] = useState<CustomerPushState | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [help, setHelp] = useState<Help>(null);

  const refresh = useCallback(() => {
    getCustomerPushState()
      .then(setState)
      .catch(() => setState("off"));
  }, []);
  useEffect(refresh, [refresh]);

  async function turnOn(): Promise<boolean> {
    setError("");
    if (state === "ios-home-screen") {
      setHelp("ios");
      return false;
    }
    if (state === "blocked") {
      setHelp("blocked");
      return false;
    }
    setBusy(true);
    const err = await enableCustomerPush();
    setBusy(false);
    if (err === "ios-home-screen") setHelp("ios");
    else if (err === "blocked") {
      setState("blocked");
      setHelp("blocked");
    } else if (err) setError(err);
    else {
      setState("on");
      return true;
    }
    return false;
  }

  async function turnOff() {
    setError("");
    setBusy(true);
    const err = await disableCustomerPush();
    setBusy(false);
    if (err) setError(err);
    else setState("off");
  }

  return { state, busy, error, help, setHelp, turnOn, turnOff };
}

/* ── Icons ─────────────────────────────────────────────────────────────── */

export function Svg({ d, className = "h-5 w-5", stroke = 1.8 }: { d: string; className?: string; stroke?: number }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={stroke} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={className}>
      <path d={d} />
    </svg>
  );
}
export const BELL =
  "M14.857 17.082a23.848 23.848 0 0 0 5.454-1.31A8.967 8.967 0 0 1 18 9.75V9A6 6 0 0 0 6 9v.75a8.967 8.967 0 0 1-2.312 6.022c1.733.64 3.56 1.085 5.455 1.31m5.714 0a24.255 24.255 0 0 1-5.714 0m5.714 0a3 3 0 1 1-5.714 0";
const CHECK = "m4.5 12.75 6 6 9-13.5";
const SHARE = "M9 8.25H7.5a2.25 2.25 0 0 0-2.25 2.25v9a2.25 2.25 0 0 0 2.25 2.25h9a2.25 2.25 0 0 0 2.25-2.25v-9a2.25 2.25 0 0 0-2.25-2.25H15M12 2.25v12m0-12-3 3m3-3 3 3";
const PLUS_SQUARE = "M12 8v8m-4-4h8M5.25 3h13.5A2.25 2.25 0 0 1 21 5.25v13.5A2.25 2.25 0 0 1 18.75 21H5.25A2.25 2.25 0 0 1 3 18.75V5.25A2.25 2.25 0 0 1 5.25 3Z";
const PHONE = "M10.5 1.5H8.25A2.25 2.25 0 0 0 6 3.75v16.5a2.25 2.25 0 0 0 2.25 2.25h7.5A2.25 2.25 0 0 0 18 20.25V3.75a2.25 2.25 0 0 0-2.25-2.25H13.5m-3 0V3h3V1.5m-3 0h3m-3 18.75h3";
const LOCK = "M16.5 10.5V6.75a4.5 4.5 0 1 0-9 0v3.75m-.75 11.25h10.5a2.25 2.25 0 0 0 2.25-2.25v-6.75a2.25 2.25 0 0 0-2.25-2.25H6.75a2.25 2.25 0 0 0-2.25 2.25v6.75a2.25 2.25 0 0 0 2.25 2.25Z";
const SETTINGS = "M10.343 3.94c.09-.542.56-.94 1.11-.94h1.093c.55 0 1.02.398 1.11.94l.149.894c.07.424.384.764.78.93.398.164.855.142 1.205-.108l.737-.527a1.125 1.125 0 0 1 1.45.12l.773.774c.39.389.44 1.002.12 1.45l-.527.737c-.25.35-.272.806-.107 1.204.165.397.505.71.93.78l.893.15c.543.09.94.559.94 1.109v1.094c0 .55-.397 1.02-.94 1.11l-.894.149c-.424.07-.764.383-.929.78-.165.398-.143.854.107 1.204l.527.738c.32.447.269 1.06-.12 1.45l-.774.773a1.125 1.125 0 0 1-1.449.12l-.738-.527c-.35-.25-.806-.272-1.203-.107-.398.165-.71.505-.781.929l-.149.894c-.09.542-.56.94-1.11.94h-1.094c-.55 0-1.019-.398-1.11-.94l-.148-.894c-.071-.424-.384-.764-.781-.93-.398-.164-.854-.142-1.204.108l-.738.527c-.447.32-1.06.269-1.45-.12l-.773-.774a1.125 1.125 0 0 1-.12-1.45l.527-.737c.25-.35.272-.806.108-1.204-.165-.397-.506-.71-.93-.78l-.894-.15c-.542-.09-.94-.56-.94-1.109v-1.094c0-.55.398-1.02.94-1.11l.894-.149c.424-.07.765-.383.93-.78.165-.398.143-.854-.108-1.204l-.526-.738a1.125 1.125 0 0 1 .12-1.45l.773-.773a1.125 1.125 0 0 1 1.45-.12l.737.527c.35.25.807.272 1.204.107.397-.165.71-.505.78-.929l.15-.894ZM15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z";

/* ── Help sheet: iPhone "Add to Home Screen", or notifications blocked ─── */

export function HelpSheet({ kind, onClose }: { kind: Exclude<Help, null>; onClose: () => void }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    const html = document.documentElement;
    const prev = html.style.overflow;
    html.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      html.style.overflow = prev;
    };
  }, [onClose]);

  const ios = isIOS();
  const steps: { icon: string; text: ReactNode }[] =
    kind === "ios"
      ? [
          { icon: SHARE, text: <>Tap the <b className="font-semibold">Share</b> button at the bottom of Safari.</> },
          { icon: PLUS_SQUARE, text: <>Scroll down and choose <b className="font-semibold">Add to Home Screen</b>, then tap Add.</> },
          { icon: PHONE, text: <>Open <b className="font-semibold">Spinning Top</b> from your Home Screen, sign in, and tap <b className="font-semibold">Turn on updates</b>.</> },
        ]
      : ios
        ? [
            { icon: SETTINGS, text: <>Open your iPhone <b className="font-semibold">Settings</b> → <b className="font-semibold">Notifications</b>.</> },
            { icon: PHONE, text: <>Find <b className="font-semibold">Spinning Top</b> and switch on <b className="font-semibold">Allow Notifications</b>.</> },
            { icon: BELL, text: <>Come back here and tap <b className="font-semibold">Turn on updates</b>.</> },
          ]
        : [
            { icon: LOCK, text: <>Tap the <b className="font-semibold">lock / settings icon</b> next to the website address at the top.</> },
            { icon: SETTINGS, text: <>Open <b className="font-semibold">Permissions</b> (or Site settings) → <b className="font-semibold">Notifications</b> → <b className="font-semibold">Allow</b>.</> },
            { icon: BELL, text: <>Reload the page and tap <b className="font-semibold">Turn on updates</b>.</> },
          ];

  return createPortal(
    <div className="fixed inset-0 z-[400] flex items-end justify-center sm:items-center sm:p-4">
      <button type="button" aria-label="Close" tabIndex={-1} onClick={onClose} className="absolute inset-0 animate-[fade-in_.15s_ease-out] bg-ink/50" />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="updates-help-title"
        className="relative w-full max-w-md animate-[sheet-up_.22s_cubic-bezier(.2,.8,.2,1)] rounded-t-3xl bg-paper px-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-3 text-ink shadow-2xl sm:rounded-3xl sm:pb-6 sm:pt-6"
      >
        <span className="mx-auto mb-4 block h-1.5 w-10 rounded-full bg-ink/15 sm:hidden" aria-hidden="true" />
        <span className={`grid h-12 w-12 place-items-center rounded-2xl ${kind === "ios" ? "bg-brand/10 text-brand" : "bg-amber-100 text-amber-700"}`}>
          <Svg d={kind === "ios" ? PHONE : BELL} className="h-6 w-6" />
        </span>
        <h2 id="updates-help-title" className="mt-4 font-display text-xl font-semibold tracking-tight">
          {kind === "ios" ? "Add Spinning Top to your Home Screen" : "Notifications are blocked"}
        </h2>
        <p className="mt-1.5 text-sm leading-relaxed text-ink/60">
          {kind === "ios"
            ? "On iPhone, Apple only allows order updates from websites saved to your Home Screen. It takes 10 seconds:"
            : "Your browser is set to block notifications from this website. To get order updates:"}
        </p>
        <ol className="mt-5 flex flex-col gap-3">
          {steps.map((s, i) => (
            <li key={i} className="flex items-start gap-3 rounded-2xl bg-[#f5f6fa] p-3.5">
              <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-paper text-brand shadow-sm">
                <Svg d={s.icon} className="h-[18px] w-[18px]" />
              </span>
              <span className="pt-1 text-sm leading-relaxed text-ink/80">
                <span className="mr-1 font-semibold text-brand">{i + 1}.</span>
                {s.text}
              </span>
            </li>
          ))}
        </ol>
        <button type="button" onClick={onClose} className="mt-6 w-full cursor-pointer rounded-full bg-ink py-3.5 text-sm font-bold text-paper transition-colors hover:bg-ink/90">
          Got it
        </button>
      </div>
    </div>,
    document.body,
  );
}

/* ── Invitation card (top of My orders) ────────────────────────────────── */

export function OrderUpdatesCard({ justOrdered = false }: { justOrdered?: boolean }) {
  const u = useOrderUpdates();
  const [hidden, setHidden] = useState(() => typeof window !== "undefined" && promptDismissed() && !justOrdered);
  const [done, setDone] = useState(false);

  useEffect(() => {
    if (!done) return;
    const t = setTimeout(() => setHidden(true), 6000);
    return () => clearTimeout(t);
  }, [done]);

  const show = !hidden && (done || u.state === "off" || u.state === "ios-home-screen");
  if (!show) return u.help ? <HelpSheet kind={u.help} onClose={() => u.setHelp(null)} /> : null;

  if (done)
    return (
      <div role="status" className="mb-5 flex animate-[fade-in_.25s_ease-out] items-center gap-3 rounded-2xl bg-emerald-50 px-4 py-3.5 text-sm text-emerald-900 ring-1 ring-emerald-200">
        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-emerald-500 text-paper">
          <Svg d={CHECK} className="h-[18px] w-[18px]" stroke={2.4} />
        </span>
        <span>
          <strong className="font-semibold">You&rsquo;re all set.</strong> We&rsquo;ll send order updates to this phone.
        </span>
      </div>
    );

  return (
    <>
      <section aria-labelledby="updates-title" className="relative mb-5 overflow-hidden rounded-2xl bg-gradient-to-br from-brand via-brand to-[#4b4bff] p-5 text-paper shadow-lg shadow-brand/20 sm:p-6">
        <span className="pointer-events-none absolute -right-10 -top-12 h-40 w-40 rounded-full bg-paper/10" aria-hidden="true" />
        <span className="pointer-events-none absolute -bottom-16 right-16 h-32 w-32 rounded-full bg-paper/[0.06]" aria-hidden="true" />
        <button
          type="button"
          onClick={() => {
            dismissPrompt();
            setHidden(true);
          }}
          aria-label="Not now"
          className="absolute right-3 top-3 grid h-8 w-8 cursor-pointer place-items-center rounded-full text-paper/70 transition-colors hover:bg-paper/15 hover:text-paper"
        >
          <Svg d="M6 6l12 12M18 6 6 18" className="h-4 w-4" stroke={2} />
        </button>

        <div className="relative flex flex-col gap-5 sm:flex-row sm:items-center">
          <div className="flex min-w-0 flex-1 gap-4">
            <span className="relative grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-paper/15">
              <Svg d={BELL} className="h-6 w-6" />
              <span className="absolute right-2.5 top-2.5 h-2.5 w-2.5 rounded-full bg-accent ring-2 ring-brand" aria-hidden="true">
                <span className="absolute inset-0 animate-ping rounded-full bg-accent" />
              </span>
            </span>
            <div className="min-w-0 pr-6 sm:pr-0">
              <h2 id="updates-title" className="font-display text-lg font-semibold leading-snug">
                {justOrdered ? "Follow this order on your phone" : "Get order updates on your phone"}
              </h2>
              <p className="mt-1 text-sm leading-relaxed text-paper/80">
                We&rsquo;ll let you know the moment your order is confirmed, ready for pickup, out for delivery or delivered.
              </p>
            </div>
          </div>

          {/* What a notification looks like */}
          <div className="relative w-full shrink-0 rounded-2xl bg-paper/95 p-3 text-ink shadow-xl sm:w-64" aria-hidden="true">
            <div className="flex items-start gap-2.5">
              <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-brand text-[11px] font-bold text-paper">ST</span>
              <div className="min-w-0 flex-1">
                <p className="flex items-center justify-between gap-2 text-[11px] text-ink/45">
                  <span className="font-semibold uppercase tracking-wide">Spinning Top</span>
                  now
                </p>
                <p className="mt-0.5 text-[13px] font-semibold">Your order is on its way 🚚</p>
                <p className="truncate text-xs text-ink/55">Keep your phone close.</p>
              </div>
            </div>
          </div>
        </div>

        <div className="relative mt-5 flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            disabled={u.busy}
            onClick={() => void u.turnOn().then((ok) => ok && setDone(true))}
            className="inline-flex cursor-pointer items-center gap-2 rounded-full bg-paper px-5 py-3 text-sm font-bold text-brand shadow-md transition-transform hover:-translate-y-px disabled:cursor-wait disabled:opacity-80"
          >
            {u.busy ? (
              <Busy text="Turning on" />
            ) : (
              <>
                <Svg d={BELL} className="h-4 w-4" stroke={2} />
                Turn on updates
              </>
            )}
          </button>
          <button
            type="button"
            onClick={() => {
              dismissPrompt();
              setHidden(true);
            }}
            className="cursor-pointer rounded-full px-4 py-3 text-sm font-semibold text-paper/80 transition-colors hover:bg-paper/10 hover:text-paper"
          >
            Not now
          </button>
          {u.state === "ios-home-screen" && <span className="w-full text-xs text-paper/70">iPhone: you&rsquo;ll add us to your Home Screen first. We&rsquo;ll show you how.</span>}
        </div>
        {u.error && <p className="relative mt-3 rounded-xl bg-paper/15 px-3 py-2 text-xs">{u.error}</p>}
      </section>
      {u.help && <HelpSheet kind={u.help} onClose={() => u.setHelp(null)} />}
    </>
  );
}

/* ── Switch in My account ──────────────────────────────────────────────── */

export function OrderUpdatesSetting() {
  const u = useOrderUpdates();
  const on = u.state === "on";
  const status =
    u.state === null
      ? "Checking this phone…"
      : on
        ? "On for this phone. We'll notify you when your orders and bookings move along."
        : u.state === "blocked"
          ? "Blocked in your browser settings."
          : u.state === "ios-home-screen"
            ? "On iPhone, add Spinning Top to your Home Screen first."
            : u.state === "unsupported"
              ? "This browser can't show notifications. You'll still get emails."
              : "Off. Turn on to get updates about your orders on this phone.";

  return (
    <>
      <div className="flex items-start justify-between gap-4">
        <div className="flex min-w-0 gap-3">
          <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-xl ${on ? "bg-brand text-paper" : "bg-brand/10 text-brand"}`}>
            <Svg d={BELL} className="h-5 w-5" />
          </span>
          <div className="min-w-0">
            <p className="flex items-center gap-2 font-medium">
              Phone notifications
              {on && <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700">On</span>}
            </p>
            <p className="mt-0.5 text-sm leading-relaxed text-ink/60">{status}</p>
            {(u.state === "blocked" || u.state === "ios-home-screen") && (
              <button type="button" onClick={() => u.setHelp(u.state === "blocked" ? "blocked" : "ios")} className="mt-1.5 cursor-pointer text-sm font-semibold text-brand hover:underline">
                Show me how
              </button>
            )}
          </div>
        </div>
        {u.state !== "unsupported" && u.state !== null && (
          <button
            type="button"
            role="switch"
            aria-checked={on}
            aria-label="Phone notifications"
            disabled={u.busy}
            onClick={() => void (on ? u.turnOff() : u.turnOn())}
            className={`relative mt-1 inline-flex h-7 w-12 shrink-0 cursor-pointer items-center rounded-full transition-colors disabled:cursor-wait disabled:opacity-70 ${on ? "bg-brand" : "bg-ink/20"}`}
          >
            <span className={`inline-block h-6 w-6 rounded-full bg-paper shadow transition-transform ${on ? "translate-x-[1.375rem]" : "translate-x-0.5"}`} />
          </button>
        )}
      </div>
      {u.error && <p className="mt-3 rounded-md bg-red-50 px-3 py-2 text-xs text-red-700">{u.error}</p>}
      {u.help && <HelpSheet kind={u.help} onClose={() => u.setHelp(null)} />}
    </>
  );
}
