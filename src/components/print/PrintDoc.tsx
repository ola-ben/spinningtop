"use client";

import type { ReactNode } from "react";
import { BRANCHES, PHONE_DISPLAY } from "@/lib/site";

/* Printable business documents (receipts, invoices, reports) with the Spinning Top
   letterhead. Print / "Save as PDF" from the browser gives a clean PDF: the toolbar
   is hidden when printing and the page size follows `paper`. */

export const BUSINESS = {
  name: "Spinning Top Drycleaners & Launderers",
  phone: PHONE_DISPLAY,
  email: "admin@spinningtop.ng",
  website: "www.spinningtop.ng",
};

export type Paper = "a4" | "80mm";

export function PrintStyles({ paper }: { paper: Paper }) {
  return (
    <style>{`
      @page { size: ${paper === "80mm" ? "80mm auto" : "A4"}; margin: ${paper === "80mm" ? "4mm" : "14mm"}; }
      @media print {
        html, body { background: #fff !important; }
        .no-print { display: none !important; }
        .print-sheet { box-shadow: none !important; margin: 0 !important; border: 0 !important; max-width: none !important; width: auto !important; padding: 0 !important; }
        * { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
      }
    `}</style>
  );
}

/** Screen-only bar above the document. */
export function PrintToolbar({ children }: { children: ReactNode }) {
  return (
    <div className="no-print sticky top-0 z-10 border-b border-ink/10 bg-paper/95 backdrop-blur">
      <div className="mx-auto flex max-w-4xl flex-wrap items-center gap-2 px-4 py-3">{children}</div>
    </div>
  );
}

export const toolBtn =
  "inline-flex cursor-pointer items-center gap-2 rounded-full border border-ink/15 bg-paper px-4 py-2 text-sm font-semibold text-ink transition-colors hover:border-ink/40";
export const toolBtnOn = "border-brand bg-brand text-paper hover:border-brand";
export const toolPrimary =
  "inline-flex cursor-pointer items-center gap-2 rounded-full bg-brand px-5 py-2 text-sm font-bold text-paper transition-colors hover:bg-brand-deep";

/** Logo + business details block at the top of every document. */
export function Letterhead({ title, meta, compact = false }: { title: string; meta?: ReactNode; compact?: boolean }) {
  if (compact) {
    return (
      <header className="text-center">
        {/* eslint-disable-next-line @next/next/no-img-element -- plain img prints reliably */}
        <img src="/spinning-top-logo.jpg" alt="Spinning Top" className="mx-auto h-12 w-auto" />
        <p className="mt-1 text-[11px] font-bold">{BUSINESS.name}</p>
        {BRANCHES.map((b) => (
          <p key={b.id} className="text-[10px] leading-snug text-ink/70">
            {b.addressLines.join(", ")}
          </p>
        ))}
        <p className="text-[10px] text-ink/70">
          {BUSINESS.phone} · {BUSINESS.website}
        </p>
        <p className="mt-2 border-y border-dashed border-ink/40 py-1 text-sm font-bold tracking-widest">{title}</p>
        {meta}
      </header>
    );
  }
  return (
    <header>
      <div className="flex items-start justify-between gap-6">
        <div>
          {/* eslint-disable-next-line @next/next/no-img-element -- plain img prints reliably */}
          <img src="/spinning-top-logo.jpg" alt="Spinning Top" className="h-16 w-auto" />
          <p className="mt-2 text-sm font-bold text-ink">{BUSINESS.name}</p>
        </div>
        <div className="text-right text-[11px] leading-relaxed text-ink/70">
          {BRANCHES.map((b) => (
            <p key={b.id}>
              <span className="font-semibold text-ink">{b.name}:</span> {b.addressLines.join(", ")}
            </p>
          ))}
          <p>
            {BUSINESS.phone} · {BUSINESS.email}
          </p>
          <p>{BUSINESS.website}</p>
        </div>
      </div>
      <div className="mt-5 flex items-end justify-between gap-6 border-b-4 border-brand pb-3">
        <h1 className="text-3xl font-bold tracking-tight text-brand">{title}</h1>
        {meta && <div className="text-right text-xs text-ink/70">{meta}</div>}
      </div>
    </header>
  );
}

export function DocFooter({ note, compact = false }: { note?: string; compact?: boolean }) {
  return (
    <footer className={compact ? "mt-4 text-center text-[10px] text-ink/60" : "mt-10 border-t border-ink/15 pt-4 text-center text-[11px] text-ink/55"}>
      {note && <p className="mb-1 font-semibold text-ink/75">{note}</p>}
      <p>Better care. Easier living. Brighter futures.</p>
      <p>
        {BUSINESS.name} · {BUSINESS.website}
      </p>
    </footer>
  );
}

export function Sheet({ paper, children }: { paper: Paper; children: ReactNode }) {
  return (
    <div className="min-h-screen bg-ink/[0.05] py-6 print:bg-white print:py-0">
      <div
        className={`print-sheet mx-auto bg-paper text-ink shadow-xl ${
          paper === "80mm" ? "w-[80mm] max-w-full px-4 py-5 text-xs" : "w-full max-w-[210mm] px-10 py-10 text-sm sm:px-14"
        }`}
      >
        {children}
      </div>
    </div>
  );
}
