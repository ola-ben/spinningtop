"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { normalizeCode, type CouponCheck } from "@/lib/coupons";
import { formatNaira } from "@/lib/shop-data";
import Busy from "@/components/Busy";

export type AppliedCoupon = Extract<CouponCheck, { ok: true }>;

type Toast = { id: number; ok: boolean; text: string };
let toastId = 1;

/* Coupon code box — used at shop checkout, on the service booking form and at the
   point of sale. `check` asks the database whether the code works (coupons.sql);
   the real discount is worked out again when the order is saved.
   Every Apply shows a toast: green when the coupon works, red when it doesn't. */
export default function CouponField({
  applied,
  onApply,
  check,
  note,
}: {
  applied: AppliedCoupon | null;
  onApply: (c: AppliedCoupon | null) => void;
  check: (code: string) => Promise<CouponCheck>;
  /** Shown under an applied coupon, e.g. "Staff will take this off your quote." */
  note?: string;
}) {
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [toast, setToast] = useState<Toast | null>(null);

  // Each toast hides itself after a few seconds.
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 3500);
    return () => clearTimeout(t);
  }, [toast]);

  const notify = (ok: boolean, text: string) => setToast({ id: toastId++, ok, text });

  async function apply() {
    const c = normalizeCode(code);
    if (!c) {
      setError("Enter a coupon code.");
      return notify(false, "Enter a coupon code.");
    }
    setBusy(true);
    setError("");
    const res = await check(c);
    setBusy(false);
    if (!res.ok) {
      setError(res.message);
      return notify(false, res.message);
    }
    onApply(res);
    setCode("");
    notify(true, `Coupon ${res.code} applied${res.label ? ` · ${res.label}` : ""}${res.discount > 0 ? ` (−${formatNaira(res.discount)})` : ""}`);
  }

  const toastEl =
    toast &&
    typeof document !== "undefined" &&
    createPortal(
      <div
        key={toast.id}
        role={toast.ok ? "status" : "alert"}
        aria-live="polite"
        className={`fixed inset-x-4 bottom-6 z-[300] mx-auto flex max-w-sm items-center gap-2.5 rounded-2xl px-4 py-3 text-sm font-medium text-white shadow-lg ${
          toast.ok ? "bg-emerald-600" : "bg-red-600"
        }`}
      >
        <span aria-hidden="true" className="grid h-5 w-5 shrink-0 place-items-center rounded-full bg-white/20 text-xs font-bold">
          {toast.ok ? "✓" : "!"}
        </span>
        <span className="min-w-0">{toast.text}</span>
      </div>,
      document.body,
    );

  if (applied) {
    return (
      <>
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-sm">
          <div className="flex items-center justify-between gap-3">
            <p className="min-w-0 text-emerald-800">
              <span className="font-mono font-bold">{applied.code}</span>
              <span className="text-emerald-700"> · {applied.label}</span>
            </p>
            <button
              type="button"
              onClick={() => {
                onApply(null);
                notify(true, `Coupon ${applied.code} removed`);
              }}
              className="shrink-0 cursor-pointer text-xs font-semibold text-emerald-800 underline-offset-2 hover:underline"
            >
              Remove
            </button>
          </div>
          {note && <p className="mt-1 text-xs text-emerald-700">{note}</p>}
        </div>
        {toastEl}
      </>
    );
  }

  return (
    <div>
      <div className="flex gap-2">
        <input
          value={code}
          onChange={(e) => {
            setCode(e.target.value.toUpperCase());
            setError("");
          }}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              void apply();
            }
          }}
          placeholder="Coupon code"
          aria-label="Coupon code"
          aria-invalid={!!error}
          autoCapitalize="characters"
          autoComplete="off"
          maxLength={30}
          className={`min-w-0 flex-1 rounded-xl border bg-paper px-3.5 py-2.5 font-mono text-sm uppercase text-ink outline-none placeholder:font-sans placeholder:normal-case placeholder:text-ink/40 focus:ring-2 ${
            error ? "border-red-400 focus:border-red-500 focus:ring-red-100" : "border-ink/15 focus:border-brand focus:ring-brand/15"
          }`}
        />
        <button
          type="button"
          disabled={busy}
          onClick={() => void apply()}
          className="shrink-0 cursor-pointer rounded-xl bg-ink px-4 text-sm font-semibold text-paper transition-colors hover:bg-brand disabled:cursor-wait disabled:opacity-60"
        >
          {busy ? <Busy text="Checking" /> : "Apply"}
        </button>
      </div>
      {toastEl}
    </div>
  );
}
