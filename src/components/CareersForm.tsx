"use client";

import { useRef, useState, type FormEvent, type ReactNode } from "react";
import Busy from "@/components/Busy";
import { CV_ACCEPT, DEPARTMENTS, checkCv, submitApplication } from "@/lib/careers";

const input =
  "w-full rounded-xl border border-ink/15 bg-ink/[0.02] px-4 py-3 text-sm text-ink outline-none transition-colors placeholder:text-ink/35 focus:border-brand focus:bg-paper focus:ring-2 focus:ring-brand/15";

function Field({ label, required, hint, className = "", children }: { label: string; required?: boolean; hint?: string; className?: string; children: ReactNode }) {
  return (
    <label className={`block ${className}`}>
      <span className="text-sm font-semibold text-ink/80">
        {label}
        {required && <span className="text-red-600">*</span>}
      </span>
      {hint && <span className="block text-xs italic text-ink/45">{hint}</span>}
      <span className="mt-1.5 block">{children}</span>
    </label>
  );
}

/* CV submission form on /careers. Saved to Supabase (supabase/careers.sql). */
export default function CareersForm() {
  const [cv, setCv] = useState<File | null>(null);
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);
  const [done, setDone] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  function pickCv(file: File | undefined) {
    if (!file) return;
    const bad = checkCv(file);
    if (bad) {
      setError(bad);
      if (fileRef.current) fileRef.current.value = "";
      return;
    }
    setError("");
    setCv(file);
  }

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const d = new FormData(e.currentTarget);
    const get = (k: string) => String(d.get(k) ?? "").trim();
    const app = {
      firstName: get("firstName"),
      lastName: get("lastName"),
      phone: get("phone"),
      email: get("email"),
      address: get("address"),
      department: get("department"),
      experience: get("experience"),
      cv,
    };
    if (!app.firstName || !app.lastName) return setError("Enter your first and last name.");
    if (app.phone.replace(/\D/g, "").length < 10) return setError("Enter a phone number we can call.");
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(app.email)) return setError("Enter a valid email address.");
    if (!cv) return setError("Upload your CV (PDF or Word, max 1 MB).");

    setError("");
    setPending(true);
    const res = await submitApplication(app);
    setPending(false);
    if (res.error) return setError(res.error);
    setDone(true);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  if (done) {
    return (
      <div className="mt-10 rounded-2xl border border-ink/10 p-8 text-center">
        <span className="mx-auto grid h-14 w-14 place-items-center rounded-full bg-emerald-50 text-emerald-600">
          <svg viewBox="0 0 24 24" className="h-7 w-7" fill="none" stroke="currentColor" strokeWidth={2.5} aria-hidden="true">
            <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
          </svg>
        </span>
        <p className="mt-4 font-display text-xl font-semibold">Thank you — your application has been sent</p>
        <p className="mx-auto mt-2 max-w-md text-sm text-ink/60">
          Our team will review your details and CV. If there&rsquo;s a suitable opening, we&rsquo;ll contact you by phone or email.
        </p>
      </div>
    );
  }

  return (
    <form onSubmit={onSubmit} noValidate className="mt-10 grid gap-5 sm:grid-cols-2">
      <Field label="First Name" required>
        <input name="firstName" autoComplete="given-name" maxLength={80} className={input} />
      </Field>
      <Field label="Last Name" required>
        <input name="lastName" autoComplete="family-name" maxLength={80} className={input} />
      </Field>
      <Field label="Phone Number" required>
        <input name="phone" type="tel" autoComplete="tel" maxLength={40} placeholder="0803 123 4567" className={input} />
      </Field>
      <Field label="Email" required>
        <input name="email" type="email" autoComplete="email" maxLength={200} placeholder="you@example.com" className={input} />
      </Field>
      <Field label="Home Address" className="sm:col-span-2">
        <textarea name="address" rows={4} maxLength={500} autoComplete="street-address" className={`${input} resize-none`} />
      </Field>
      <Field label="Department">
        <select name="department" defaultValue="" className={`${input} cursor-pointer`}>
          <option value="">Select an option</option>
          {DEPARTMENTS.map((d) => (
            <option key={d} value={d}>
              {d}
            </option>
          ))}
        </select>
      </Field>
      <Field label="Experience">
        <input name="experience" maxLength={200} placeholder="e.g. 3 years in dry cleaning" className={input} />
      </Field>

      <div className="sm:col-span-2">
        <p className="text-sm font-semibold text-ink/80">
          Upload your CV<span className="text-red-600">*</span>
        </p>
        <p className="text-xs italic text-ink/45">.docx or .pdf. Max file size: 1MB</p>
        <input ref={fileRef} type="file" accept={CV_ACCEPT} onChange={(e) => pickCv(e.target.files?.[0])} className="sr-only" id="cv" />
        <div className="mt-2 flex flex-wrap items-center gap-3">
          <label
            htmlFor="cv"
            className="inline-flex cursor-pointer items-center gap-2 rounded-xl bg-brand px-5 py-2.5 text-sm font-bold text-paper transition-colors hover:bg-brand-deep"
          >
            <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth={2} aria-hidden="true">
              <path strokeLinecap="round" strokeLinejoin="round" d="M7 18a4.5 4.5 0 0 1-.6-8.96A6 6 0 0 1 18 8.5a4 4 0 0 1-.5 7.97M12 12v8m0-8-3 3m3-3 3 3" />
            </svg>
            {cv ? "Change file" : "Upload"}
          </label>
          {cv && (
            <span className="inline-flex items-center gap-2 rounded-full bg-tint py-1.5 pl-3 pr-1.5 text-sm text-ink">
              <span className="max-w-[14rem] truncate">{cv.name}</span>
              <span className="text-xs text-ink/45">{Math.max(1, Math.round(cv.size / 1024))} KB</span>
              <button
                type="button"
                onClick={() => {
                  setCv(null);
                  if (fileRef.current) fileRef.current.value = "";
                }}
                aria-label="Remove CV"
                className="grid h-6 w-6 cursor-pointer place-items-center rounded-full text-ink/55 hover:bg-ink/10"
              >
                ×
              </button>
            </span>
          )}
        </div>
      </div>

      {error && (
        <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700 sm:col-span-2">
          {error}
        </p>
      )}

      <div className="flex justify-end sm:col-span-2">
        <button
          type="submit"
          disabled={pending}
          className="rounded-xl bg-brand px-7 py-3 text-sm font-bold text-paper shadow-md shadow-brand/15 transition-colors hover:bg-brand-deep disabled:cursor-wait disabled:opacity-70"
        >
          {pending ? <Busy text="Sending" /> : "Submit Form"}
        </button>
      </div>
    </form>
  );
}
