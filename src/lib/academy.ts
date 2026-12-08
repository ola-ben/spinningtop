"use client";

import { IMAGE_TYPES, MAX_UPLOAD_BYTES, compressImage, removeStoredImage, slugify } from "./admin-catalogue";
import { IMAGE_BUCKET, db, supabaseReady } from "./supabase";

/* Training Academy (supabase/academy.sql).
   Courses are managed in Admin → Academy and read live by /academy, so adding,
   editing or publishing a course needs no new upload. Visitors send enquiries
   from a course; the team sees them in Admin → Academy and gets an email. */

/* Course areas from the Brand Book (laundry operations, wet & dry cleaning, stain
   treatment, ironing, fabric care, business management, customer service,
   occupational safety), plus Digital skills and AI skills. */
export const COURSE_CATEGORIES = ["Fabric care", "Cleaning & stains", "Business & service", "Safety", "Digital skills", "AI skills"] as const;
export const COURSE_LEVELS = ["Beginner", "Intermediate", "Advanced", "All levels"] as const;
export const COURSE_FORMATS = ["Online", "In person", "Online & in person"] as const;
export type CourseLevel = (typeof COURSE_LEVELS)[number];
export type CourseFormat = (typeof COURSE_FORMATS)[number];

export type AcademyCourse = {
  id: string;
  slug: string;
  title: string;
  category: string;
  level: CourseLevel;
  format: CourseFormat;
  summary: string;
  description: string;
  outcomes: string[];
  imageUrl: string | null;
  fee: number;
  duration: string;
  /** "2027-01-12" or null (= start any time). */
  nextIntake: string | null;
  linkUrl: string | null;
  published: boolean;
  sortOrder: number;
  updatedAt: string;
};

type CourseRow = {
  id: string;
  slug: string;
  title: string;
  category: string;
  level: CourseLevel;
  format: CourseFormat;
  summary: string;
  description: string;
  outcomes: string[] | null;
  image_url: string | null;
  fee: number;
  duration: string;
  next_intake: string | null;
  link_url: string | null;
  published: boolean;
  sort_order: number;
  updated_at: string;
};

const toCourse = (r: CourseRow): AcademyCourse => ({
  id: r.id,
  slug: r.slug,
  title: r.title,
  category: r.category,
  level: r.level,
  format: r.format,
  summary: r.summary,
  description: r.description,
  outcomes: r.outcomes ?? [],
  imageUrl: r.image_url,
  fee: r.fee,
  duration: r.duration,
  nextIntake: r.next_intake,
  linkUrl: r.link_url,
  published: r.published,
  sortOrder: r.sort_order,
  updatedAt: r.updated_at,
});

const notSetUp = (m: string) => /academy_(courses|enquiries)|submit_academy_enquiry/.test(m) && /does not exist|schema cache|could not find/i.test(m);
const adminFriendly = (m: string) =>
  notSetUp(m)
    ? "The Academy isn't set up yet — run supabase/academy.sql in Supabase."
    : /row-level security|permission denied/i.test(m)
      ? "Not allowed — your role can't change the Academy."
      : m;

/* ───────────────────────── display helpers ───────────────────────── */

const lagosToday = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Lagos" }).format(new Date());

