"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type RefObject } from "react";
import { createPortal } from "react-dom";

/* Date picker used instead of the browser's own date box (which can't be styled
   and spills off small screens).
   • Phones: opens as a full-screen sheet with big buttons.
   • Larger screens: a pop-up under the box that always stays on screen.
   Value is "YYYY-MM-DD" (or null), the same as <input type="date">. */

type Ymd = { y: number; m: number; d: number }; // m: 0–11

const pad = (n: number) => String(n).padStart(2, "0");
const toStr = ({ y, m, d }: Ymd) => `${y}-${pad(m + 1)}-${pad(d)}`;
const parse = (s: string | null | undefined): Ymd | null => {
  const r = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s ?? "");
  return r ? { y: +r[1], m: +r[2] - 1, d: +r[3] } : null;
};
const fromDate = (t: Date): Ymd => ({ y: t.getFullYear(), m: t.getMonth(), d: t.getDate() });
const addDays = (a: Ymd, n: number) => fromDate(new Date(a.y, a.m, a.d + n));
const daysIn = (y: number, m: number) => new Date(y, m + 1, 0).getDate();
const same = (a: Ymd | null, b: Ymd | null) => !!a && !!b && a.y === b.y && a.m === b.m && a.d === b.d;

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const DAYS = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"];

/** "8 Dec 2026" */
export const formatDay = (s: string | null | undefined) => {
  const p = parse(s);
  return p ? `${p.d} ${MONTHS[p.m].slice(0, 3)} ${p.y}` : "";
};

function Icon({ d, className = "h-5 w-5" }: { d: string; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={d} />
    </svg>
  );
}
const CAL =
  "M6.75 3v2.25M17.25 3v2.25M3 18.75V7.5a2.25 2.25 0 0 1 2.25-2.25h13.5A2.25 2.25 0 0 1 21 7.5v11.25m-18 0A2.25 2.25 0 0 0 5.25 21h13.5A2.25 2.25 0 0 0 21 18.75m-18 0v-7.5A2.25 2.25 0 0 1 5.25 9h13.5A2.25 2.25 0 0 1 21 11.25v7.5";

export default function DatePicker({
  value,
  onChange,
  label,
  placeholder = "Pick a date",
  min,
  max,
  className = "",
}: {
  value: string | null;
  onChange: (v: string | null) => void;
  /** Shown as the title of the phone sheet and read out by screen readers. */
  label: string;
  placeholder?: string;
  /** Earliest / latest allowed day, "YYYY-MM-DD". */
  min?: string | null;
  max?: string | null;
  className?: string;
}) {
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const close = useCallback(() => {
    setOpen(false);
    triggerRef.current?.focus();
  }, []);

  return (
    <>
      <div className={`relative ${className}`}>
        <button
          ref={triggerRef}
          type="button"
          onClick={() => setOpen(true)}
          aria-haspopup="dialog"
          aria-expanded={open}
          aria-label={`${label}: ${value ? formatDay(value) : "not set"}`}
          className={`flex w-full cursor-pointer items-center gap-2.5 rounded-xl border bg-paper py-2.5 pl-3.5 pr-10 text-left text-sm outline-none transition-colors focus-visible:border-brand focus-visible:ring-2 focus-visible:ring-brand/15 ${
            open ? "border-brand ring-2 ring-brand/15" : "border-ink/15 hover:border-ink/30"
          }`}
        >
          <Icon d={CAL} className="h-[18px] w-[18px] shrink-0 text-brand" />
          <span className={`min-w-0 flex-1 truncate ${value ? "text-ink" : "text-ink/40"}`}>{value ? formatDay(value) : placeholder}</span>
        </button>
        {value && (
          <button
            type="button"
            onClick={() => onChange(null)}
            aria-label={`Clear ${label}`}
            className="absolute right-2 top-1/2 grid h-7 w-7 -translate-y-1/2 cursor-pointer place-items-center rounded-full text-ink/40 transition-colors hover:bg-ink/[0.06] hover:text-ink"
          >
            <Icon d="M6 6l12 12M18 6 6 18" className="h-4 w-4" />
          </button>
        )}
      </div>
      {open && (
        <Calendar
          anchorRef={triggerRef}
          value={value}
          min={min}
          max={max}
          label={label}
          onPick={(v) => {
            onChange(v);
            close();
          }}
          onClose={close}
        />
      )}
    </>
  );
}

