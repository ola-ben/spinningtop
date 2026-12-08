"use client";

import Image from "next/image";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import {
  COURSE_CATEGORIES,
  COURSE_FORMATS,
  COURSE_LEVELS,
  ENQUIRY_STATUSES,
  deleteCourse,
  deleteEnquiry,
  intakeLabel,
  listAllCourses,
  listEnquiries,
  saveCourse,
  setCoursePublished,
  setEnquiryStatus,
  type AcademyCourse,
  type CourseInput,
  type Enquiry,
  type EnquiryStatus,
} from "@/lib/academy";
import { useAdminSession } from "@/lib/admin-auth";
import { downloadCsv, today } from "@/lib/csv";
import { formatOrderDate } from "@/lib/order-data";
import { formatNaira } from "@/lib/shop-data";
import { useStoreSettings } from "@/lib/store-settings";
import Busy from "@/components/Busy";
import DatePicker from "@/components/DatePicker";
import { StoreSwitch } from "./StoreSwitch";
import { confirmAction, toast } from "./Toast";
import { Badge, Card, Field, PageHeader, SearchInput, Select, StatCard, grid, Toolbar, btn, inputClass, table } from "./ui";

/* /admin/academy — Training Academy courses and enquiries (supabase/academy.sql).
   Everything here is live: publishing a course shows it on /academy straight away. */

const EMPTY: CourseInput = {
  title: "",
  category: COURSE_CATEGORIES[0],
  level: "Beginner",
  format: "Online",
  summary: "",
  description: "",
  outcomes: [],
  fee: 0,
  duration: "",
  nextIntake: null,
  linkUrl: null,
  published: false,
  sortOrder: 0,
};

const ENQUIRY_TONE: Record<EnquiryStatus, "blue" | "amber" | "green" | "grey"> = {
  New: "blue",
  Contacted: "amber",
  Enrolled: "green",
  "Not interested": "grey",
};

const waLink = (phone: string) => {
  let d = phone.replace(/\D/g, "");
  if (d.startsWith("0")) d = `234${d.slice(1)}`;
  return d ? `https://wa.me/${d}` : null;
};

