"use client";

import { db, supabaseReady } from "./supabase";

/* Careers — CV submissions from /careers (supabase/careers.sql).
   Applicants don't sign in. CVs go to the private "cvs" bucket; only the team
   (customers.view) can list applications and open CVs (Admin → Careers). */

export const DEPARTMENTS = [
  "Laundry & dry cleaning",
  "Pressing & finishing",
  "Tailoring & alterations",
  "Shoe repair",
  "Upholstery & rug cleaning",
  "Janitorial & pest control",
  "Product sales & shop",
  "Front desk & customer service",
  "Delivery & logistics",
  "Training Academy",
  "Admin & accounts",
  "Other",
] as const;

export const CV_MAX_BYTES = 1024 * 1024; // 1 MB
const CV_TYPES: Record<string, string> = {
  pdf: "application/pdf",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  doc: "application/msword",
};
export const CV_ACCEPT = ".pdf,.docx,.doc,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/msword";

const ext = (name: string) => name.split(".").pop()?.toLowerCase() ?? "";

/** null if the file is fine, else what's wrong with it. */
export function checkCv(file: File): string | null {
  if (!CV_TYPES[ext(file.name)]) return "Upload a PDF or Word (.docx) file.";
  if (file.size > CV_MAX_BYTES) return "Your CV is larger than 1 MB. Please upload a smaller file.";
  return null;
}

const friendly = (m: string) =>
  /job_applications|submit_application|schema cache|does not exist|could not find/i.test(m)
    ? "Applications aren't open on the website yet. Please try again later or call us."
    : m;

export type NewApplication = {
  firstName: string;
  lastName: string;
  phone: string;
  email: string;
  address: string;
  department: string;
  experience: string;
  cv: File | null;
};

export async function submitApplication(a: NewApplication): Promise<{ id?: number; error?: string }> {
  if (!supabaseReady()) return { error: "Applications aren't available right now. Please call us." };
  let cvPath = "";
  if (a.cv) {
    const bad = checkCv(a.cv);
    if (bad) return { error: bad };
    const e = ext(a.cv.name);
    cvPath = `pending/${crypto.randomUUID()}/cv-${Math.random().toString(36).slice(2, 8)}.${e}`;
    const { error } = await db().storage.from("cvs").upload(cvPath, a.cv, { contentType: CV_TYPES[e], upsert: false });
    if (error) return { error: "Your CV couldn't be uploaded. Use a PDF or Word file under 1 MB." };
  }
  const { data, error } = await db().rpc("submit_application", {
    p_first_name: a.firstName,
    p_last_name: a.lastName,
    p_phone: a.phone,
    p_email: a.email,
    p_address: a.address,
    p_department: a.department,
    p_experience: a.experience,
    p_cv_path: cvPath,
  });
  if (error) return { error: friendly(error.message) };
  return { id: data as number };
}

/* ───────────────────────── admin ───────────────────────── */

export const APPLICATION_STATUSES = ["New", "Reviewed", "Shortlisted", "Not suitable"] as const;
export type ApplicationStatus = (typeof APPLICATION_STATUSES)[number];

export type Application = {
  id: number;
  firstName: string;
  lastName: string;
  phone: string;
  email: string;
  address: string;
  department: string;
  experience: string;
  cvPath: string;
  status: ApplicationStatus;
  createdAt: string;
};

type Row = {
  id: number;
  first_name: string;
  last_name: string;
  phone: string;
  email: string;
  address: string;
  department: string;
  experience: string;
  cv_path: string;
  status: ApplicationStatus;
  created_at: string;
};

const adminFriendly = (m: string) =>
  /job_applications/.test(m) && /does not exist|schema cache/i.test(m) ? "Careers isn't set up yet — run supabase/careers.sql in Supabase." : m;

export async function listApplications(): Promise<Application[]> {
  if (!supabaseReady()) return [];
  const { data, error } = await db().from("job_applications").select("*").order("created_at", { ascending: false }).limit(1000);
  if (error) throw new Error(adminFriendly(error.message));
  return (data as Row[]).map((r) => ({
    id: r.id,
    firstName: r.first_name,
    lastName: r.last_name,
    phone: r.phone,
    email: r.email,
    address: r.address,
    department: r.department,
    experience: r.experience,
    cvPath: r.cv_path,
    status: r.status,
    createdAt: r.created_at,
  }));
}

/** A short-lived link to download a CV (10 minutes). */
export async function cvLink(path: string): Promise<string | null> {
  const { data } = await db().storage.from("cvs").createSignedUrl(path, 600, { download: true });
  return data?.signedUrl ?? null;
}

export async function setApplicationStatus(id: number, status: ApplicationStatus): Promise<string | null> {
  const { data, error } = await db().from("job_applications").update({ status }).eq("id", id).select("id");
  if (error) return adminFriendly(error.message);
  return data?.length ? null : "Not allowed — your role can't manage applications.";
}

export async function deleteApplication(a: Application): Promise<string | null> {
  const { data, error } = await db().from("job_applications").delete().eq("id", a.id).select("id");
  if (error) return adminFriendly(error.message);
  if (!data?.length) return "Not allowed — your role can't manage applications.";
  if (a.cvPath) await db().storage.from("cvs").remove([a.cvPath]);
  return null;
}
