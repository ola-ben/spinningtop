"use client";

import { usePathname } from "next/navigation";
import { useEffect, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";
import Busy from "@/components/Busy";
import { dismissPrompt, promptDismissed } from "@/lib/customer-push";
import { useUser } from "@/lib/user-store";
import { BELL, HelpSheet, Svg, useOrderUpdates } from "./OrderUpdates";

/* Installed app only (opened from the Home Screen): a signed-in customer is asked
   ONCE, a few seconds after opening, to turn on order updates. "Not now" (or tapping
   outside) hides it for two weeks; it never shows on the normal website, in the admin,
   on My orders (which has its own card), or to the team. */

const STANDALONE = "(display-mode: standalone)";
const subscribe = (cb: () => void) => {
  const m = window.matchMedia(STANDALONE);
  m.addEventListener("change", cb);
  return () => m.removeEventListener("change", cb);
};
const isInstalled = () =>
  window.matchMedia(STANDALONE).matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;

export default function InstalledAppPrompt() {
  const installed = useSyncExternalStore(subscribe, isInstalled, () => false);
  const path = usePathname() ?? "";
  if (!installed || path.startsWith("/admin") || path.startsWith("/account/orders") || path.startsWith("/login")) return null;
  return <Prompt />;
}

function Prompt() {
  const user = useUser();
  const u = useOrderUpdates();
  const [phase, setPhase] = useState<"wait" | "ask" | "done" | "gone">("wait");

  // Wait a moment after opening so it doesn't jump at people.
  useEffect(() => {
    if (!user || user.staff || u.state !== "off" || phase !== "wait") return;
    const t = setTimeout(() => setPhase(promptDismissed() ? "gone" : "ask"), 2500);
    return () => clearTimeout(t);
  }, [user, u.state, phase]);

  useEffect(() => {
    if (phase !== "done") return;
    const t = setTimeout(() => setPhase("gone"), 3500);
    return () => clearTimeout(t);
  }, [phase]);

  const later = () => {
    dismissPrompt();
    setPhase("gone");
  };

  if (u.help) return <HelpSheet kind={u.help} onClose={() => u.setHelp(null)} />;
  if (phase !== "ask" && phase !== "done") return null;

  return createPortal(
    <div className="fixed inset-0 z-[390] flex items-end justify-center sm:items-center sm:p-4">
      <button type="button" aria-label="Not now" tabIndex={-1} onClick={later} className="absolute inset-0 animate-[fade-in_.2s_ease-out] bg-ink/45" />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="app-updates-title"
        className="relative w-full max-w-md animate-[sheet-up_.3s_cubic-bezier(.2,.8,.2,1)] overflow-hidden rounded-t-3xl bg-paper text-ink shadow-2xl sm:rounded-3xl"
      >
        {phase === "done" ? (
          <div className="flex flex-col items-center px-6 pb-[max(2rem,env(safe-area-inset-bottom))] pt-10 text-center sm:pb-10">
            <span className="grid h-16 w-16 place-items-center rounded-full bg-emerald-500 text-paper shadow-lg shadow-emerald-500/30">
              <Svg d="m4.5 12.75 6 6 9-13.5" className="h-8 w-8" stroke={2.4} />
            </span>
            <h2 id="app-updates-title" className="mt-5 font-display text-xl font-semibold">You&rsquo;re all set</h2>
            <p className="mt-1.5 text-sm text-ink/60">We&rsquo;ll send your order updates to this phone.</p>
          </div>
        ) : (
          <>
            {/* Header art */}
            <div className="relative bg-gradient-to-br from-brand via-brand to-[#4b4bff] px-6 pb-14 pt-4 text-paper">
              <span className="mx-auto mb-4 block h-1.5 w-10 rounded-full bg-paper/30 sm:hidden" aria-hidden="true" />
              <span className="pointer-events-none absolute -right-8 -top-10 h-36 w-36 rounded-full bg-paper/10" aria-hidden="true" />
              <span className="pointer-events-none absolute -left-10 bottom-0 h-24 w-24 rounded-full bg-paper/[0.06]" aria-hidden="true" />
              <span className="relative mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-paper/15 sm:mt-2">
                <Svg d={BELL} className="h-7 w-7" />
                <span className="absolute right-3 top-3 h-2.5 w-2.5 rounded-full bg-accent ring-2 ring-brand" aria-hidden="true">
                  <span className="absolute inset-0 animate-ping rounded-full bg-accent" />
                </span>
              </span>
            </div>

            {/* Sample notification, overlapping the header */}
            <div className="relative -mt-9 px-6" aria-hidden="true">
              <div className="rounded-2xl bg-paper p-3 shadow-xl ring-1 ring-ink/[0.06]">
                <div className="flex items-start gap-2.5">
                  <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-brand text-[11px] font-bold text-paper">ST</span>
                  <div className="min-w-0 flex-1">
                    <p className="flex items-center justify-between gap-2 text-[11px] text-ink/45">
                      <span className="font-semibold uppercase tracking-wide">Spinning Top</span>
                      now
                    </p>
                    <p className="mt-0.5 text-[13px] font-semibold">Ready for pickup 🎉</p>
                    <p className="truncate text-xs text-ink/55">Your order is ready at our outlet.</p>
                  </div>
                </div>
              </div>
            </div>

            <div className="px-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] pt-5 text-center sm:pb-6">
              <h2 id="app-updates-title" className="font-display text-xl font-semibold tracking-tight">
                {user?.name ? `${user.name.split(" ")[0]}, stay in the loop` : "Stay in the loop"}
              </h2>
              <p className="mx-auto mt-2 max-w-xs text-sm leading-relaxed text-ink/60">
                Turn on notifications and we&rsquo;ll tell you the moment your order is confirmed, ready for pickup, out for delivery or delivered.
              </p>
              {u.error && <p className="mt-3 rounded-xl bg-red-50 px-3 py-2 text-xs text-red-700">{u.error}</p>}
              <button
                type="button"
                disabled={u.busy}
                onClick={() => void u.turnOn().then((ok) => ok && setPhase("done"))}
                className="mt-6 inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-full bg-brand py-3.5 text-sm font-bold text-paper shadow-lg shadow-brand/25 transition-colors hover:bg-brand-deep disabled:cursor-wait disabled:opacity-80"
              >
                {u.busy ? (
                  <Busy text="Turning on" />
                ) : (
                  <>
                    <Svg d={BELL} className="h-4 w-4" stroke={2} />
                    Turn on notifications
                  </>
                )}
              </button>
              <button type="button" onClick={later} className="mt-2 w-full cursor-pointer rounded-full py-3 text-sm font-semibold text-ink/55 transition-colors hover:text-ink">
                Not now
              </button>
              <p className="mt-1 text-[11px] text-ink/40">Only about your own orders. Turn off any time in My account.</p>
            </div>
          </>
        )}
      </div>
    </div>,
    document.body,
  );
}
