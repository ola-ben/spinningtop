"use client";

import { useEffect, useRef, useSyncExternalStore } from "react";

/* Admin notifications.
   • toast("Saved") / toast("Couldn't save", false) — a card in the top-right corner
     (top of the screen on phones) with an icon that matches the message: a tick for
     success, a bin for deletes, a bag for new orders, a calendar for bookings …
     Pass { kind } to choose the icon yourself. Up to 4 stack; each hides itself.
   • await confirmAction({ title, message, confirmLabel, danger }) — a styled
     "Are you sure?" box instead of the browser's grey pop-up. Resolves true/false.
   <AdminToaster /> (in AdminShell) shows both. */

export type ToastKind =
  | "success"
  | "error"
  | "warning"
  | "info"
  | "delete"
  | "order"
  | "booking"
  | "payment"
  | "customer"
  | "academy"
  | "coupon"
  | "notify";

type Toast = { id: number; text: string; title: string; kind: ToastKind; ms: number; action?: { label: string; onClick: () => void } };
type Confirm = { id: number; title: string; message: string; confirmLabel: string; danger: boolean; resolve: (ok: boolean) => void };
type State = { toasts: Toast[]; confirm: Confirm | null };

let state: State = { toasts: [], confirm: null };
let nextId = 1;
const listeners = new Set<() => void>();
const set = (next: Partial<State>) => {
  state = { ...state, ...next };
  listeners.forEach((l) => l());
};
const subscribe = (cb: () => void) => {
  listeners.add(cb);
  return () => {
    listeners.delete(cb);
  };
};

/** Picks an icon from the wording when no kind is given. */
function guessKind(text: string, ok: boolean): ToastKind {
  if (!ok) return "error";
  const t = text.toLowerCase();
  if (/\bdeleted\b|\bremoved\b/.test(t)) return "delete";
  if (/notification/.test(t)) return "notify";
  if (/booking/.test(t)) return "booking";
  if (/paid order|new order|order .* (came|placed)|sale saved|\bsale\b/.test(t)) return "order";
  if (/\bpaid\b|payment|paystack/.test(t)) return "payment";
  if (/coupon/.test(t)) return "coupon";
  if (/course|academy|enquiry/.test(t)) return "academy";
  if (/customer|team member|invite|role/.test(t)) return "customer";
  if (/maintenance|turned off|is off|\boff\.$|hidden|cancel/.test(t)) return "warning";
  return "success";
}

const TITLES: Record<ToastKind, string> = {
  success: "Done",
  error: "Something went wrong",
  warning: "Heads up",
  info: "Note",
  delete: "Deleted",
  order: "Orders",
  booking: "Bookings",
  payment: "Payment",
  customer: "Customers",
  academy: "Academy",
  coupon: "Coupons",
  notify: "Notifications",
};

/** Shows a notification. ok=false for errors. */
export function toast(
  text: string,
  ok = true,
  opts: { kind?: ToastKind; title?: string; ms?: number; action?: { label: string; onClick: () => void } } = {},
) {
  const kind = opts.kind ?? guessKind(text, ok);
  const t: Toast = { id: nextId++, text, kind, title: opts.title ?? TITLES[kind], ms: opts.ms ?? (kind === "error" ? 7000 : 4000), action: opts.action };
  set({ toasts: [t, ...state.toasts].slice(0, 4) });
}

function dismiss(id: number) {
  set({ toasts: state.toasts.filter((t) => t.id !== id) });
}

/** Styled "Are you sure?" box. Resolves true when confirmed. */
export function confirmAction(opts: { title: string; message?: string; confirmLabel?: string; danger?: boolean }): Promise<boolean> {
  state.confirm?.resolve(false);
  return new Promise((resolve) => {
    set({
      confirm: {
        id: nextId++,
        title: opts.title,
        message: opts.message ?? "",
        confirmLabel: opts.confirmLabel ?? "Confirm",
        danger: opts.danger ?? false,
        resolve,
      },
    });
  });
}

function answer(ok: boolean) {
  state.confirm?.resolve(ok);
  set({ confirm: null });
}

/* ───────────────────────── icons ───────────────────────── */

