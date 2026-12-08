"use client";

import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent as ReactKeyboardEvent,
  type RefObject,
} from "react";
import { createPortal } from "react-dom";

/* Designed dropdown used instead of the browser's own <select> list.
   • Phones: a sheet slides up from the bottom with big, easy rows.
   • Larger screens: a list pops up under the box and always stays on screen.
   Works controlled (value + onChange) or inside a plain <form> (name + defaultValue). */

export type PickerOption = { value: string; label: string; hint?: string; disabled?: boolean };

export const DEFAULT_TRIGGER =
  "w-full rounded-xl border border-ink/15 bg-paper px-3.5 py-2.5 text-sm text-ink outline-none transition-colors hover:border-ink/30 focus-visible:border-brand focus-visible:ring-2 focus-visible:ring-brand/15";

const norm = (o: string | PickerOption): PickerOption => (typeof o === "string" ? { value: o, label: o } : o);

function Chevron({ open, light }: { open: boolean; light?: boolean }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={`h-4 w-4 shrink-0 ${light ? "opacity-80" : "text-ink/45"} transition-transform duration-200 ${open ? "rotate-180" : ""}`}>
      <path d="m6 9 6 6 6-6" />
    </svg>
  );
}
function Check() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="h-4 w-4 shrink-0">
      <path d="m5 12.5 4.5 4.5L19 7.5" />
    </svg>
  );
}

export default function Picker({
  options: raw,
  value: controlled,
  defaultValue,
  onChange,
  label,
  placeholder = "Choose an option",
  name,
  required,
  disabled,
  id,
  className = DEFAULT_TRIGGER,
  wrapperClassName = "",
  searchable,
  menu,
}: {
  options: readonly (string | PickerOption)[];
  value?: string;
  defaultValue?: string;
  onChange?: (v: string) => void;
  /** Screen-reader name and the title of the phone sheet. */
  label: string;
  placeholder?: string;
  /** Sends the value with a normal <form> submit. */
  name?: string;
  required?: boolean;
  disabled?: boolean;
  id?: string;
  /** Look of the closed box (border, padding, size, radius). */
  className?: string;
  wrapperClassName?: string;
  /** Show a search box in the list. On by default for long lists. */
  searchable?: boolean;
  /** Action menu: the box always shows `placeholder` and every pick fires onChange. */
  menu?: boolean;
}) {
  const options = useMemo(() => raw.map(norm), [raw]);
  const [inner, setInner] = useState(defaultValue ?? "");
  const value = menu ? "" : (controlled ?? inner);
  const current = options.find((o) => o.value === value);
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const listId = useId();

  const close = useCallback(() => {
    setOpen(false);
    triggerRef.current?.focus();
  }, []);
  const pick = (v: string) => {
    if (controlled === undefined) setInner(v);
    close();
    if (menu || v !== value) onChange?.(v);
  };

  const onTriggerKey = (e: ReactKeyboardEvent) => {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      setOpen(true);
    }
  };

  return (
    <div className={`relative min-w-0 ${wrapperClassName}`}>
      <button
        ref={triggerRef}
        id={id}
        type="button"
        disabled={disabled}
        onClick={() => setOpen((o) => !o)}
        onKeyDown={onTriggerKey}
        aria-haspopup={menu ? "menu" : "listbox"}
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        aria-label={menu ? label : `${label}: ${current?.label ?? placeholder}`}
        className={`${className} flex cursor-pointer items-center justify-between gap-2 text-left disabled:cursor-not-allowed disabled:opacity-55 ${open ? "!border-brand ring-2 ring-brand/15" : ""}`}
      >
        <span className={`min-w-0 truncate ${current || menu ? "" : "text-ink/40"}`}>{current?.label ?? placeholder}</span>
        <Chevron open={open} light={menu} />
      </button>
      {name && (
        // Carries the value in form submits; `required` makes the browser stop an empty submit.
        <input
          tabIndex={-1}
          aria-hidden="true"
          name={name}
          value={value}
          required={required}
          onChange={() => {}}
          onFocus={() => triggerRef.current?.focus()}
          className="pointer-events-none absolute inset-x-0 bottom-0 h-px w-full opacity-0"
        />
      )}
      {open && (
        <List
          id={listId}
          anchorRef={triggerRef}
          options={options}
          value={value}
          label={label}
          searchable={searchable ?? options.length > 9}
          onPick={pick}
          onClose={close}
        />
      )}
    </div>
  );
}

