"use client";

import Picker from "@/components/Picker";
import { useEffect, useState } from "react";
import { confirmAction, toast } from "@/components/admin/Toast";
import { Badge, Card, PageHeader, STATUS_TONE, SearchInput, Select, StatCard, grid, Toolbar, btn, table } from "@/components/admin/ui";
import { formatOrderDate } from "@/lib/order-data";
import {
  APPLICATION_STATUSES,
  DEPARTMENTS,
  cvLink,
  deleteApplication,
  listApplications,
  setApplicationStatus,
  type Application,
  type ApplicationStatus,
} from "@/lib/careers";

/* Admin → Careers: CVs sent from /careers (supabase/careers.sql). */
export default function CareersScreen() {
  const [apps, setApps] = useState<Application[] | null>(null);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("All statuses");
  const [dept, setDept] = useState("All departments");
  const [busy, setBusy] = useState<number | null>(null);

  const load = () =>
    listApplications()
      .then((list) => {
        setApps(list);
        setError("");
      })
      .catch((err) => setError(err instanceof Error ? err.message : "Could not load applications."));

  useEffect(() => {
    let active = true;
    listApplications()
      .then((list) => active && setApps(list))
      .catch((err) => active && setError(err instanceof Error ? err.message : "Could not load applications."));
    return () => {
      active = false;
    };
  }, []);

  const all = apps ?? [];
  const count = (s: ApplicationStatus) => all.filter((a) => a.status === s).length;
  const q = query.trim().toLowerCase();
  const shown = all.filter(
    (a) =>
      (!q || `${a.firstName} ${a.lastName} ${a.email} ${a.phone} ${a.experience}`.toLowerCase().includes(q)) &&
      (status === "All statuses" || a.status === status) &&
      (dept === "All departments" || a.department === dept),
  );

  async function openCv(a: Application) {
    setBusy(a.id);
    const url = await cvLink(a.cvPath);
    setBusy(null);
    if (!url) return toast("Couldn't open this CV.", false);
    window.open(url, "_blank", "noopener");
    if (a.status === "New") void change(a, "Reviewed", true);
  }

  async function change(a: Application, next: ApplicationStatus, quiet = false) {
    const err = await setApplicationStatus(a.id, next);
    if (err) return toast(err, false);
    if (!quiet) toast(`${a.firstName} ${a.lastName}: ${next}`);
    void load();
  }

  async function remove(a: Application) {
    if (!(await confirmAction({ title: `Delete ${a.firstName} ${a.lastName}'s application?`, message: "Their CV is deleted too. This can't be undone.", confirmLabel: "Delete", danger: true }))) return;
    setBusy(a.id);
    const err = await deleteApplication(a);
    setBusy(null);
    if (err) return toast(err, false);
    toast("Application deleted");
    void load();
  }

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Careers" description="CVs sent from the Careers page on the website." />
      {error && (
        <p role="alert" className="rounded-xl bg-red-50 px-3.5 py-2.5 text-sm text-red-700">
          {error}
        </p>
      )}

      <div className={grid.stats}>
        <StatCard label="New" value={String(count("New"))} icon="customers" />
        <StatCard label="Reviewed" value={String(count("Reviewed"))} />
        <StatCard label="Shortlisted" value={String(count("Shortlisted"))} />
        <StatCard label="All applications" value={String(all.length)} />
      </div>

      <Card flush>
        <Toolbar>
          <SearchInput placeholder="Search name, email, phone or experience" value={query} onChange={setQuery} />
          <Select label="Status" options={["All statuses", ...APPLICATION_STATUSES]} value={status} onChange={setStatus} />
          <Select label="Department" options={["All departments", ...DEPARTMENTS]} value={dept} onChange={setDept} />
        </Toolbar>
        <div className={table.wrap}>
          <table className={table.table}>
            <thead>
              <tr>
                <th className={table.th}>Applicant</th>
                <th className={table.th}>Sent</th>
                <th className={table.th}>Department</th>
                <th className={table.th}>Experience</th>
                <th className={table.th}>Status</th>
                <th className={`${table.th} text-right`}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {shown.map((a) => (
                <tr key={a.id} className={`${table.row} ${a.status === "New" ? "bg-brand/[0.04]" : ""}`}>
                  <td className={table.td}>
                    <p className={a.status === "New" ? "font-bold" : "font-medium"}>
                      {a.firstName} {a.lastName}
                    </p>
                    <p className="text-xs text-ink/55">
                      <a href={`tel:${a.phone.replace(/\s/g, "")}`} className="hover:text-brand">
                        {a.phone}
                      </a>
                      {" · "}
                      <a href={`mailto:${a.email}`} className="hover:text-brand">
                        {a.email}
                      </a>
                    </p>
                    {a.address && <p className="mt-0.5 max-w-xs truncate text-xs text-ink/45">{a.address}</p>}
                  </td>
                  <td className={`${table.td} whitespace-nowrap text-ink/60`}>{formatOrderDate(a.createdAt)}</td>
                  <td className={`${table.td} text-ink/70`}>{a.department || "—"}</td>
                  <td className={`${table.td} max-w-[14rem] whitespace-normal text-ink/70`}>{a.experience || "—"}</td>
                  <td className={table.td}>
                    <Badge tone={STATUS_TONE[a.status] ?? "grey"}>{a.status}</Badge>
                    <Picker
                      label={`Status for ${a.firstName} ${a.lastName}`}
                      value={a.status}
                      onChange={(v) => void change(a, v as ApplicationStatus)}
                      options={APPLICATION_STATUSES}
                      wrapperClassName="mt-1.5"
                      className={smallSelect}
                    />
                  </td>
                  <td className={`${table.td} whitespace-nowrap text-right`}>
                    {a.cvPath ? (
                      <button type="button" disabled={busy === a.id} onClick={() => void openCv(a)} className={btn.ghost}>
                        Download CV
                      </button>
                    ) : (
                      <span className="text-xs text-ink/40">No CV</span>
                    )}
                    <button type="button" disabled={busy === a.id} onClick={() => void remove(a)} className={`${btn.ghost} text-red-700`}>
                      Delete
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {apps === null && !error && <p className="px-4 py-12 text-center text-sm text-ink/50">Loading…</p>}
          {apps !== null && all.length === 0 && <p className="px-4 py-12 text-center text-sm text-ink/50">No applications yet.</p>}
          {all.length > 0 && shown.length === 0 && <p className="px-4 py-12 text-center text-sm text-ink/50">No applications match your search.</p>}
        </div>
      </Card>
    </div>
  );
}

const smallSelect =
  "w-auto min-w-[8.5rem] rounded-lg border border-ink/15 bg-paper px-2.5 py-1.5 text-xs font-medium text-ink outline-none transition-colors hover:border-ink/30 focus-visible:border-brand";