export default function AcademyScreen() {
  const { can } = useAdminSession();
  const canEdit = can("academy.edit");
  const { academy: academyOn, loaded: settingsLoaded } = useStoreSettings();

  const [courses, setCourses] = useState<AcademyCourse[] | null>(null);
  const [enquiries, setEnquiries] = useState<Enquiry[] | null>(null);
  const [error, setError] = useState("");
  const [editing, setEditing] = useState<AcademyCourse | "new" | null>(null);
  const [busyId, setBusyId] = useState("");

  const reloadCourses = useCallback(async () => {
    try {
      setCourses(await listAllCourses());
      setError("");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load courses.");
    }
  }, []);
  const reloadEnquiries = useCallback(async () => {
    try {
      setEnquiries(await listEnquiries());
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load enquiries.");
    }
  }, []);

  // First load (state is set when the requests come back, not inside the effect).
  useEffect(() => {
    let live = true;
    const fail = (e: unknown) => live && setError(e instanceof Error ? e.message : "Could not load the Academy.");
    listAllCourses()
      .then((list) => live && setCourses(list))
      .catch(fail);
    listEnquiries()
      .then((list) => live && setEnquiries(list))
      .catch(fail);
    return () => {
      live = false;
    };
  }, []);

  async function togglePublished(c: AcademyCourse) {
    setBusyId(c.id);
    const err = await setCoursePublished(c.id, !c.published);
    await reloadCourses();
    setBusyId("");
    toast(err ?? (c.published ? `“${c.title}” is hidden from the website.` : `“${c.title}” is now on the website.`), !err);
  }

  async function remove(c: AcademyCourse) {
    if (!(await confirmAction({ title: `Delete “${c.title}”?`, message: "Enquiries already sent for it are kept. This can't be undone.", confirmLabel: "Delete course", danger: true }))) return;
    setBusyId(c.id);
    const err = await deleteCourse(c);
    await reloadCourses();
    setBusyId("");
    if (editing !== "new" && editing?.id === c.id) setEditing(null);
    toast(err ?? "Course deleted.", !err);
  }

  const all = courses ?? [];
  const published = all.filter((c) => c.published);
  const lagosToday = new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Lagos" }).format(new Date());
  const next = published.filter((c) => c.nextIntake && c.nextIntake >= lagosToday).sort((a, b) => a.nextIntake!.localeCompare(b.nextIntake!))[0];
  const newEnquiries = (enquiries ?? []).filter((e) => e.status === "New").length;

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Training Academy"
        description="Courses on /academy and the enquiries people send. Changes show on the website straight away."
        actions={
          canEdit && (
            <button type="button" onClick={() => setEditing("new")} className={btn.primary}>
              + New course
            </button>
          )
        }
      />

      {error && (
        <p role="alert" className="rounded-xl bg-red-50 px-3.5 py-2.5 text-sm text-red-700">
          {error}
        </p>
      )}

      {/* The /academy page on/off (same switch as Settings → Store). */}
      <div
        className={`flex flex-wrap items-center justify-between gap-4 rounded-2xl border px-5 py-4 ${
          academyOn ? "border-emerald-200 bg-emerald-50" : "border-amber-200 bg-amber-50"
        }`}
      >
        <div className="min-w-0">
          <p className={`text-sm font-semibold ${academyOn ? "text-emerald-900" : "text-amber-900"}`}>
            {!settingsLoaded ? "Academy page" : academyOn ? "The Academy page is ON" : "The Academy page is OFF — /academy shows “Coming soon”"}
          </p>
          <p className={`mt-0.5 text-xs ${academyOn ? "text-emerald-800/80" : "text-amber-800/80"}`}>
            {academyOn
              ? `Visitors see your ${published.length} published course${published.length === 1 ? "" : "s"}. If none are published, they see “Coming soon”.`
              : "Publish your courses below, then switch the page on."}
          </p>
        </div>
        {can("settings.manage") ? (
          <StoreSwitch
            setting="academy"
            label="Academy page"
            confirmOff="Turn off the Academy page? /academy will show “Coming soon” until you turn it back on."
          />
        ) : (
          <p className="text-xs text-ink/55">Only roles with Settings access can switch the page on or off.</p>
        )}
      </div>

      <div className={grid.stats}>
        <StatCard label="Published courses" value={courses ? String(published.length) : "—"} />
        <StatCard label="Drafts" value={courses ? String(all.length - published.length) : "—"} />
        <StatCard label="New enquiries" value={enquiries ? String(newEnquiries) : "—"} />
        <StatCard label="Next intake" value={next ? intakeLabel(next.nextIntake).replace("Starts ", "") : "—"} hint={next?.title} />
      </div>

      {editing && canEdit && (
        <CourseForm
          key={editing === "new" ? "new" : editing.id}
          course={editing === "new" ? null : editing}
          nextOrder={all.reduce((n, c) => Math.max(n, c.sortOrder), 0) + 1}
          onCancel={() => setEditing(null)}
          onSaved={async () => {
            setEditing(null);
            await reloadCourses();
          }}
        />
      )}

      <Card title="Courses" description={courses ? `${all.length} in total · drafts are only visible here` : undefined} flush>
        <div className={table.wrap}>
          <table className={table.table}>
            <thead>
              <tr>
                <th className={table.th}>Course</th>
                <th className={table.th}>Fee</th>
                <th className={table.th}>Duration</th>
                <th className={table.th}>Next intake</th>
                <th className={table.th}>On website</th>
                <th className={`${table.th} text-right`}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {!courses && !error && (
                <tr>
                  <td colSpan={6} className="px-5 py-12 text-center text-sm text-ink/50">
                    <Busy text="Loading courses" />
                  </td>
                </tr>
              )}
              {courses && all.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-5 py-12 text-center text-sm text-ink/50">
                    No courses yet.{canEdit && " Click “+ New course” to add one."}
                  </td>
                </tr>
              )}
              {all.map((c) => (
                <tr key={c.id} className={table.row}>
                  <td className={table.td}>
                    <div className="flex items-center gap-3">
                      <div className="relative h-11 w-16 shrink-0 overflow-hidden rounded-lg bg-tint">
                        {c.imageUrl && <Image src={c.imageUrl} alt="" fill sizes="64px" className="object-cover" />}
                      </div>
                      <div className="min-w-0">
                        <p className="max-w-[16rem] truncate font-semibold">{c.title}</p>
                        <p className="text-xs text-ink/50">
                          {c.category} · {c.level} · {c.format}
                        </p>
                      </div>
                    </div>
                  </td>
                  <td className={`${table.td} tabular-nums`}>{c.fee > 0 ? formatNaira(c.fee) : "Free"}</td>
                  <td className={`${table.td} text-ink/65`}>{c.duration || "—"}</td>
                  <td className={`${table.td} text-ink/65`}>{intakeLabel(c.nextIntake).replace("Starts ", "")}</td>
                  <td className={table.td}>
                    <div className="flex items-center gap-2.5">
                      {canEdit && (
                        <Switch
                          on={c.published}
                          busy={busyId === c.id}
                          label={`${c.published ? "Hide" : "Publish"} ${c.title}`}
                          onChange={() => void togglePublished(c)}
                        />
                      )}
                      <Badge tone={c.published ? "green" : "grey"}>{c.published ? "Published" : "Draft"}</Badge>
                    </div>
                  </td>
                  <td className={`${table.td} whitespace-nowrap text-right`}>
                    {c.published && (
                      <a href={`/academy/?course=${c.slug}`} target="_blank" rel="noopener" className={btn.ghost}>
                        View
                      </a>
                    )}
                    {canEdit && (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            setEditing(c);
                            window.scrollTo({ top: 0, behavior: "smooth" });
                          }}
                          className={btn.ghost}
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          disabled={busyId === c.id}
                          onClick={() => void remove(c)}
                          className="ml-1 cursor-pointer rounded-lg px-2.5 py-1.5 text-sm font-semibold text-red-600 hover:bg-red-50 disabled:opacity-50"
                        >
                          Delete
                        </button>
                      </>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>

      <EnquiriesCard enquiries={enquiries} courses={all} canDelete={canEdit} reload={reloadEnquiries} />
    </div>
  );
}

function Switch({ on, busy, label, onChange }: { on: boolean; busy: boolean; label: string; onChange: () => void }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      disabled={busy}
      onClick={onChange}
      className={`relative h-6 w-11 shrink-0 cursor-pointer rounded-full transition-colors disabled:cursor-wait disabled:opacity-60 ${on ? "bg-brand" : "bg-ink/20"}`}
    >
      <span className={`absolute left-0.5 top-0.5 h-5 w-5 rounded-full bg-paper shadow transition-transform ${on ? "translate-x-5" : ""}`} />
    </button>
  );
}