function List({
  id,
  anchorRef,
  options,
  value,
  label,
  searchable,
  onPick,
  onClose,
}: {
  id: string;
  anchorRef: RefObject<HTMLElement | null>;
  options: PickerOption[];
  value: string;
  label: string;
  searchable: boolean;
  onPick: (v: string) => void;
  onClose: () => void;
}) {
  const [phone] = useState(() => window.matchMedia("(max-width: 639px)").matches);
  const [q, setQ] = useState("");
  const shown = useMemo(() => {
    const t = q.trim().toLowerCase();
    return t ? options.filter((o) => `${o.label} ${o.hint ?? ""}`.toLowerCase().includes(t)) : options;
  }, [options, q]);
  const [active, setActive] = useState(() => Math.max(0, options.findIndex((o) => o.value === value)));
  const [pos, setPos] = useState<{ top: number; left: number; width: number; maxH: number } | null>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);
  const typed = useRef({ text: "", at: 0 });

  // Pop-up position: under the box (or above if there's more room there), inside the window.
  useLayoutEffect(() => {
    const anchor = anchorRef.current;
    if (phone || !anchor) return;
    const place = () => {
      const r = anchor.getBoundingClientRect();
      const gap = 6;
      const below = window.innerHeight - r.bottom - gap * 2;
      const above = r.top - gap * 2;
      const want = Math.min(boxRef.current?.scrollHeight ?? 320, 340);
      const up = below < Math.min(want, 220) && above > below;
      const maxH = Math.max(140, Math.min(340, up ? above : below));
      const h = Math.min(want, maxH);
      const width = Math.min(Math.max(r.width, 200), window.innerWidth - gap * 2);
      const left = Math.max(gap, Math.min(r.left, window.innerWidth - width - gap));
      setPos({ top: up ? r.top - h - gap : r.bottom + gap, left, width, maxH });
    };
    place();
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    return () => {
      window.removeEventListener("resize", place);
      window.removeEventListener("scroll", place, true);
    };
  }, [phone, anchorRef, shown.length]);

  // Close on outside click / Escape; lock page scroll behind the phone sheet.
  useEffect(() => {
    const onDown = (e: MouseEvent | TouchEvent) => {
      const t = e.target as Node;
      if (boxRef.current?.contains(t) || anchorRef.current?.contains(t)) return;
      onClose();
    };
    document.addEventListener("mousedown", onDown);
    const html = document.documentElement;
    const prev = html.style.overflow;
    if (phone) html.style.overflow = "hidden";
    (searchable ? searchRef.current : listRef.current)?.focus({ preventScroll: true });
    return () => {
      document.removeEventListener("mousedown", onDown);
      html.style.overflow = prev;
    };
  }, [onClose, phone, anchorRef, searchable]);

  // Keep the highlighted row in view.
  useEffect(() => {
    listRef.current?.querySelector<HTMLElement>(`[data-i="${active}"]`)?.scrollIntoView({ block: "nearest" });
  }, [active]);

  const move = (from: number, dir: 1 | -1) => {
    for (let i = 1; i <= shown.length; i++) {
      const n = (from + dir * i + shown.length) % shown.length;
      if (!shown[n].disabled) return n;
    }
    return from;
  };
  const onKey = (e: ReactKeyboardEvent) => {
    if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      onClose();
    } else if (e.key === "Tab") onClose();
    else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      setActive((a) => move(a, e.key === "ArrowDown" ? 1 : -1));
    } else if (e.key === "Home" || e.key === "End") {
      e.preventDefault();
      setActive(e.key === "Home" ? move(-1, 1) : move(shown.length, -1));
    } else if (e.key === "Enter" || (e.key === " " && !searchable)) {
      e.preventDefault();
      const o = shown[active];
      if (o && !o.disabled) onPick(o.value);
    } else if (!searchable && e.key.length === 1 && /\S/.test(e.key)) {
      // Type-ahead: jump to the first option starting with the typed letters.
      const now = Date.now();
      const t = (now - typed.current.at < 700 ? typed.current.text : "") + e.key.toLowerCase();
      typed.current = { text: t, at: now };
      const i = shown.findIndex((o) => !o.disabled && o.label.toLowerCase().startsWith(t));
      if (i >= 0) setActive(i);
    }
  };

  const rows = (
    <ul
      ref={listRef}
      id={id}
      role="listbox"
      tabIndex={-1}
      aria-label={label}
      aria-activedescendant={shown[active] ? `${id}-${active}` : undefined}
      onKeyDown={onKey}
      className={`outline-none ${phone ? "px-2 pb-2" : "p-1.5"}`}
    >
      {shown.map((o, i) => {
        const sel = o.value === value;
        return (
          <li
            key={o.value}
            id={`${id}-${i}`}
            data-i={i}
            role="option"
            aria-selected={sel}
            aria-disabled={o.disabled || undefined}
            onMouseEnter={() => !o.disabled && setActive(i)}
            onClick={() => !o.disabled && onPick(o.value)}
            className={`flex items-center gap-3 rounded-xl transition-colors ${phone ? "min-h-[3.25rem] px-4 py-3 text-[15px]" : "px-3 py-2 text-sm"} ${
              o.disabled ? "cursor-not-allowed text-ink/30" : "cursor-pointer"
            } ${sel ? "font-semibold text-brand" : o.disabled ? "" : "text-ink"} ${i === active && !o.disabled ? (sel ? "bg-brand/[0.1]" : "bg-ink/[0.05]") : sel ? "bg-brand/[0.06]" : ""}`}
          >
            <span className="min-w-0 flex-1">
              <span className="block truncate">{o.label}</span>
              {o.hint && <span className="mt-0.5 block truncate text-xs font-normal text-ink/50">{o.hint}</span>}
            </span>
            {sel ? (
              <span className="text-brand">
                <Check />
              </span>
            ) : (
              phone && <span className="h-4 w-4 shrink-0" aria-hidden="true" />
            )}
          </li>
        );
      })}
      {!shown.length && <li className="px-4 py-6 text-center text-sm text-ink/50">Nothing matches &ldquo;{q}&rdquo;</li>}
    </ul>
  );

  const search = searchable && (
    <div className={phone ? "px-4 pb-2" : "border-b border-ink/10 p-2"}>
      <input
        ref={searchRef}
        value={q}
        onChange={(e) => {
          setQ(e.target.value);
          setActive(0);
        }}
        onKeyDown={onKey}
        placeholder="Search"
        aria-label={`Search ${label}`}
        aria-controls={id}
        className="w-full rounded-lg border border-ink/15 bg-paper px-3 py-2 text-sm text-ink outline-none placeholder:text-ink/40 focus:border-brand focus:ring-2 focus:ring-brand/15"
      />
    </div>
  );

  if (phone)
    return createPortal(
      <div className="fixed inset-0 z-[400] flex flex-col justify-end">
        <button type="button" aria-label="Close" tabIndex={-1} onClick={onClose} className="absolute inset-0 animate-[fade-in_.15s_ease-out] bg-ink/45" />
        <div ref={boxRef} role="dialog" aria-modal="true" aria-label={label} className="relative flex max-h-[85dvh] animate-[sheet-up_.22s_cubic-bezier(.2,.8,.2,1)] flex-col rounded-t-3xl bg-paper shadow-2xl">
          <span className="mx-auto mt-2.5 h-1.5 w-10 shrink-0 rounded-full bg-ink/15" aria-hidden="true" />
          <div className="flex items-center justify-between gap-3 px-5 pb-3 pt-3">
            <p className="truncate font-display text-base font-semibold text-ink">{label}</p>
            <button type="button" onClick={onClose} aria-label="Close" className="grid h-9 w-9 shrink-0 cursor-pointer place-items-center rounded-full bg-ink/[0.06] text-ink/60">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" aria-hidden="true" className="h-4 w-4">
                <path d="M6 6l12 12M18 6 6 18" />
              </svg>
            </button>
          </div>
          {search}
          <div className="overflow-y-auto overscroll-contain pb-[max(0.75rem,env(safe-area-inset-bottom))]">{rows}</div>
        </div>
      </div>,
      document.body,
    );

  return createPortal(
    <div
      ref={boxRef}
      style={{ top: pos?.top ?? -9999, left: pos?.left ?? -9999, width: pos?.width, maxHeight: pos?.maxH ?? 340 }}
      className="fixed z-[400] flex animate-[fade-in_.12s_ease-out] flex-col overflow-hidden rounded-2xl bg-paper shadow-[0_18px_45px_-12px_rgba(20,20,40,0.32)] ring-1 ring-ink/10"
    >
      {search}
      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">{rows}</div>
    </div>,
    document.body,
  );
}