/** "Starts 12 Jan 2027", or "Start any time" when there's no date (or it has passed). */
export function intakeLabel(ymd: string | null) {
  if (!ymd || ymd < lagosToday()) return "Start any time";
  const d = new Date(`${ymd}T12:00:00Z`).toLocaleDateString("en-NG", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
  return `Starts ${d}`;
}

/** Button text for a course link, from where it points. */
export function linkLabel(url: string) {
  if (/(^|\/\/)(t\.me|telegram\.me)\//i.test(url)) return "Open on Telegram";
  if (/youtube\.com|youtu\.be/i.test(url)) return "Watch on YouTube";
  if (/wa\.me|whatsapp\.com/i.test(url)) return "Join on WhatsApp";
  return "Open course link";
}

/* ───────────────────────── public ───────────────────────── */

/** Published courses, in the order set in the admin. */
export async function listPublishedCourses(): Promise<AcademyCourse[]> {
  if (!supabaseReady()) return [];
  const { data, error } = await db()
    .from("academy_courses")
    .select("*")
    .eq("published", true)
    .order("sort_order")
    .order("created_at");
  if (error) {
    if (notSetUp(error.message)) return [];
    throw new Error(error.message);
  }
  return (data as CourseRow[]).map(toCourse);
}

export type NewEnquiry = { courseId: string | null; name: string; phone: string; email: string; message: string };

export async function submitEnquiry(e: NewEnquiry): Promise<{ id?: number; error?: string }> {
  if (!supabaseReady()) return { error: "Enquiries aren't available right now. Please call or WhatsApp us." };
  const { data, error } = await db().rpc("submit_academy_enquiry", {
    p_course: e.courseId,
    p_name: e.name,
    p_phone: e.phone,
    p_email: e.email,
    p_message: e.message,
  });
  if (error) return { error: notSetUp(error.message) ? "Enquiries aren't open yet. Please call or WhatsApp us." : error.message };
  return { id: data as number };
}

/* ───────────────────────── admin: courses ───────────────────────── */

export async function listAllCourses(): Promise<AcademyCourse[]> {
  if (!supabaseReady()) return [];
  const { data, error } = await db().from("academy_courses").select("*").order("sort_order").order("created_at");
  if (error) throw new Error(adminFriendly(error.message));
  return (data as CourseRow[]).map(toCourse);
}

export type CourseInput = Omit<AcademyCourse, "id" | "slug" | "imageUrl" | "updatedAt">;

async function uploadCoursePhoto(file: File, slug: string): Promise<string> {
  if (!IMAGE_TYPES.includes(file.type)) throw new Error("Photo must be a JPG, PNG or WebP image.");
  const blob = await compressImage(file);
  if (blob.size > MAX_UPLOAD_BYTES) throw new Error("Photo is larger than 5 MB — please use a smaller one.");
  const ext = blob.type === "image/webp" ? "webp" : blob.type === "image/png" ? "png" : "jpg";
  const path = `academy/${slug}-${Date.now()}.${ext}`;
  const storage = db().storage.from(IMAGE_BUCKET);
  const { error } = await storage.upload(path, blob, { contentType: blob.type, upsert: false });
  if (error) throw new Error(`Photo upload failed: ${adminFriendly(error.message)}`);
  return storage.getPublicUrl(path).data.publicUrl;
}

/** Adds or updates a course. `photo`: a new file, "remove", or undefined to keep. Returns an error message or null. */
export async function saveCourse(input: CourseInput, photo: File | "remove" | undefined, existing?: AcademyCourse): Promise<string | null> {
  if (!supabaseReady()) return "Supabase isn't configured for this site.";
  const slug = existing?.slug ?? (slugify(input.title) || `course-${Date.now()}`);
  let uploaded: string | null = null;
  try {
    if (photo instanceof File) uploaded = await uploadCoursePhoto(photo, slug);
  } catch (err) {
    return err instanceof Error ? err.message : "Photo upload failed.";
  }
  const row = {
    title: input.title.trim(),
    category: input.category,
    level: input.level,
    format: input.format,
    summary: input.summary.trim(),
    description: input.description.trim(),
    outcomes: input.outcomes.map((o) => o.trim()).filter(Boolean),
    fee: Math.max(0, Math.round(input.fee)),
    duration: input.duration.trim(),
    next_intake: input.nextIntake || null,
    link_url: input.linkUrl?.trim() || null,
    published: input.published,
    sort_order: Math.round(input.sortOrder),
    ...(uploaded ? { image_url: uploaded } : photo === "remove" ? { image_url: null } : {}),
  };
  const q = existing
    ? db().from("academy_courses").update(row).eq("id", existing.id).select("id")
    : db().from("academy_courses").insert({ ...row, slug }).select("id");
  const { data, error } = await q;
  if (error || !data?.length) {
    if (uploaded) await removeStoredImage(uploaded);
    if (error && /duplicate key|academy_courses_slug_key/i.test(error.message)) return "There's already a course with this title. Use a different title.";
    return error ? adminFriendly(error.message) : "Not allowed — your role can't change the Academy.";
  }
  if (existing && (uploaded || photo === "remove")) await removeStoredImage(existing.imageUrl);
  return null;
}

export async function setCoursePublished(id: string, published: boolean): Promise<string | null> {
  const { data, error } = await db().from("academy_courses").update({ published }).eq("id", id).select("id");
  if (error) return adminFriendly(error.message);
  return data?.length ? null : "Not allowed — your role can't change the Academy.";
}

export async function deleteCourse(c: AcademyCourse): Promise<string | null> {
  const { data, error } = await db().from("academy_courses").delete().eq("id", c.id).select("id");
  if (error) return adminFriendly(error.message);
  if (!data?.length) return "Not allowed — your role can't change the Academy.";
  await removeStoredImage(c.imageUrl);
  return null;
}

/* ───────────────────────── admin: enquiries ───────────────────────── */

export const ENQUIRY_STATUSES = ["New", "Contacted", "Enrolled", "Not interested"] as const;
export type EnquiryStatus = (typeof ENQUIRY_STATUSES)[number];

export type Enquiry = {
  id: number;
  courseId: string | null;
  courseTitle: string;
  name: string;
  phone: string;
  email: string;
  message: string;
  status: EnquiryStatus;
  createdAt: string;
};

type EnquiryRow = {
  id: number;
  course_id: string | null;
  course_title: string;
  name: string;
  phone: string;
  email: string;
  message: string;
  status: EnquiryStatus;
  created_at: string;
};

export async function listEnquiries(): Promise<Enquiry[]> {
  if (!supabaseReady()) return [];
  const { data, error } = await db().from("academy_enquiries").select("*").order("created_at", { ascending: false }).limit(2000);
  if (error) throw new Error(adminFriendly(error.message));
  return (data as EnquiryRow[]).map((r) => ({
    id: r.id,
    courseId: r.course_id,
    courseTitle: r.course_title,
    name: r.name,
    phone: r.phone,
    email: r.email,
    message: r.message,
    status: r.status,
    createdAt: r.created_at,
  }));
}

export async function setEnquiryStatus(id: number, status: EnquiryStatus): Promise<string | null> {
  const { data, error } = await db().from("academy_enquiries").update({ status }).eq("id", id).select("id");
  if (error) return adminFriendly(error.message);
  return data?.length ? null : "Not allowed — your role can't manage enquiries.";
}

export async function deleteEnquiry(id: number): Promise<string | null> {
  const { data, error } = await db().from("academy_enquiries").delete().eq("id", id).select("id");
  if (error) return adminFriendly(error.message);
  return data?.length ? null : "Not allowed — only roles that can edit the Academy can delete enquiries.";
}