/* ───────────────────────── add / edit a course ───────────────────────── */

function CourseForm({
  course,
  nextOrder,
  onCancel,
  onSaved,
}: {
  course: AcademyCourse | null;
  nextOrder: number;
  onCancel: () => void;
  onSaved: () => Promise<void>;
}) {
  const [f, setF] = useState<CourseInput>(course ? { ...course } : { ...EMPTY, sortOrder: nextOrder });
  const [outcomes, setOutcomes] = useState((course?.outcomes ?? []).join("\n"));
  const [photo, setPhoto] = useState<File | "remove" | undefined>(undefined);
  const [preview, setPreview] = useState<string | null>(course?.imageUrl ?? null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const set = <K extends keyof CourseInput>(k: K, v: CourseInput[K]) => setF((cur) => ({ ...cur, [k]: v }));
  const num = (v: string) => Math.max(0, Math.round(Number(v.replace(/[^0-9]/g, "")) || 0));

  function pickPhoto(file: File | undefined) {
    if (!file) return;
    setPhoto(file);
    setPreview(URL.createObjectURL(file));
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (f.title.trim().length < 2) return setError("Enter the course title.");
    if (f.linkUrl && !/^https:\/\/\S+$/i.test(f.linkUrl.trim())) return setError("The course link must start with https:// (copy it from Telegram, YouTube or WhatsApp).");
    setPending(true);
    setError("");
    const err = await saveCourse({ ...f, outcomes: outcomes.split("\n") }, photo, course ?? undefined);
    setPending(false);
    if (err) return setError(err);
    toast(course ? "Course saved." : f.published ? "Course added and published." : "Course added as a draft.");
    await onSaved();
  }

  return (
    <Card
      title={course ? `Edit “${course.title}”` : "New course"}
      description={course ? "Changes show on the website as soon as you save." : "Save as a draft first if you're not ready — only published courses show on /academy."}
    >
      <form onSubmit={onSubmit} noValidate className="grid gap-5 lg:grid-cols-3">
        <div className="flex flex-col gap-4 lg:col-span-2">
          <Field label="Course title">
            <input value={f.title} onChange={(e) => set("title", e.target.value)} maxLength={120} className={inputClass} placeholder="e.g. Stain Removal Masterclass" />
          </Field>
          <Field label="Short line" hint="One sentence shown on the course card. Max 200 characters.">
            <input value={f.summary} onChange={(e) => set("summary", e.target.value)} maxLength={200} className={inputClass} placeholder="e.g. Remove the stains other cleaners give up on." />
          </Field>
          <Field label="About the course" hint="Shown when someone opens the course.">
            <textarea value={f.description} onChange={(e) => set("description", e.target.value)} maxLength={4000} rows={5} className={inputClass} />
          </Field>
          <Field label="What you'll learn" hint="One point per line.">
            <textarea value={outcomes} onChange={(e) => setOutcomes(e.target.value)} rows={4} className={inputClass} placeholder={"Read any care label\nPress shirts neatly"} />
          </Field>
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="Category">
              <select value={f.category} onChange={(e) => set("category", e.target.value)} className={inputClass}>
                {[...new Set([...COURSE_CATEGORIES, f.category])].map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
            </Field>
            <Field label="Level">
              <select value={f.level} onChange={(e) => set("level", e.target.value as CourseInput["level"])} className={inputClass}>
                {COURSE_LEVELS.map((l) => (
                  <option key={l}>{l}</option>
                ))}
              </select>
            </Field>
            <Field label="How it's taught">
              <select value={f.format} onChange={(e) => set("format", e.target.value as CourseInput["format"])} className={inputClass}>
                {COURSE_FORMATS.map((l) => (
                  <option key={l}>{l}</option>
                ))}
              </select>
            </Field>
          </div>
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="Fee (₦)" hint="0 = free.">
              <input inputMode="numeric" value={f.fee ? String(f.fee) : ""} onChange={(e) => set("fee", num(e.target.value))} placeholder="0" className={inputClass} />
            </Field>
            <Field label="Duration" hint="e.g. 6 weeks, Self-paced.">
              <input value={f.duration} onChange={(e) => set("duration", e.target.value)} maxLength={60} className={inputClass} />
            </Field>
            <Field label="Next intake" hint="Leave empty = start any time.">
              <DatePicker label="Next intake" placeholder="Start any time" value={f.nextIntake ?? null} onChange={(v) => set("nextIntake", v)} />
            </Field>
          </div>
          <Field label="Course link (optional)" hint="Telegram, YouTube or WhatsApp link. Shows a play button on the card and an “Open” button on the course.">
            <input
              type="url"
              value={f.linkUrl ?? ""}
              onChange={(e) => set("linkUrl", e.target.value || null)}
              placeholder="https://t.me/…"
              className={inputClass}
            />
          </Field>
        </div>

        <div className="flex flex-col gap-4">
          <div>
            <p className="text-sm font-medium text-ink">Photo</p>
            <div className="relative mt-1.5 aspect-[16/10] overflow-hidden rounded-xl border border-ink/10 bg-tint">
              {preview ? (
                <Image src={preview} alt="" fill sizes="320px" className="object-cover" unoptimized />
              ) : (
                <p className="grid h-full place-items-center text-xs text-ink/45">No photo</p>
              )}
            </div>
            <div className="mt-2 flex flex-wrap gap-2">
              <label className={`${btn.secondary} cursor-pointer`}>
                {preview ? "Change photo" : "Upload photo"}
                <input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" onChange={(e) => pickPhoto(e.target.files?.[0])} />
              </label>
              {preview && (
                <button
                  type="button"
                  onClick={() => {
                    setPhoto(course?.imageUrl ? "remove" : undefined);
                    setPreview(null);
                  }}
                  className="cursor-pointer rounded-full px-3 text-sm font-semibold text-red-600 hover:bg-red-50"
                >
                  Remove
                </button>
              )}
            </div>
            <p className="mt-1.5 text-xs text-ink/50">JPG, PNG or WebP. Landscape works best. Big photos are shrunk automatically.</p>
          </div>

          <Field label="Order on the page" hint="Lower numbers show first.">
            <input inputMode="numeric" value={String(f.sortOrder)} onChange={(e) => set("sortOrder", num(e.target.value))} className={inputClass} />
          </Field>

          <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-ink/10 px-4 py-3">
            <input type="checkbox" checked={f.published} onChange={(e) => set("published", e.target.checked)} className="mt-0.5 h-4 w-4 accent-[#0000FE]" />
            <span>
              <span className="block text-sm font-semibold text-ink">Published</span>
              <span className="block text-xs text-ink/55">Show this course on /academy.</span>
            </span>
          </label>

          {error && (
            <p role="alert" className="rounded-xl bg-red-50 px-3.5 py-2.5 text-sm text-red-700">
              {error}
            </p>
          )}

          <div className="mt-auto flex gap-2">
            <button type="submit" disabled={pending} className={`${btn.primary} flex-1`}>
              {pending ? <Busy text="Saving" /> : course ? "Save course" : "Add course"}
            </button>
            <button type="button" onClick={onCancel} className={btn.secondary}>
              Cancel
            </button>
          </div>
        </div>
      </form>
    </Card>
  );
}

/* ───────────────────────── enquiries ───────────────────────── */

function EnquiriesCard({
  enquiries,
  courses,
  canDelete,
  reload,
}: {
  enquiries: Enquiry[] | null;
  courses: AcademyCourse[];
  canDelete: boolean;
  reload: () => Promise<void>;
}) {
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("All statuses");
  const [course, setCourse] = useState("All courses");
  const [busy, setBusy] = useState<number | null>(null);

  const all = enquiries ?? [];
  const courseNames = [...new Set([...courses.map((c) => c.title), ...all.map((e) => e.courseTitle || "General enquiry")])];
  const q = query.trim().toLowerCase();
  const shown = all.filter(
    (e) =>
      (!q || `${e.name} ${e.email} ${e.phone} ${e.message}`.toLowerCase().includes(q)) &&
      (status === "All statuses" || e.status === status) &&
      (course === "All courses" || (e.courseTitle || "General enquiry") === course),
  );

  async function changeStatus(e: Enquiry, next: EnquiryStatus) {
    setBusy(e.id);
    const err = await setEnquiryStatus(e.id, next);
    await reload();
    setBusy(null);
    toast(err ?? `${e.name}: ${next}.`, !err);
  }

  async function remove(e: Enquiry) {
    if (!(await confirmAction({ title: `Delete the enquiry from ${e.name}?`, message: "This can't be undone.", confirmLabel: "Delete", danger: true }))) return;
    setBusy(e.id);
    const err = await deleteEnquiry(e.id);
    await reload();
    setBusy(null);
    toast(err ?? "Enquiry deleted.", !err);
  }

  function exportCsv() {
    downloadCsv(
      `academy-enquiries-${today()}`,
      ["Date", "Name", "Phone", "Email", "Course", "Message", "Status"],
      shown.map((e) => [formatOrderDate(e.createdAt), e.name, e.phone, e.email, e.courseTitle || "General enquiry", e.message, e.status]),
    );
  }

  return (
    <Card title="Enquiries" description="Sent from the Enquire button on /academy. You also get each one by email." flush>
      <Toolbar>
        <SearchInput placeholder="Search name, phone, email" value={query} onChange={setQuery} />
        <Select label="Status" options={["All statuses", ...ENQUIRY_STATUSES]} value={status} onChange={setStatus} />
        <Select label="Course" options={["All courses", ...courseNames]} value={course} onChange={setCourse} />
        <button type="button" disabled={!shown.length} onClick={exportCsv} className={`${btn.secondary} disabled:cursor-not-allowed disabled:opacity-50`}>
          Export CSV
        </button>
      </Toolbar>
      <div className={table.wrap}>
        <table className={table.table}>
          <thead>
            <tr>
              <th className={table.th}>Received</th>
              <th className={table.th}>Name & contact</th>
              <th className={table.th}>Course</th>
              <th className={table.th}>Message</th>
              <th className={table.th}>Status</th>
              <th className={`${table.th} text-right`}>Actions</th>
            </tr>
          </thead>
          <tbody>
            {!enquiries && (
              <tr>
                <td colSpan={6} className="px-5 py-12 text-center text-sm text-ink/50">
                  <Busy text="Loading enquiries" />
                </td>
              </tr>
            )}
            {enquiries && shown.length === 0 && (
              <tr>
                <td colSpan={6} className="px-5 py-12 text-center text-sm text-ink/50">
                  {all.length ? "No enquiries match these filters." : "No enquiries yet."}
                </td>
              </tr>
            )}
            {shown.map((e) => {
              const wa = waLink(e.phone);
              return (
                <tr key={e.id} className={table.row}>
                  <td className={`${table.td} whitespace-nowrap text-ink/65`}>{formatOrderDate(e.createdAt)}</td>
                  <td className={table.td}>
                    <p className="font-semibold">{e.name}</p>
                    <p className="text-xs text-ink/55">
                      <a href={`tel:${e.phone}`} className="hover:text-brand">
                        {e.phone}
                      </a>
                      {" · "}
                      <a href={`mailto:${e.email}`} className="hover:text-brand">
                        {e.email}
                      </a>
                    </p>
                  </td>
                  <td className={`${table.td} max-w-[14rem] text-ink/75`}>{e.courseTitle || "General enquiry"}</td>
                  <td className={`${table.td} max-w-[18rem] whitespace-pre-line text-xs text-ink/65`}>{e.message || "—"}</td>
                  <td className={table.td}>
                    <div className="flex items-center gap-2">
                      <Badge tone={ENQUIRY_TONE[e.status] ?? "grey"}>{e.status}</Badge>
                      <select
                        aria-label={`Status for ${e.name}`}
                        value={e.status}
                        disabled={busy === e.id}
                        onChange={(ev) => void changeStatus(e, ev.target.value as EnquiryStatus)}
                        className="cursor-pointer rounded-lg border border-ink/15 bg-paper px-2 py-1 text-xs text-ink disabled:opacity-50"
                      >
                        {ENQUIRY_STATUSES.map((s) => (
                          <option key={s}>{s}</option>
                        ))}
                      </select>
                    </div>
                  </td>
                  <td className={`${table.td} whitespace-nowrap text-right`}>
                    {wa && (
                      <a
                        href={`${wa}?text=${encodeURIComponent(`Hello ${e.name.split(" ")[0]}, thank you for your enquiry about ${e.courseTitle || "the Spinning Top Academy"}.`)}`}
                        target="_blank"
                        rel="noopener"
                        className={btn.ghost}
                      >
                        WhatsApp
                      </a>
                    )}
                    {canDelete && (
                      <button
                        type="button"
                        disabled={busy === e.id}
                        onClick={() => void remove(e)}
                        className="ml-1 cursor-pointer rounded-lg px-2.5 py-1.5 text-sm font-semibold text-red-600 hover:bg-red-50 disabled:opacity-50"
                      >
                        Delete
                      </button>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </Card>
  );
}
