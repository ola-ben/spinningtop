"use client";

import Image from "next/image";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { createPortal } from "react-dom";
import ComingSoon from "@/components/ComingSoon";
import FloatingActions from "@/components/FloatingActions";
import SiteFooter from "@/components/SiteFooter";
import SiteHeader from "@/components/SiteHeader";
import Busy from "@/components/Busy";
import {
  COURSE_CATEGORIES,
  COURSE_LEVELS,
  intakeLabel,
  linkLabel,
  listPublishedCourses,
  submitEnquiry,
  type AcademyCourse,
} from "@/lib/academy";
import { formatNaira } from "@/lib/shop-data";
import { WA_MESSAGES, whatsappLink } from "@/lib/site";
import { useStoreSettings } from "@/lib/store-settings";
import { useUser } from "@/lib/user-store";

/* /academy — live from Admin → Academy (supabase/academy.sql).
   Admin → Settings → "Training Academy" off, or no published courses → "Coming soon".
   A course can be opened directly with /academy/?course=<slug> (handy for WhatsApp). */

const fee = (n: number) => (n > 0 ? formatNaira(n) : "Free");

export default function AcademyPage() {
  const { academy, loaded } = useStoreSettings();
  const [courses, setCourses] = useState<AcademyCourse[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [open, setOpen] = useState<AcademyCourse | null>(null);
  const [slow, setSlow] = useState(false);

  // Can't reach Supabase? Fall back to "Coming soon" instead of loading forever.
  useEffect(() => {
    const t = setTimeout(() => setSlow(true), 10000);
    return () => clearTimeout(t);
  }, []);

  useEffect(() => {
    if (!academy) return;
    let live = true;
    listPublishedCourses()
      .then((list) => {
        if (!live) return;
        setCourses(list);
        // Opened from a shared link? Show that course.
        const slug = new URLSearchParams(window.location.search).get("course");
        const hit = slug ? list.find((c) => c.slug === slug) : undefined;
        if (hit) setOpen(hit);
      })
      .catch(() => live && setFailed(true));
    return () => {
      live = false;
    };
  }, [academy]);

  const show = useCallback((c: AcademyCourse | null) => {
    setOpen(c);
    const url = new URL(window.location.href);
    if (c) url.searchParams.set("course", c.slug);
    else url.searchParams.delete("course");
    window.history.replaceState(window.history.state, "", url);
  }, []);

  if (loaded ? !academy || failed || (courses && courses.length === 0) : slow) return <ComingSoon page="academy" />;

  return (
    <div className="flex min-h-screen flex-col bg-paper text-ink">
      <SiteHeader />
      <main className="flex-1">
        <Hero />
        {courses ? <Catalogue courses={courses} onOpen={show} /> : <Skeleton />}
        <HelpStrip />
      </main>
      <SiteFooter />
      <FloatingActions />
      {open && <CourseDialog course={open} onClose={() => show(null)} />}
    </div>
  );
}

/* ───────────────────────── page sections ───────────────────────── */

function Hero() {
  return (
    <section className="relative overflow-hidden bg-tint">
      <div aria-hidden="true" className="pointer-events-none absolute -right-24 -top-24 h-80 w-80 rounded-full border-[28px] border-brand/[0.06] sm:h-[28rem] sm:w-[28rem]" />
      <div className="relative mx-auto max-w-7xl px-4 py-16 sm:px-6 sm:py-20">
        <p className="flex items-center gap-2.5 font-mono text-[10px] uppercase tracking-[0.25em] text-ink/70 sm:text-[11px]">
          <span className="h-1.5 w-1.5 shrink-0 rotate-45 bg-brand" />
          Spinning Top Training Academy
        </p>
        <h1 className="mt-5 max-w-3xl font-display text-[2.3rem] font-bold leading-[1.1] tracking-tight text-ink sm:text-5xl">
          Learn professional fabric care, and the skills to grow.
        </h1>
        <p className="mt-5 max-w-2xl text-base leading-relaxed text-ink/70 md:text-lg">
          Practical courses from the team behind Spinning Top. Pick a course and send an enquiry — we&rsquo;ll contact you with the next intake and how to join.
        </p>
      </div>
    </section>
  );
}

function HelpStrip() {
  return (
    <section className="bg-[#e2e5ff]">
      <div className="mx-auto flex max-w-7xl flex-col items-start justify-between gap-5 px-4 py-12 sm:px-6 md:flex-row md:items-center">
        <div>
          <h2 className="font-display text-2xl font-semibold tracking-tight text-ink">Not sure which course is right for you?</h2>
          <p className="mt-1.5 text-ink/65">Chat with us — we&rsquo;ll help you choose and tell you when the next class starts.</p>
        </div>
        <a
          href={whatsappLink(WA_MESSAGES.academy)}
          target="_blank"
          rel="noopener"
          className="inline-flex shrink-0 items-center justify-center rounded-full bg-[#25D366] px-6 py-3 text-sm font-bold text-white transition-colors hover:bg-[#1EBE5A]"
        >
          Chat on WhatsApp
        </a>
      </div>
    </section>
  );
}

function Skeleton() {
  return (
    <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6" aria-busy="true" aria-label="Loading courses">
      <div className="h-10 w-28 animate-pulse rounded-full bg-ink/[0.06]" />
      <div className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {[0, 1, 2].map((i) => (
          <div key={i} className="overflow-hidden rounded-2xl border border-ink/10">
            <div className="aspect-[16/10] animate-pulse bg-ink/[0.06]" />
            <div className="space-y-3 p-5">
              <div className="h-5 w-3/4 animate-pulse rounded bg-ink/[0.06]" />
              <div className="h-4 w-full animate-pulse rounded bg-ink/[0.04]" />
              <div className="h-6 w-24 animate-pulse rounded bg-ink/[0.06]" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

/* ───────────────────────── catalogue + filter ───────────────────────── */

type Filter = { category: string; level: string };
const NO_FILTER: Filter = { category: "All", level: "All" };
const applyFilter = (list: AcademyCourse[], f: Filter) =>
  list.filter((c) => (f.category === "All" || c.category === f.category) && (f.level === "All" || c.level === f.level));

function Catalogue({ courses, onOpen }: { courses: AcademyCourse[]; onOpen: (c: AcademyCourse) => void }) {
  const [filter, setFilter] = useState<Filter>(NO_FILTER);
  const [filterOpen, setFilterOpen] = useState(false);
  const shown = applyFilter(courses, filter);
  const active = (filter.category !== "All" ? 1 : 0) + (filter.level !== "All" ? 1 : 0);

  return (
    <section className="mx-auto max-w-7xl px-4 py-12 sm:px-6 sm:py-16" aria-label="Courses">
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => setFilterOpen(true)}
          aria-haspopup="dialog"
          className="inline-flex cursor-pointer items-center gap-2 rounded-full border border-ink/15 bg-paper px-4 py-2.5 text-sm font-semibold text-ink transition-colors hover:border-brand hover:text-brand"
        >
          <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" aria-hidden="true">
            <path d="M4 6h16M7 12h10M10 18h4" />
          </svg>
          Filter
          {active > 0 && <span className="grid h-5 min-w-5 place-items-center rounded-full bg-brand px-1 text-[11px] font-bold text-paper">{active}</span>}
        </button>
        {filter.category !== "All" && <FilterChip label={filter.category} onClear={() => setFilter({ ...filter, category: "All" })} />}
        {filter.level !== "All" && <FilterChip label={filter.level} onClear={() => setFilter({ ...filter, level: "All" })} />}
        <p className="ml-auto text-sm text-ink/55">
          {shown.length} course{shown.length === 1 ? "" : "s"}
        </p>
      </div>
      {filterOpen && <FilterSheet courses={courses} value={filter} onApply={setFilter} onClose={() => setFilterOpen(false)} />}

      {shown.length === 0 && (
        <div className="mt-6 rounded-2xl border border-dashed border-ink/15 p-10 text-center">
          <p className="font-semibold text-ink">No courses match these filters.</p>
          <button type="button" onClick={() => setFilter(NO_FILTER)} className="mt-3 cursor-pointer text-sm font-semibold text-brand hover:underline">
            Clear filters
          </button>
        </div>
      )}

      <div className="mt-6 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {shown.map((c) => (
          <button
            key={c.id}
            type="button"
            onClick={() => onOpen(c)}
            aria-haspopup="dialog"
            className="group flex cursor-pointer flex-col overflow-hidden rounded-2xl border border-ink/10 bg-paper text-left transition-shadow hover:shadow-lg focus-visible:outline-2 focus-visible:outline-brand"
          >
            <CourseImage course={c} sizes="(min-width: 1024px) 33vw, (min-width: 640px) 50vw, 100vw" zoom />
            <div className="flex w-full flex-1 flex-col p-5">
              <h2 className="font-display text-lg font-semibold tracking-tight text-ink">{c.title}</h2>
              {c.summary && <p className="mt-1.5 text-sm text-ink/60">{c.summary}</p>}
              <p className="mt-4 flex-1 text-xs text-ink/50">{[c.duration, c.format, intakeLabel(c.nextIntake)].filter(Boolean).join(" · ")}</p>
              <div className="mt-4 flex items-center justify-between gap-3">
                <p className="font-display text-xl font-semibold text-ink">{fee(c.fee)}</p>
                <span className="text-sm font-semibold text-brand group-hover:underline">View course →</span>
              </div>
            </div>
          </button>
        ))}
      </div>
    </section>
  );
}

/** Course photo with level / category badges, and the white play button when it has a link. */
function CourseImage({ course: c, sizes, zoom = false }: { course: AcademyCourse; sizes: string; zoom?: boolean }) {
  return (
    <div className="relative aspect-[16/10] w-full overflow-hidden bg-tint">
      {c.imageUrl ? (
        <Image
          src={c.imageUrl}
          alt=""
          fill
          sizes={sizes}
          className={`object-cover ${zoom ? "transition-transform duration-500 group-hover:scale-105" : ""}`}
        />
      ) : (
        <div className="grid h-full place-items-center text-brand/30" aria-hidden="true">
          <svg viewBox="0 0 24 24" className="h-14 w-14" fill="none" stroke="currentColor" strokeWidth={1.4}>
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M4.26 10.15a60.44 60.44 0 0 0-.49 6.35A48.63 48.63 0 0 1 12 20.9a48.63 48.63 0 0 1 8.23-4.41 60.46 60.46 0 0 0-.49-6.35m-15.48 0a50.64 50.64 0 0 0-2.66-.95 59.9 59.9 0 0 1 10.4-5.49 59.9 59.9 0 0 1 10.4 5.49c-.9.28-1.79.6-2.66.95m-15.48 0A50.7 50.7 0 0 1 12 13.49a50.7 50.7 0 0 1 7.74-3.34"
            />
          </svg>
        </div>
      )}
      {c.linkUrl && (
        <>
          <span className="absolute inset-0 bg-ink/20 transition-colors group-hover:bg-ink/10" aria-hidden="true" />
          {/* Play button: white circle, blue play icon */}
          <span
            className="absolute left-1/2 top-1/2 grid h-16 w-16 -translate-x-1/2 -translate-y-1/2 place-items-center rounded-full bg-paper shadow-xl shadow-ink/25 ring-4 ring-paper/40 transition-transform duration-300 group-hover:scale-110"
            aria-hidden="true"
          >
            <svg viewBox="0 0 24 24" className="ml-1 h-7 w-7 text-brand" fill="currentColor">
              <path d="M8 5.5v13a1 1 0 0 0 1.5.86l10.6-6.5a1 1 0 0 0 0-1.72L9.5 4.64A1 1 0 0 0 8 5.5Z" />
            </svg>
          </span>
        </>
      )}
      <span className="absolute left-3 top-3 rounded-full bg-paper/95 px-2.5 py-1 text-[11px] font-semibold text-ink">{c.level}</span>
      <span className="absolute right-3 top-3 rounded-full bg-brand px-2.5 py-1 text-[11px] font-semibold text-paper">{c.category}</span>
    </div>
  );
}

function FilterChip({ label, onClear }: { label: string; onClear: () => void }) {
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-brand/10 py-1.5 pl-3 pr-1.5 text-sm font-semibold text-brand">
      {label}
      <button type="button" onClick={onClear} aria-label={`Remove ${label} filter`} className="grid h-6 w-6 cursor-pointer place-items-center rounded-full hover:bg-brand/15">
        ×
      </button>
    </span>
  );
}

function OptionRow({ label, count, checked, onPick }: { label: string; count: number; checked: boolean; onPick: () => void }) {
  return (
    <button
      type="button"
      role="radio"
      aria-checked={checked}
      disabled={count === 0}
      onClick={onPick}
      className={`flex w-full cursor-pointer items-center gap-3 rounded-xl border px-4 py-3.5 text-left transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${
        checked ? "border-brand bg-brand/[0.06]" : "border-ink/10 hover:border-ink/25"
      }`}
    >
      <span className={`grid h-5 w-5 shrink-0 place-items-center rounded-full border-2 ${checked ? "border-brand" : "border-ink/25"}`}>
        {checked && <span className="h-2.5 w-2.5 rounded-full bg-brand" />}
      </span>
      <span className={`flex-1 text-[15px] ${checked ? "font-semibold text-ink" : "text-ink/80"}`}>{label}</span>
      <span className="text-sm text-ink/45">{count}</span>
    </button>
  );
}

/** Stops the page behind from scrolling and closes on Escape. */
function useModal(onClose: () => void) {
  useEffect(() => {
    const html = document.documentElement;
    const prev = html.style.overflow;
    html.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => {
      html.style.overflow = prev;
      window.removeEventListener("keydown", onKey);
    };
  }, [onClose]);
}

/** Full-screen on phones, a side panel on larger screens. Changes apply on "Show courses". */
function FilterSheet({ courses, value, onApply, onClose }: { courses: AcademyCourse[]; value: Filter; onApply: (f: Filter) => void; onClose: () => void }) {
  const [draft, setDraft] = useState(value);
  useModal(onClose);
  const result = applyFilter(courses, draft);
  // Counts follow the other choice, so you never pick a combination with 0 courses by surprise.
  const catCount = (cat: string) => applyFilter(courses, { ...draft, category: cat }).length;
  const levelCount = (lvl: string) => applyFilter(courses, { ...draft, level: lvl }).length;
  const present = new Set(courses.map((c) => c.category));
  const categories = [...COURSE_CATEGORIES.filter((c) => present.has(c)), ...[...present].filter((c) => !(COURSE_CATEGORIES as readonly string[]).includes(c))];
  const levels = COURSE_LEVELS.filter((l) => courses.some((c) => c.level === l));

  return createPortal(
    <div className="fixed inset-0 z-[200]" role="dialog" aria-modal="true" aria-label="Filter courses">
      <button type="button" tabIndex={-1} aria-label="Close filters" onClick={onClose} className="absolute inset-0 hidden bg-ink/40 sm:block" />
      <div className="absolute inset-0 flex flex-col bg-paper sm:inset-y-0 sm:left-auto sm:right-0 sm:w-[26rem] sm:shadow-2xl">
        <div className="flex items-center justify-between border-b border-ink/10 px-5 py-4">
          <h2 className="font-display text-lg font-semibold text-ink">Filter courses</h2>
          <button type="button" onClick={onClose} aria-label="Close" className="grid h-10 w-10 cursor-pointer place-items-center rounded-full text-2xl leading-none text-ink/60 hover:bg-ink/[0.05]">
            ×
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-6">
          <p className="text-xs font-semibold uppercase tracking-wider text-ink/50">Category</p>
          <div className="mt-3 flex flex-col gap-2" role="radiogroup" aria-label="Category">
            {["All", ...categories].map((cat) => (
              <OptionRow
                key={cat}
                label={cat === "All" ? "All categories" : cat}
                count={catCount(cat)}
                checked={draft.category === cat}
                onPick={() => setDraft({ ...draft, category: cat })}
              />
            ))}
          </div>

          {levels.length > 1 && (
            <>
              <p className="mt-8 text-xs font-semibold uppercase tracking-wider text-ink/50">Level</p>
              <div className="mt-3 flex flex-col gap-2" role="radiogroup" aria-label="Level">
                {["All", ...levels].map((lvl) => (
                  <OptionRow
                    key={lvl}
                    label={lvl === "All" ? "All levels" : lvl}
                    count={levelCount(lvl)}
                    checked={draft.level === lvl}
                    onPick={() => setDraft({ ...draft, level: lvl })}
                  />
                ))}
              </div>
            </>
          )}
        </div>

        <div className="flex gap-3 border-t border-ink/10 bg-paper px-5 pt-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
          <button
            type="button"
            onClick={() => setDraft(NO_FILTER)}
            className="cursor-pointer rounded-full border border-ink/15 px-5 py-3 text-sm font-semibold text-ink hover:border-ink/40"
          >
            Clear
          </button>
          <button
            type="button"
            onClick={() => {
              onApply(draft);
              onClose();
            }}
            className="flex-1 cursor-pointer rounded-full bg-brand py-3 text-sm font-bold text-paper hover:bg-brand-deep"
          >
            Show {result.length} course{result.length === 1 ? "" : "s"}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}

/* ───────────────────────── course details + enquiry ───────────────────────── */

function CourseDialog({ course: c, onClose }: { course: AcademyCourse; onClose: () => void }) {
  useModal(onClose);
  const facts = [
    ["Fee", fee(c.fee)],
    ["Duration", c.duration || "—"],
    ["How it's taught", c.format],
    ["Next intake", intakeLabel(c.nextIntake).replace("Starts ", "")],
  ];

  return createPortal(
    <div className="fixed inset-0 z-[200] flex items-end justify-center sm:items-center sm:p-6" role="dialog" aria-modal="true" aria-labelledby="course-title">
      <button type="button" tabIndex={-1} aria-label="Close" onClick={onClose} className="absolute inset-0 bg-ink/50" />
      <div className="relative flex h-full w-full flex-col overflow-hidden bg-paper sm:h-auto sm:max-h-[92vh] sm:max-w-2xl sm:rounded-3xl sm:shadow-2xl">
        <button
          type="button"
          onClick={onClose}
          aria-label="Close"
          className="absolute right-3 top-3 z-10 grid h-10 w-10 cursor-pointer place-items-center rounded-full bg-paper/95 text-2xl leading-none text-ink/70 shadow hover:text-ink"
        >
          ×
        </button>
        <div className="overflow-y-auto">
          <CourseImage course={{ ...c, linkUrl: null }} sizes="(min-width: 640px) 672px, 100vw" />
          <div className="px-5 pb-8 pt-6 sm:px-8">
            <h2 id="course-title" className="font-display text-2xl font-semibold tracking-tight text-ink sm:text-3xl">
              {c.title}
            </h2>
            {c.summary && <p className="mt-2 text-ink/65">{c.summary}</p>}

            <dl className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-4">
              {facts.map(([k, v]) => (
                <div key={k} className="rounded-2xl bg-tint px-4 py-3">
                  <dt className="text-[11px] font-semibold uppercase tracking-wider text-ink/50">{k}</dt>
                  <dd className="mt-1 text-sm font-semibold text-ink">{v}</dd>
                </div>
              ))}
            </dl>

            {c.linkUrl && (
              <a
                href={c.linkUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-5 inline-flex w-full items-center justify-center gap-2 rounded-full border border-brand px-5 py-3 text-sm font-bold text-brand transition-colors hover:bg-brand hover:text-paper sm:w-auto"
              >
                <svg viewBox="0 0 24 24" className="h-4 w-4" fill="currentColor" aria-hidden="true">
                  <path d="M8 5.5v13a1 1 0 0 0 1.5.86l10.6-6.5a1 1 0 0 0 0-1.72L9.5 4.64A1 1 0 0 0 8 5.5Z" />
                </svg>
                {linkLabel(c.linkUrl)}
              </a>
            )}

            {c.description && (
              <>
                <h3 className="mt-8 font-display text-lg font-semibold text-ink">About this course</h3>
                <p className="mt-2 whitespace-pre-line text-[15px] leading-relaxed text-ink/70">{c.description}</p>
              </>
            )}

            {c.outcomes.length > 0 && (
              <>
                <h3 className="mt-8 font-display text-lg font-semibold text-ink">What you&rsquo;ll learn</h3>
                <ul className="mt-3 grid gap-2">
                  {c.outcomes.map((o) => (
                    <li key={o} className="flex gap-2.5 text-[15px] text-ink/75">
                      <svg viewBox="0 0 24 24" className="mt-0.5 h-5 w-5 shrink-0 text-brand" fill="none" stroke="currentColor" strokeWidth={2.2} aria-hidden="true">
                        <path strokeLinecap="round" strokeLinejoin="round" d="m5 12.5 4.5 4.5L19 7.5" />
                      </svg>
                      {o}
                    </li>
                  ))}
                </ul>
              </>
            )}

            <EnquiryForm course={c} />
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}

function EnquiryForm({ course }: { course: AcademyCourse }) {
  const user = useUser();
  const me = user && !user.staff ? user : null;
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [sent, setSent] = useState(false);

  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fd = new FormData(e.currentTarget);
    const v = (k: string) => String(fd.get(k) ?? "").trim();
    if (v("name").length < 2) return setError("Enter your name.");
    if (v("phone").replace(/\D/g, "").length < 10) return setError("Enter a phone number we can call.");
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v("email"))) return setError("Enter a valid email address.");
    setPending(true);
    setError("");
    const res = await submitEnquiry({ courseId: course.id, name: v("name"), phone: v("phone"), email: v("email"), message: v("message") });
    setPending(false);
    if (res.error) return setError(res.error);
    setSent(true);
  }

  if (sent) {
    return (
      <div className="mt-10 rounded-2xl border border-emerald-200 bg-emerald-50 p-6 text-center" role="status">
        <p className="font-display text-lg font-semibold text-emerald-900">Thank you — we&rsquo;ve received your enquiry.</p>
        <p className="mt-1.5 text-sm text-emerald-800">
          We&rsquo;ll contact you about <strong>{course.title}</strong> soon. A copy has been sent to your email.
        </p>
      </div>
    );
  }

  const input =
    "w-full rounded-xl border border-ink/15 bg-paper px-3.5 py-3 text-[15px] text-ink outline-none transition-colors placeholder:text-ink/40 focus:border-brand focus:ring-2 focus:ring-brand/15";
  return (
    <form key={me?.id ?? "guest"} onSubmit={onSubmit} noValidate className="mt-10 rounded-2xl border border-ink/10 p-5 sm:p-6">
      <h3 className="font-display text-lg font-semibold text-ink">Enquire about this course</h3>
      <p className="mt-1 text-sm text-ink/60">Leave your details and we&rsquo;ll get back to you with dates, payment and how to join.</p>
      <div className="mt-5 grid gap-3 sm:grid-cols-2">
        <label className="sm:col-span-2">
          <span className="sr-only">Full name</span>
          <input name="name" autoComplete="name" defaultValue={me?.name ?? ""} placeholder="Full name" maxLength={120} className={input} />
        </label>
        <label>
          <span className="sr-only">Phone</span>
          <input name="phone" type="tel" autoComplete="tel" defaultValue={me?.phone ?? ""} placeholder="Phone number" maxLength={40} className={input} />
        </label>
        <label>
          <span className="sr-only">Email</span>
          <input name="email" type="email" autoComplete="email" defaultValue={me?.email ?? ""} placeholder="Email address" maxLength={200} className={input} />
        </label>
        <label className="sm:col-span-2">
          <span className="sr-only">Message (optional)</span>
          <textarea name="message" rows={3} maxLength={1000} placeholder="Anything we should know? (optional)" className={input} />
        </label>
      </div>
      {error && (
        <p role="alert" className="mt-3 rounded-xl bg-red-50 px-3.5 py-2.5 text-sm text-red-700">
          {error}
        </p>
      )}
      <button
        type="submit"
        disabled={pending}
        className="mt-4 inline-flex w-full cursor-pointer items-center justify-center rounded-full bg-brand px-6 py-3.5 text-sm font-bold text-paper transition-colors hover:bg-brand-deep disabled:cursor-wait disabled:opacity-60"
      >
        {pending ? <Busy text="Sending" /> : "Send enquiry"}
      </button>
    </form>
  );
}
