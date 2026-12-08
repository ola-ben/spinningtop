"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";

/* Custom hover labels for the whole admin, shown instantly (no browser delay).
   Any element with a `title` (or `data-tip`) inside the admin gets one. The title is
   moved to data-tip on first hover so the browser's own grey tooltip never appears.
   Items in the sidebar show their label to the right; everything else above
   (or below when there's no room). Mouse / pen only — touch taps are left alone. */

type Tip = { text: string; x: number; y: number; side: "right" | "top" | "bottom" };

export default function AdminTooltip() {
  const [tip, setTip] = useState<Tip | null>(null);
  const current = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const hide = () => {
      current.current = null;
      setTip(null);
    };
    const show = (el: HTMLElement) => {
      if (el.hasAttribute("title")) {
        const t = el.getAttribute("title");
        el.removeAttribute("title");
        if (t) el.dataset.tip = t;
      }
      const text = el.dataset.tip;
      if (!text) return hide();
      current.current = el;
      const r = el.getBoundingClientRect();
      if (el.closest("aside") && r.right + 220 < window.innerWidth) {
        setTip({ text, side: "right", x: r.right + 10, y: r.top + r.height / 2 });
      } else {
        const side = r.top > 48 ? "top" : "bottom";
        setTip({ text, side, x: r.left + r.width / 2, y: side === "top" ? r.top - 8 : r.bottom + 8 });
      }
    };
    const over = (e: PointerEvent) => {
      if (e.pointerType === "touch") return;
      const el = (e.target as Element | null)?.closest?.<HTMLElement>(".admin-shell [title], .admin-shell [data-tip]");
      if (el === current.current) return;
      if (el) show(el);
      else hide();
    };
    const focus = (e: FocusEvent) => {
      const el = (e.target as Element | null)?.closest?.<HTMLElement>(".admin-shell [title], .admin-shell [data-tip]");
      if (el && el.matches(":focus-visible")) show(el);
    };
    document.addEventListener("pointerover", over);
    document.addEventListener("focusin", focus);
    document.addEventListener("focusout", hide);
    document.addEventListener("pointerdown", hide);
    window.addEventListener("scroll", hide, true);
    window.addEventListener("blur", hide);
    return () => {
      document.removeEventListener("pointerover", over);
      document.removeEventListener("focusin", focus);
      document.removeEventListener("focusout", hide);
      document.removeEventListener("pointerdown", hide);
      window.removeEventListener("scroll", hide, true);
      window.removeEventListener("blur", hide);
    };
  }, []);

  // Keep a centred label inside the window (measured width, then clamp the centre).
  const boxRef = useRef<HTMLDivElement>(null);
  const [w, setW] = useState(0);
  useEffect(() => {
    const b = boxRef.current;
    setTimeout(() => setW(b ? b.offsetWidth : 0));
  }, [tip]);
  const nudge = tip && tip.side !== "right" && w ? Math.min(Math.max(tip.x, w / 2 + 8), window.innerWidth - w / 2 - 8) - tip.x : 0;

  if (!tip) return null;
  const place =
    tip.side === "right"
      ? { left: tip.x, top: tip.y, transform: "translateY(-50%)" }
      : { left: tip.x + nudge, top: tip.y, transform: `translate(-50%, ${tip.side === "top" ? "-100%" : "0"})` };

  return createPortal(
    <div ref={boxRef} role="tooltip" style={place} className="pointer-events-none fixed z-[500] max-w-[16rem]">
      <div className="relative rounded-lg bg-ink px-2.5 py-1.5 text-xs font-medium leading-snug text-paper shadow-lg shadow-ink/20">
        {tip.text}
        <span
          aria-hidden="true"
          className={`absolute h-2 w-2 rotate-45 bg-ink ${
            tip.side === "right" ? "-left-1 top-1/2 -translate-y-1/2" : tip.side === "top" ? "-bottom-1 left-1/2 -translate-x-1/2" : "-top-1 left-1/2 -translate-x-1/2"
          }`}
          style={tip.side === "right" ? undefined : { marginLeft: -nudge }}
        />
      </div>
    </div>,
    document.body,
  );
}