const ICONS: Record<ToastKind, { d: string; tone: string }> = {
  success: { d: "m5 12.5 4.5 4.5L19 7.5", tone: "bg-emerald-500 text-white" },
  error: { d: "M12 8v5m0 3.5h.01M10.3 3.9 2.4 17.6A2 2 0 0 0 4.1 20.6h15.8a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0Z", tone: "bg-red-500 text-white" },
  warning: { d: "M12 8v5m0 3.5h.01M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z", tone: "bg-amber-400 text-ink" },
  info: { d: "M12 16v-5m0-3.5h.01M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0Z", tone: "bg-brand text-white" },
  delete: { d: "M4 7h16M10 11v6m4-6v6M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12M9 7V4h6v3", tone: "bg-ink text-white" },
  order: {
    d: "M15.75 10.5V6a3.75 3.75 0 1 0-7.5 0v4.5m11.36-1.99 1.26 12A1.13 1.13 0 0 1 19.75 21.75H4.25a1.13 1.13 0 0 1-1.12-1.24l1.26-12A1.13 1.13 0 0 1 5.51 7.5h12.98c.58 0 1.06.43 1.12 1.01z",
    tone: "bg-brand text-white",
  },
  booking: {
    d: "M6.75 3v2.25M17.25 3v2.25M3 18.75V7.5a2.25 2.25 0 0 1 2.25-2.25h13.5A2.25 2.25 0 0 1 21 7.5v11.25m-18 0A2.25 2.25 0 0 0 5.25 21h13.5A2.25 2.25 0 0 0 21 18.75m-18 0v-7.5A2.25 2.25 0 0 1 5.25 9h13.5A2.25 2.25 0 0 1 21 11.25v7.5",
    tone: "bg-violet-500 text-white",
  },
  payment: { d: "M2.25 8.25h19.5M2.25 9h19.5m-16.5 5.25h6m-6 2.25h3m-3.75 3h15a2.25 2.25 0 0 0 2.25-2.25V6.75A2.25 2.25 0 0 0 19.5 4.5h-15a2.25 2.25 0 0 0-2.25 2.25v10.5A2.25 2.25 0 0 0 4.5 19.5Z", tone: "bg-emerald-500 text-white" },
  customer: { d: "M15.75 6a3.75 3.75 0 1 1-7.5 0 3.75 3.75 0 0 1 7.5 0ZM4.5 20.12a7.5 7.5 0 0 1 15 0A17.93 17.93 0 0 1 12 21.75c-2.68 0-5.22-.58-7.5-1.63Z", tone: "bg-sky-500 text-white" },
  academy: {
    d: "M4.26 10.15a60.44 60.44 0 0 0-.49 6.35A48.63 48.63 0 0 1 12 20.9a48.63 48.63 0 0 1 8.23-4.41 60.46 60.46 0 0 0-.49-6.35m-15.48 0a50.64 50.64 0 0 0-2.66-.95 59.9 59.9 0 0 1 10.4-5.49 59.9 59.9 0 0 1 10.4 5.49c-.9.28-1.79.6-2.66.95m-15.48 0A50.7 50.7 0 0 1 12 13.49a50.7 50.7 0 0 1 7.74-3.34",
    tone: "bg-accent text-white",
  },
  coupon: {
    d: "M16.5 6v.75m0 3v.75m0 3v.75m0 3V18m-9-5.25h5.25M7.5 15h3M3.38 5.25c-.62 0-1.13.5-1.13 1.13v3.03a3 3 0 0 1 0 5.18v3.03c0 .62.5 1.13 1.13 1.13h17.25c.62 0 1.12-.5 1.12-1.13v-3.03a3 3 0 0 1 0-5.18V6.38c0-.62-.5-1.13-1.12-1.13H3.38z",
    tone: "bg-pink-500 text-white",
  },
  notify: {
    d: "M14.86 17.08a23.85 23.85 0 0 0 5.45-1.31A8.97 8.97 0 0 1 18 9.75V9A6 6 0 0 0 6 9v.75a8.97 8.97 0 0 1-2.31 6.02c1.73.64 3.56 1.09 5.45 1.31m5.72 0a24.26 24.26 0 0 1-5.72 0m5.72 0a3 3 0 1 1-5.72 0",
    tone: "bg-brand text-white",
  },
};

const BAR: Record<ToastKind, string> = {
  success: "bg-emerald-500",
  error: "bg-red-500",
  warning: "bg-amber-400",
  info: "bg-brand",
  delete: "bg-ink",
  order: "bg-brand",
  booking: "bg-violet-500",
  payment: "bg-emerald-500",
  customer: "bg-sky-500",
  academy: "bg-accent",
  coupon: "bg-pink-500",
  notify: "bg-brand",
};

export function KindIcon({ kind, className = "h-9 w-9" }: { kind: ToastKind; className?: string }) {
  const i = ICONS[kind];
  return (
    <span className={`grid shrink-0 place-items-center rounded-xl ${i.tone} ${className}`} aria-hidden="true">
      <svg viewBox="0 0 24 24" className="h-[55%] w-[55%]" fill="none" stroke="currentColor" strokeWidth={kind === "success" ? 2.6 : 1.8} strokeLinecap="round" strokeLinejoin="round">
        <path d={i.d} />
      </svg>
    </span>
  );
}

/* ───────────────────────── on screen ───────────────────────── */

