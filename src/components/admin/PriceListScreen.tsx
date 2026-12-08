"use client";

import { useRef, useState } from "react";
import { useAdminSession } from "@/lib/admin-auth";
import { downloadCsv, today } from "@/lib/csv";
import { bulkUploadServices, deleteServices, saveService, setServiceActive, useServicePrices, type ServicePrice } from "@/lib/service-prices";
import { formatNaira } from "@/lib/shop-data";
import Busy from "@/components/Busy";
import { confirmAction, toast } from "./Toast";
import { Badge, Card, Field, PageHeader, SearchInput, Select, StatCard, grid, Toolbar, btn, inputClass, table } from "./ui";

/* Admin → Price list: fixed-price services sold at the front desk (supabase/pos.sql).
   They appear as buttons on the Point of sale "Services" tab. CSV export + bulk upload. */

const fmtDate = (iso: string) => new Date(iso).toLocaleDateString("en-NG", { day: "2-digit", month: "short", year: "numeric" });

export default function PriceListScreen() {
  const { items, loading, error, reload } = useServicePrices();
  const { can } = useAdminSession();
  const canEdit = can("products.edit");
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("All categories");
  const [status, setStatus] = useState("All");
  const [selected, setSelected] = useState<string[]>([]);
  const [editing, setEditing] = useState<ServicePrice | "new" | null>(null);
  const [uploading, setUploading] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const categories = ["All categories", ...[...new Set(items.map((i) => i.category).filter(Boolean))].sort()];
  const q = query.trim().toLowerCase();
  const shown = items.filter(
    (i) =>
      (!q || `${i.name} ${i.description} ${i.category}`.toLowerCase().includes(q)) &&
      (category === "All categories" || i.category === category) &&
      (status === "All" || (status === "Active") === i.active),
  );
  const allChecked = shown.length > 0 && shown.every((i) => selected.includes(i.id));

  function exportCsv() {
    downloadCsv(
      `spinning-top-price-list-${today()}`,
      ["Name", "Description", "Category", "Price (NGN)", "Status", "Created", "Updated"],
      shown.map((i) => [i.name, i.description, i.category, i.price, i.active ? "Active" : "Hidden", fmtDate(i.createdAt), fmtDate(i.updatedAt)]),
    );
  }

  async function upload(file: File | undefined) {
    if (!file) return;
    setUploading(true);
    const res = await bulkUploadServices(await file.text(), items);
    setUploading(false);
    if (fileRef.current) fileRef.current.value = "";
    if (res.error) return toast(res.error, false);
    toast(`Upload done: ${res.added} added, ${res.updated} updated${res.skipped ? `, ${res.skipped} skipped` : ""}.`);
    void reload();
  }

  async function removeSelected(ids: string[]) {
    if (!(await confirmAction({ title: `Delete ${ids.length} service${ids.length === 1 ? "" : "s"}?`, message: "They come off the price list. Past sales are not affected.", confirmLabel: "Delete", danger: true }))) return;
    const err = await deleteServices(ids);
    if (err) return toast(err, false);
    toast("Deleted");
    setSelected([]);
    void reload();
  }

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Price list"
        description="Services the front desk sells, with their prices. They show as buttons on the Point of sale “Services” tab."
        actions={
          <>
            <button type="button" onClick={exportCsv} disabled={!shown.length} className={`${btn.secondary} disabled:opacity-50`}>
              Export CSV
            </button>
            {canEdit && (
              <>
                <input ref={fileRef} type="file" accept=".csv,text/csv" className="sr-only" id="bulk-upload" onChange={(e) => void upload(e.target.files?.[0])} />
                <label htmlFor="bulk-upload" className={`${btn.secondary} ${uploading ? "pointer-events-none opacity-60" : ""}`}>
                  {uploading ? <Busy text="Uploading" /> : "Bulk upload (CSV)"}
                </label>
                <button type="button" onClick={() => setEditing("new")} className={btn.primary}>
                  + Add service
                </button>
              </>
            )}
          </>
        }
      />

      {error && (
        <p role="alert" className="rounded-xl bg-red-50 px-3.5 py-2.5 text-sm text-red-700">
          {error}
        </p>
      )}

      <div className={grid.stats}>
        <StatCard label="Services" value={String(items.length)} icon="wallet" />
        <StatCard label="Active (shown in the till)" value={String(items.filter((i) => i.active).length)} />
        <StatCard label="Categories" value={String(categories.length - 1)} />
      </div>

      {canEdit && (
        <p className="text-xs text-ink/55">
          Bulk upload: a CSV with columns <b>Name</b> and <b>Price</b> (or Unit Price), plus optional <b>Description</b> and <b>Category</b> — e.g. an export from
          another system. Rows with the same name and description update the price; new rows are added.
        </p>
      )}

      <Card flush>
        <Toolbar>
          <SearchInput placeholder="Search by name, description or category" value={query} onChange={setQuery} />
          <Select label="Category" options={categories} value={category} onChange={setCategory} />
          <Select label="Status" options={["All", "Active", "Hidden"]} value={status} onChange={setStatus} />
          {canEdit && selected.length > 0 && (
            <button type="button" onClick={() => void removeSelected(selected)} className={btn.danger}>
              Delete {selected.length} selected
            </button>
          )}
        </Toolbar>
        <div className={table.wrap}>
          <table className={table.table}>
            <thead>
              <tr>
                {canEdit && (
                  <th className={`${table.th} w-10`}>
                    <input
                      type="checkbox"
                      checked={allChecked}
                      onChange={() => setSelected(allChecked ? [] : shown.map((i) => i.id))}
                      aria-label="Select all"
                      className="h-4 w-4 cursor-pointer accent-brand"
                    />
                  </th>
                )}
                <th className={table.th}>Name</th>
                <th className={table.th}>Category</th>
                <th className={`${table.th} text-right`}>Price</th>
                <th className={table.th}>Status</th>
                <th className={table.th}>Updated</th>
                {canEdit && <th className={`${table.th} text-right`}>Actions</th>}
              </tr>
            </thead>
            <tbody>
              {shown.map((i) => (
                <tr key={i.id} className={table.row}>
                  {canEdit && (
                    <td className={table.td}>
                      <input
                        type="checkbox"
                        checked={selected.includes(i.id)}
                        onChange={() => setSelected((cur) => (cur.includes(i.id) ? cur.filter((x) => x !== i.id) : [...cur, i.id]))}
                        aria-label={`Select ${i.name}`}
                        className="h-4 w-4 cursor-pointer accent-brand"
                      />
                    </td>
                  )}
                  <td className={`${table.td} max-w-sm whitespace-normal`}>
                    <p className="font-semibold">{i.name}</p>
                    {i.description && <p className="text-xs text-ink/55">{i.description}</p>}
                    <span className="mt-1 inline-block rounded-full border border-ink/15 px-2 py-0.5 text-[10px] font-semibold text-ink/60">Service</span>
                  </td>
                  <td className={`${table.td} text-ink/65`}>{i.category || "—"}</td>
                  <td className={`${table.td} text-right font-semibold tabular-nums`}>{formatNaira(i.price)}</td>
                  <td className={table.td}>
                    {canEdit ? (
                      <button
                        type="button"
                        onClick={async () => {
                          const err = await setServiceActive(i.id, !i.active);
                          if (err) return toast(err, false);
                          void reload();
                        }}
                        title={i.active ? "Click to hide from the till" : "Click to show in the till"}
                        className="cursor-pointer"
                      >
                        <Badge tone={i.active ? "green" : "grey"}>{i.active ? "Active" : "Hidden"}</Badge>
                      </button>
                    ) : (
                      <Badge tone={i.active ? "green" : "grey"}>{i.active ? "Active" : "Hidden"}</Badge>
                    )}
                  </td>
                  <td className={`${table.td} whitespace-nowrap text-ink/55`}>{fmtDate(i.updatedAt)}</td>
                  {canEdit && (
                    <td className={`${table.td} whitespace-nowrap text-right`}>
                      <button type="button" onClick={() => setEditing(i)} className={btn.ghost}>
                        Edit
                      </button>
                      <button type="button" onClick={() => void removeSelected([i.id])} className={`${btn.ghost} text-red-700`}>
                        Delete
                      </button>
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
          {loading && <p className="px-4 py-12 text-center text-sm text-ink/50">Loading…</p>}
          {!loading && items.length === 0 && !error && (
            <p className="px-4 py-12 text-center text-sm text-ink/50">No services yet. Click “+ Add service” or use “Bulk upload (CSV)”.</p>
          )}
          {items.length > 0 && shown.length === 0 && <p className="px-4 py-12 text-center text-sm text-ink/50">No services match your search.</p>}
        </div>
      </Card>

      {editing && (
        <ServiceForm
          item={editing === "new" ? null : editing}
          categories={categories.slice(1)}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            void reload();
          }}
        />
      )}
    </div>
  );
}

function ServiceForm({ item, categories, onClose, onSaved }: { item: ServicePrice | null; categories: string[]; onClose: () => void; onSaved: () => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  return (
    <div className="fixed inset-0 z-[90] flex items-start justify-center overflow-y-auto bg-ink/40 p-4" role="dialog" aria-modal="true" aria-label={item ? "Edit service" : "Add service"}>
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          const d = new FormData(e.currentTarget);
          const get = (k: string) => String(d.get(k) ?? "");
          setBusy(true);
          const err = await saveService(
            {
              name: get("name"),
              description: get("description"),
              category: get("category"),
              price: Number(get("price").replace(/[^0-9.]/g, "")),
              active: d.get("active") === "on",
            },
            item?.id,
          );
          setBusy(false);
          if (err) return setError(err);
          toast(item ? "Service saved" : "Service added");
          onSaved();
        }}
        className="my-auto flex w-full max-w-lg flex-col gap-4 rounded-2xl bg-paper p-5 shadow-2xl sm:p-6"
      >
        <h2 className="font-display text-lg font-semibold">{item ? "Edit service" : "Add service"}</h2>
        <Field label="Name" hint="e.g. 2 pieces Suit">
          <input name="name" defaultValue={item?.name} required maxLength={120} className={inputClass} autoFocus />
        </Field>
        <Field label="Description" hint="e.g. Complete Service, Coloured">
          <input name="description" defaultValue={item?.description} maxLength={300} className={inputClass} />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Category" hint="e.g. Suits, Shirts, Native wear">
            <input name="category" defaultValue={item?.category} list="service-categories" maxLength={60} className={inputClass} />
            <datalist id="service-categories">
              {categories.map((c) => (
                <option key={c} value={c} />
              ))}
            </datalist>
          </Field>
          <Field label="Price (₦)">
            <input name="price" defaultValue={item?.price} required inputMode="numeric" className={inputClass} placeholder="3000" />
          </Field>
        </div>
        <label className="flex cursor-pointer items-center gap-2 text-sm">
          <input type="checkbox" name="active" defaultChecked={item?.active ?? true} className="h-4 w-4 accent-brand" />
          Show in the till (active)
        </label>
        {error && (
          <p role="alert" className="rounded-xl bg-red-50 px-3 py-2 text-sm text-red-700">
            {error}
          </p>
        )}
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} className={btn.secondary}>
            Cancel
          </button>
          <button type="submit" disabled={busy} className={`${btn.primary} disabled:opacity-60`}>
            {busy ? <Busy text="Saving" /> : "Save"}
          </button>
        </div>
      </form>
    </div>
  );
}
