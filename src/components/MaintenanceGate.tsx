"use client";

import Image from "next/image";
import { usePathname } from "next/navigation";
import { useEffect } from "react";
import { useStoreSettings } from "@/lib/store-settings";
import { PHONE_DISPLAY, PHONE_E164, whatsappLink } from "@/lib/site";

/* Admin → Settings → Maintenance mode: every page (except the admin and printouts)
   is covered by "We'll be back soon". Checked live, so it switches on and off
   without a new upload. */
export default function MaintenanceGate() {
  const pathname = usePathname() ?? "/";
  const { maintenance } = useStoreSettings();
  const exempt = pathname.startsWith("/admin") || pathname.startsWith("/print");
  const on = maintenance && !exempt;

  useEffect(() => {
    if (!on) return;
    const html = document.documentElement;
    const prev = html.style.overflow;
    html.style.overflow = "hidden";
    return () => {
      html.style.overflow = prev;
    };
  }, [on]);

  if (!on) return null;
  return (
    <div role="alertdialog" aria-modal="true" aria-labelledby="maintenance-title" className="fixed inset-0 z-[1000] grid place-items-center overflow-y-auto bg-paper px-6 py-10">
      <div className="flex max-w-md flex-col items-center text-center">
        <Image src="/spinning-top-logo.jpg" alt="Spinning Top Drycleaners and Launderers" width={1168} height={424} className="h-12 w-auto" />
        <h1 id="maintenance-title" className="mt-8 font-display text-2xl font-semibold tracking-tight sm:text-3xl">
          We&rsquo;ll be back soon
        </h1>
        <p className="mt-3 text-sm leading-relaxed text-ink/60">
          Our website is getting a quick update. Our outlets are open as usual — reach us on WhatsApp or by phone.
        </p>
        <div className="mt-7 flex w-full flex-col gap-3 sm:flex-row">
          <a
            href={whatsappLink("Hello Spinning Top, I'd like to make an enquiry.")}
            target="_blank"
            rel="noopener"
            className="flex flex-1 items-center justify-center rounded-full bg-[#25D366] py-3 text-sm font-bold text-white transition-colors hover:bg-[#1EBE5A]"
          >
            Chat on WhatsApp
          </a>
          <a href={`tel:${PHONE_E164}`} className="flex flex-1 items-center justify-center rounded-full border border-ink/15 py-3 text-sm font-bold text-ink transition-colors hover:border-ink/35">
            Call {PHONE_DISPLAY}
          </a>
        </div>
      </div>
    </div>
  );
}