function ToastCard({ t }: { t: Toast }) {
  // Pause the countdown while the pointer is over the card.
  const left = useRef(t.ms);
  const started = useRef(0);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const bar = useRef<HTMLSpanElement>(null);

  const run = () => {
    started.current = Date.now();
    timer.current = setTimeout(() => dismiss(t.id), left.current);
    if (bar.current) bar.current.style.animationPlayState = "running";
  };
  const pause = () => {
    if (timer.current) clearTimeout(timer.current);
    left.current -= Date.now() - started.current;
    if (bar.current) bar.current.style.animationPlayState = "paused";
  };

  useEffect(() => {
    run();
    return () => {
      if (timer.current) clearTimeout(timer.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div
      role={t.kind === "error" ? "alert" : "status"}
      onMouseEnter={pause}
      onMouseLeave={run}
      className="pointer-events-auto relative flex w-full animate-[toast-in_.3s_cubic-bezier(.2,.9,.3,1.2)] items-start gap-3 overflow-hidden rounded-2xl bg-paper p-3.5 pr-10 shadow-[0_18px_40px_-12px_rgba(20,20,40,0.35)] ring-1 ring-ink/[0.07]"
    >
      <KindIcon kind={t.kind} />
      <div className="min-w-0 flex-1 pt-0.5">
        <p className="text-[13px] font-semibold text-ink">{t.title}</p>
        <p className="mt-0.5 break-words text-[13px] leading-snug text-ink/65">{t.text}</p>
        {t.action && (
          <button
            type="button"
            onClick={() => {
              t.action!.onClick();
              dismiss(t.id);
            }}
            className="mt-1.5 cursor-pointer text-[13px] font-semibold text-brand hover:underline"
          >
            {t.action.label} →
          </button>
        )}
      </div>
      <button
        type="button"
        onClick={() => dismiss(t.id)}
        aria-label="Dismiss"
        className="absolute right-2 top-2 grid h-7 w-7 cursor-pointer place-items-center rounded-full text-ink/40 transition-colors hover:bg-ink/[0.06] hover:text-ink"
      >
        <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" aria-hidden="true">
          <path d="M6 6l12 12M18 6 6 18" />
        </svg>
      </button>
      {/* Time left */}
      <span
        ref={bar}
        aria-hidden="true"
        className={`absolute bottom-0 left-0 h-[3px] w-full origin-left ${BAR[t.kind]} opacity-70`}
        style={{ animation: `toast-bar ${t.ms}ms linear forwards` }}
      />
    </div>
  );
}

function ConfirmBox({ c }: { c: Confirm }) {
  const okRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    okRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") answer(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  return (
    <div className="fixed inset-0 z-[310] grid place-items-center p-4" role="alertdialog" aria-modal="true" aria-labelledby="confirm-title">
      <button type="button" tabIndex={-1} aria-label="Cancel" onClick={() => answer(false)} className="absolute inset-0 animate-[fade-in_.2s_ease-out] bg-ink/40 backdrop-blur-[2px]" />
      <div className="relative w-full max-w-sm animate-[toast-in_.25s_ease-out] rounded-3xl bg-paper p-6 shadow-2xl">
        <KindIcon kind={c.danger ? "error" : "info"} className="h-11 w-11" />
        <h2 id="confirm-title" className="mt-4 font-display text-lg font-semibold text-ink">
          {c.title}
        </h2>
        {c.message && <p className="mt-1.5 text-sm leading-relaxed text-ink/60">{c.message}</p>}
        <div className="mt-6 flex gap-2">
          <button
            type="button"
            onClick={() => answer(false)}
            className="flex-1 cursor-pointer rounded-full border border-ink/15 px-4 py-2.5 text-sm font-semibold text-ink transition-colors hover:border-ink/35"
          >
            Cancel
          </button>
          <button
            ref={okRef}
            type="button"
            onClick={() => answer(true)}
            className={`flex-1 cursor-pointer rounded-full px-4 py-2.5 text-sm font-semibold text-white transition-colors ${
              c.danger ? "bg-red-600 hover:bg-red-700" : "bg-brand hover:bg-brand-deep"
            }`}
          >
            {c.confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}

export function AdminToaster() {
  const s = useSyncExternalStore(subscribe, () => state, () => state);
  return (
    <>
      <div
        aria-live="polite"
        className="pointer-events-none fixed inset-x-3 top-3 z-[300] flex flex-col items-stretch gap-2.5 sm:inset-x-auto sm:right-5 sm:top-5 sm:w-[22rem]"
      >
        {s.toasts.map((t) => (
          <ToastCard key={t.id} t={t} />
        ))}
      </div>
      {s.confirm && <ConfirmBox key={s.confirm.id} c={s.confirm} />}
    </>
  );
}
