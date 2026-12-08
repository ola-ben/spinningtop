"use client";

import { useEffect, useSyncExternalStore, type ReactNode } from "react";
import { createPortal } from "react-dom";

/* Pop-up panel for header menus (account, help, notifications).
   • Larger screens: the usual panel under the button (`panelClassName` places it).
   • Phones: a sheet that slides up from the bottom, like the dropdowns.
   The sheet carries data-sheet so "click outside to close" handlers can ignore it. */

const PHONE = "(max-width: 639px)";
const subscribe = (cb: () => void) => {
  const m = window.matchMedia(PHONE);
  m.addEventListener("change", cb);
  return () => m.removeEventListener("change", cb);
};
export function useIsPhone() {
  return useSyncExternalStore(subscribe, () => window.matchMedia(PHONE).matches, () => false);
}

/** True when a click landed inside an open phone sheet. */
export const inSheet = (t: EventTarget | null) => !!(t as Element | null)?.closest?.("[data-sheet]");

export default function MenuSheet({
  id,
  title,
  onClose,
  panelClassName,
  children,
}: {
  id?: string;
  title: string;
  onClose: () => void;
  panelClassName: string;
  children: ReactNode;
}) {
  const phone = useIsPhone();

  useEffect(() => {
    if (!phone) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    const html = document.documentElement;
    const prev = html.style.overflow;
    html.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      html.style.overflow = prev;
    };
  }, [phone, onClose]);

  if (!phone)
    return (
      <div id={id} className={panelClassName}>
        {children}
      </div>
    );

  return createPortal(
    <div data-sheet className="fixed inset-0 z-[400] flex flex-col justify-end">
      <button type="button" aria-label="Close" tabIndex={-1} onClick={onClose} className="absolute inset-0 animate-[fade-in_.15s_ease-out] bg-ink/45" />
      <div
        id={id}
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="relative flex max-h-[85dvh] animate-[sheet-up_.22s_cubic-bezier(.2,.8,.2,1)] flex-col rounded-t-3xl bg-paper text-ink shadow-2xl"
      >
        <span className="mx-auto mt-2.5 h-1.5 w-10 shrink-0 rounded-full bg-ink/15" aria-hidden="true" />
        <div className="flex items-center justify-between gap-3 px-5 pb-2 pt-3">
          <p className="truncate font-display text-base font-semibold">{title}</p>
          <button type="button" onClick={onClose} aria-label="Close" className="grid h-9 w-9 shrink-0 cursor-pointer place-items-center rounded-full bg-ink/[0.06] text-ink/60">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" aria-hidden="true" className="h-4 w-4">
              <path d="M6 6l12 12M18 6 6 18" />
            </svg>
          </button>
        </div>
        <div className="overflow-y-auto overscroll-contain px-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-2">{children}</div>
      </div>
    </div>,
    document.body,
  );
}