function Calendar({
  anchorRef,
  value,
  min,
  max,
  label,
  onPick,
  onClose,
}: {
  anchorRef: RefObject<HTMLElement | null>;
  value: string | null;
  min?: string | null;
  max?: string | null;
  label: string;
  onPick: (v: string | null) => void;
  onClose: () => void;
}) {
  const today = fromDate(new Date());
  const selected = parse(value);
  const start = selected ?? today;
  const [view, setView] = useState({ y: start.y, m: start.m });
  const [focus, setFocus] = useState<Ymd>(start);
  const [phone] = useState(() => window.matchMedia("(max-width: 639px)").matches);
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  const gridRef = useRef<HTMLDivElement>(null);

  const minS = min ?? "";
  const maxS = max ?? "";
  const allowed = (a: Ymd) => (!minS || toStr(a) >= minS) && (!maxS || toStr(a) <= maxS);

  // Pop-up position (larger screens): under the box, flipped above if there's no room,
  // and kept inside the window. Follows the box when the page scrolls.
  useLayoutEffect(() => {
    const anchor = anchorRef.current;
    if (phone || !anchor) return;
    const place = () => {
      const r = anchor.getBoundingClientRect();
      const box = boxRef.current;
      const w = box?.offsetWidth ?? 320;
      const h = box?.offsetHeight ?? 380;
      const gap = 8;
      let top = r.bottom + gap;
      if (top + h > window.innerHeight - gap && r.top - h - gap > gap) top = r.top - h - gap;
      top = Math.max(gap, Math.min(top, window.innerHeight - h - gap));
      const left = Math.max(gap, Math.min(r.left, window.innerWidth - w - gap));
      setPos({ top, left });
    };
    place();
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    return () => {
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
    };
  }, [phone, anchorRef]);

  // Escape closes; click outside closes (pop-up); phone sheet stops the page scrolling.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    const onDown = (e: MouseEvent) => {
      if (!phone && boxRef.current && !boxRef.current.contains(e.target as Node) && !anchorRef.current?.contains(e.target as Node)) onClose();
    };
    window.addEventListener("keydown", onKey);
    document.addEventListener("mousedown", onDown);
    const html = document.documentElement;
    const prev = html.style.overflow;
    if (phone) html.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.removeEventListener("mousedown", onDown);
      html.style.overflow = prev;
    };
  }, [onClose, phone, anchorRef]);

  // Keyboard focus follows the highlighted day.
  useEffect(() => {
    gridRef.current?.querySelector<HTMLButtonElement>(`[data-day="${toStr(focus)}"]`)?.focus({ preventScroll: true });
  }, [focus]);

  const moveFocus = (to: Ymd) => {
    setFocus(to);
    setView({ y: to.y, m: to.m });
  };
  const onGridKey = (e: ReactKeyboardEvent) => {
    const step: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 };
    if (step[e.key] !== undefined) {
      e.preventDefault();
      moveFocus(addDays(focus, step[e.key]));
    } else if (e.key === "PageUp" || e.key === "PageDown") {
      e.preventDefault();
      const d = new Date(focus.y, focus.m + (e.key === "PageUp" ? -1 : 1), 1);
      moveFocus({ y: d.getFullYear(), m: d.getMonth(), d: Math.min(focus.d, daysIn(d.getFullYear(), d.getMonth())) });
    }
  };
  const shiftMonth = (n: number) => {
    const d = new Date(view.y, view.m + n, 1);
    setView({ y: d.getFullYear(), m: d.getMonth() });
  };

  // 6 rows × 7 days, starting on the Sunday on/before the 1st.
  const first = new Date(view.y, view.m, 1);
  const cells = Array.from({ length: 42 }, (_, i) => fromDate(new Date(view.y, view.m, 1 - first.getDay() + i)));
  const years = Array.from({ length: 11 }, (_, i) => today.y - 3 + i);
  if (!years.includes(view.y)) years.push(view.y);
  years.sort((a, b) => a - b);

  const quick: { label: string; day: Ymd }[] = [
    { label: "Today", day: today },
    { label: "Tomorrow", day: addDays(today, 1) },
    { label: "In a week", day: addDays(today, 7) },
    { label: "In a month", day: fromDate(new Date(today.y, today.m + 1, today.d)) },
  ].filter((q) => allowed(q.day));

  const cell = phone ? "h-12 text-base" : "h-10 text-sm";
  const body = (
    <>
      {/* Month / year */}
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => shiftMonth(-1)}
          aria-label="Previous month"
          className="grid h-10 w-10 shrink-0 cursor-pointer place-items-center rounded-full text-ink/60 transition-colors hover:bg-ink/[0.06] hover:text-ink"
        >
          <Icon d="M15.75 19.5 8.25 12l7.5-7.5" />
        </button>
        <div className="flex flex-1 items-center justify-center gap-1">
          <select
            aria-label="Month"
            value={view.m}
            onChange={(e) => setView({ ...view, m: +e.target.value })}
            className="cursor-pointer rounded-lg bg-transparent px-1.5 py-1 font-display text-base font-semibold text-ink outline-none hover:bg-ink/[0.05] focus:ring-2 focus:ring-brand/20"
          >
            {MONTHS.map((mo, i) => (
              <option key={mo} value={i}>
                {mo}
              </option>
            ))}
          </select>
          <select
            aria-label="Year"
            value={view.y}
            onChange={(e) => setView({ ...view, y: +e.target.value })}
            className="cursor-pointer rounded-lg bg-transparent px-1.5 py-1 font-display text-base font-semibold text-ink outline-none hover:bg-ink/[0.05] focus:ring-2 focus:ring-brand/20"
          >
            {years.map((y) => (
              <option key={y}>{y}</option>
            ))}
          </select>
        </div>
        <button
          type="button"
          onClick={() => shiftMonth(1)}
          aria-label="Next month"
          className="grid h-10 w-10 shrink-0 cursor-pointer place-items-center rounded-full text-ink/60 transition-colors hover:bg-ink/[0.06] hover:text-ink"
        >
          <Icon d="m8.25 4.5 7.5 7.5-7.5 7.5" />
        </button>
      </div>

      {/* Days */}
      <div className="mt-3 grid grid-cols-7 text-center text-[11px] font-semibold uppercase tracking-wider text-ink/40">
        {DAYS.map((d) => (
          <span key={d} className="py-1.5">
            {d}
          </span>
        ))}
      </div>
      <div ref={gridRef} role="grid" aria-label={`${MONTHS[view.m]} ${view.y}`} onKeyDown={onGridKey} className="grid grid-cols-7 gap-1">
        {cells.map((c) => {
          const s = toStr(c);
          const inMonth = c.m === view.m;
          const isSel = same(c, selected);
          const isToday = same(c, today);
          const ok = allowed(c);
          return (
            <button
              key={s}
              type="button"
              data-day={s}
              role="gridcell"
              aria-selected={isSel}
              aria-current={isToday ? "date" : undefined}
              aria-label={`${c.d} ${MONTHS[c.m]} ${c.y}${isToday ? ", today" : ""}`}
              tabIndex={same(c, focus) ? 0 : -1}
              disabled={!ok}
              onClick={() => onPick(s)}
              className={`relative ${cell} cursor-pointer rounded-xl font-medium tabular-nums outline-none transition-colors focus-visible:ring-2 focus-visible:ring-brand/40 disabled:cursor-not-allowed disabled:text-ink/15 disabled:line-through ${
                isSel
                  ? "bg-brand font-semibold text-paper shadow-md shadow-brand/25"
                  : isToday
                    ? "bg-brand/[0.08] font-semibold text-brand hover:bg-brand/15"
                    : inMonth
                      ? "text-ink hover:bg-ink/[0.06]"
                      : "text-ink/30 hover:bg-ink/[0.04]"
              }`}
            >
              {c.d}
              {isToday && !isSel && <span className="absolute bottom-1.5 left-1/2 h-1 w-1 -translate-x-1/2 rounded-full bg-brand" aria-hidden="true" />}
            </button>
          );
        })}
      </div>

      {/* Shortcuts */}
      {quick.length > 0 && (
        <div className="mt-4 flex flex-wrap gap-1.5">
          {quick.map((q) => (
            <button
              key={q.label}
              type="button"
              onClick={() => onPick(toStr(q.day))}
              className="cursor-pointer rounded-full border border-ink/10 px-3 py-1.5 text-xs font-semibold text-ink/70 transition-colors hover:border-brand/40 hover:text-brand"
            >
              {q.label}
            </button>
          ))}
        </div>
      )}
    </>
  );

  if (phone)
    return createPortal(
      <div className="fixed inset-0 z-[400] flex flex-col bg-paper" role="dialog" aria-modal="true" aria-label={label}>
        <div className="flex items-center justify-between gap-3 border-b border-ink/10 px-4 py-3">
          <button type="button" onClick={onClose} className="cursor-pointer rounded-lg px-2 py-2 text-sm font-semibold text-ink/60 hover:text-ink">
            Cancel
          </button>
          <p className="truncate font-display text-base font-semibold text-ink">{label}</p>
          <button type="button" onClick={() => onPick(null)} className="cursor-pointer rounded-lg px-2 py-2 text-sm font-semibold text-red-600">
            Clear
          </button>
        </div>
        <div className="flex-1 overflow-y-auto px-4 pb-6 pt-5">
          <p className="mb-4 text-center text-sm text-ink/55">
            {selected ? (
              <>
                Selected: <strong className="font-semibold text-ink">{formatDay(value)}</strong>
              </>
            ) : (
              "Tap a day to choose it"
            )}
          </p>
          {body}
        </div>
        <div className="border-t border-ink/10 px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
          <button type="button" onClick={onClose} className="w-full cursor-pointer rounded-full bg-ink py-3.5 text-sm font-bold text-paper">
            {selected ? `Keep ${formatDay(value)}` : "Close"}
          </button>
        </div>
      </div>,
      document.body,
    );

  return createPortal(
    <div
      ref={boxRef}
      role="dialog"
      aria-label={label}
      style={{ top: pos?.top ?? -9999, left: pos?.left ?? -9999 }}
      className="fixed z-[400] w-[20rem] animate-[toast-in_.15s_ease-out] rounded-2xl bg-paper p-4 shadow-[0_20px_50px_-12px_rgba(20,20,40,0.35)] ring-1 ring-ink/10"
    >
      {body}
      <div className="mt-3 flex items-center justify-between border-t border-ink/10 pt-3">
        <button type="button" onClick={() => onPick(null)} className="cursor-pointer rounded-lg px-2 py-1 text-sm font-semibold text-red-600 hover:bg-red-50">
          Clear
        </button>
        <button type="button" onClick={onClose} className="cursor-pointer rounded-lg px-2 py-1 text-sm font-semibold text-ink/60 hover:bg-ink/[0.05] hover:text-ink">
          Close
        </button>
      </div>
    </div>,
    document.body,
  );
}
