"use client";

import Image from "next/image";
import { useEffect, useState } from "react";

/* Mobile "Install the app" banner at the very top of the home page (above the menu).
   • Android / Chrome: "Install" opens the browser's own install prompt.
   • iPhone / iPad (Safari): "Install" shows how to Add to Home Screen.
   • Hidden on desktop, when the site is already installed, and for 14 days after ✕.
   Opening and closing animate the banner's height, so the menu and page below slide
   smoothly into place instead of jumping. */

type InstallPromptEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: "accepted" | "dismissed" }> };

const KEY = "st_install_dismissed";
const SNOOZE_MS = 14 * 24 * 60 * 60 * 1000;
const ANIM_MS = 400;

const dismissedRecently = () => {
  try {
    return Date.now() - Number(localStorage.getItem(KEY) ?? 0) < SNOOZE_MS;
  } catch {
    return false;
  }
};
const remember = () => {
  try {
    localStorage.setItem(KEY, String(Date.now()));
  } catch {
    /* private mode: just close for now */
  }
};
const isInstalled = () =>
  window.matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
const isIos = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);

export default function InstallBanner() {
  const [mode, setMode] = useState<"prompt" | "ios" | null>(null);
  const [deferred, setDeferred] = useState<InstallPromptEvent | null>(null);
  const [open, setOpen] = useState(false); // drives the height animation
  const [iosHelp, setIosHelp] = useState(false);

  useEffect(() => {
    if (isInstalled() || dismissedRecently()) return;
    let raf = 0;
    const show = (m: "prompt" | "ios") => {
      setMode(m);
      // Mount closed, then open on the next frame so the slide-down animates.
      raf = requestAnimationFrame(() => requestAnimationFrame(() => setOpen(true)));
    };
    const onPrompt = (e: Event) => {
      e.preventDefault(); // keep Chrome's mini-bar away; we show our own banner
      setDeferred(e as InstallPromptEvent);
      show("prompt");
    };
    const onInstalled = () => setOpen(false);
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    // iPhone has no install prompt event — show the banner with instructions instead.
    const t = isIos() ? setTimeout(() => show("ios"), 600) : undefined;
    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
      cancelAnimationFrame(raf);
      if (t) clearTimeout(t);
    };
  }, []);

  function close() {
    remember();
    setOpen(false);
    setTimeout(() => setMode(null), ANIM_MS);
  }

  async function install() {
    if (mode === "ios") return setIosHelp((v) => !v);
    if (!deferred) return;
    await deferred.prompt();
    const { outcome } = await deferred.userChoice;
    setDeferred(null);
    if (outcome === "accepted") close();
  }

  if (!mode) return null;

  return (
    // grid-rows 0fr ↔ 1fr animates the real height, so the hero moves with it.
    <div
      className="grid transition-[grid-template-rows,opacity] ease-out motion-reduce:transition-none md:hidden"
      style={{ gridTemplateRows: open ? "1fr" : "0fr", opacity: open ? 1 : 0, transitionDuration: `${ANIM_MS}ms` }}
      aria-hidden={!open}
    >
      <div className="min-h-0 overflow-hidden">
        <div role="region" aria-label="Install the Spinning Top app" className="border-b border-ink/10 bg-paper">
          <div className="flex items-center gap-3 px-4 py-3">
            <Image src="/icon-192.png" alt="" width={40} height={40} className="h-10 w-10 shrink-0 rounded-xl shadow-sm ring-1 ring-ink/10" />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-semibold text-ink">Get the Spinning Top app</p>
              <p className="truncate text-xs text-ink/55">Book, shop and track orders faster.</p>
            </div>
            <button
              type="button"
              onClick={() => void install()}
              tabIndex={open ? 0 : -1}
              className="shrink-0 cursor-pointer rounded-full bg-brand px-4 py-2 text-xs font-bold text-paper transition-colors hover:bg-brand-deep"
            >
              Install
            </button>
            <button
              type="button"
              onClick={close}
              tabIndex={open ? 0 : -1}
              aria-label="Close"
              className="-mr-1 grid h-8 w-8 shrink-0 cursor-pointer place-items-center rounded-full text-ink/50 transition-colors hover:bg-ink/[0.06] hover:text-ink"
            >
              <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth={2} aria-hidden="true">
                <path strokeLinecap="round" d="M6 6l12 12M18 6 6 18" />
              </svg>
            </button>
          </div>
          {mode === "ios" && iosHelp && (
            <p className="px-4 pb-3 text-xs leading-relaxed text-ink/65">
              Tap the <strong className="font-semibold text-ink">Share</strong> button{" "}
              <svg viewBox="0 0 24 24" className="inline h-4 w-4 -translate-y-px text-brand" fill="none" stroke="currentColor" strokeWidth={2} aria-hidden="true">
                <path strokeLinecap="round" strokeLinejoin="round" d="M12 3v12m0-12-4 4m4-4 4 4M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7" />
              </svg>{" "}
              at the bottom of Safari, then <strong className="font-semibold text-ink">Add to Home Screen</strong>.
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
