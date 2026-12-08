"use client";

import Picker from "@/components/Picker";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import DatePicker from "@/components/DatePicker";
import {
  SCOPE_LABELS,
  couponValue,
  deleteCoupon,
  listCoupons,
  normalizeCode,
  saveCoupon,
  setCouponActive,
  type Coupon,
  type CouponInput,
  type CouponKind,
  type CouponScope,
} from "@/lib/coupons";
import { formatNaira } from "@/lib/shop-data";
import Busy from "@/components/Busy";
import { confirmAction, toast } from "./Toast";
import { Badge, Card, Field, PageHeader, btn, inputClass, table } from "./ui";

/* /admin/coupons — discount codes. Create them here and switch them on or off:
   the website uses them straight away (no new upload). Coupons take money off
   products and/or services, never the delivery fee. */

const EMPTY: CouponInput = {
  code: "",
  description: "",
  kind: "percent",
  amount: 10,
  appliesTo: "products",
  minOrder: 0,
  startsOn: null,
  endsOn: null,
  maxUses: null,
  oncePerCustomer: true,
  active: true,
};

const lagosToday = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Africa/Lagos" }).format(new Date());
const shortDate = (ymd: string) =>
  new Date(`${ymd}T12:00:00Z`).toLocaleDateString("en-NG", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });

/** What a customer would see right now. */
function state(c: Coupon): { label: string; tone: "green" | "grey" | "amber" | "red" } {
  const today = lagosToday();
  if (!c.active) return { label: "Off", tone: "grey" };
  if (c.endsOn && today > c.endsOn) return { label: "Expired", tone: "red" };
  if (c.startsOn && today < c.startsOn) return { label: "Scheduled", tone: "amber" };
  if (c.maxUses !== null && c.uses >= c.maxUses) return { label: "Used up", tone: "red" };
  return { label: "Live", tone: "green" };
}

export default function CouponsScreen() {
  const [coupons, setCoupons] = useState<Coupon[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [editing, setEditing] = useState<Coupon | null>(null);
  const [busyId, setBusyId] = useState("");

  const reload = useCallback(async () => {
    try {
      setCoupons(await listCoupons());
      setError("");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load coupons.");
    } finally {
      setLoading(false);
    }
  }, []);

  // First load (state is set when the request comes back, not inside the effect).
  useEffect(() => {
    let live = true;
    listCoupons()
      .then((list) => live && setCoupons(list))
      .catch((e: unknown) => live && setError(e instanceof Error ? e.message : "Could not load coupons."))
      .finally(() => live && setLoading(false));
    return () => {
      live = false;
    };
  }, []);

  async function toggle(c: Coupon) {
    setBusyId(c.id);
    const err = await setCouponActive(c.id, !c.active);
    await reload();
    setBusyId("");
    toast(err ?? `${c.code} is now ${c.active ? "off" : "on"}.`, !err);
  }

  async function remove(c: Coupon) {
    if (!(await confirmAction({ title: `Delete coupon ${c.code}?`, message: "Orders that used it keep their discount.", confirmLabel: "Delete coupon", danger: true }))) return;
    setBusyId(c.id);
    const err = await deleteCoupon(c.id);
    await reload();
    setBusyId("");
    if (editing?.id === c.id) setEditing(null);
    toast(err ?? `${c.code} deleted.`, !err);
  }

  const live = coupons.filter((c) => state(c).label === "Live").length;

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Coupons"
        description="Discount codes for shop products and services (never delivery). Switch a coupon on or off and the website changes straight away."
      />

      {error && (
        <p role="alert" className="rounded-xl bg-red-50 px-3.5 py-2.5 text-sm text-red-700">
          {error}
        </p>
      )}

      <div className="grid gap-6 lg:grid-cols-3 lg:items-start">
        <Card title="All coupons" description={loading ? undefined : `${live} live now`} className="lg:col-span-2" flush>
          <div className={table.wrap}>
            <table className={table.table}>
              <thead>
                <tr>
                  <th className={table.th}>Code</th>
                  <th className={table.th}>Discount</th>
                  <th className={table.th}>Rules</th>
                  <th className={table.th}>Used</th>
                  <th className={table.th}>On / off</th>
                  <th className={`${table.th} text-right`}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {loading && (
                  <tr>
                    <td colSpan={6} className="px-5 py-12 text-center text-sm text-ink/50">
                      Loading coupons
                    </td>
                  </tr>
                )}
                {!loading && coupons.length === 0 && !error && (
                  <tr>
                    <td colSpan={6} className="px-5 py-12 text-center text-sm text-ink/50">
                      No coupons yet. Create one with the form.
                    </td>
                  </tr>
                )}
                {coupons.map((c) => {
                  const s = state(c);
                  const rules = [
                    c.minOrder > 0 ? `Min. ${formatNaira(c.minOrder)}` : "",
                    c.startsOn ? `From ${shortDate(c.startsOn)}` : "",
                    c.endsOn ? `Until ${shortDate(c.endsOn)}` : "",
                    c.oncePerCustomer ? "Once per customer" : "",
                  ].filter(Boolean);
                  return (
                    <tr key={c.id} className={table.row}>
                      <td className={table.td}>
                        <p className="font-mono font-bold">{c.code}</p>
                        {c.description && <p className="max-w-[12rem] truncate text-xs text-ink/50">{c.description}</p>}
                      </td>
                      <td className={table.td}>
                        <p className="font-semibold">{couponValue(c)}</p>
                        <p className="text-xs text-ink/50">{SCOPE_LABELS[c.appliesTo]}</p>
                      </td>
                      <td className={`${table.td} text-xs text-ink/60`}>{rules.length ? rules.map((r) => <p key={r}>{r}</p>) : "—"}</td>
                      <td className={`${table.td} tabular-nums`}>
                        <p>
                          {c.uses}
                          {c.maxUses !== null && <span className="text-ink/45"> / {c.maxUses}</span>}
                        </p>
                        {c.discountGiven > 0 && <p className="text-xs text-ink/50">−{formatNaira(c.discountGiven)}</p>}
                      </td>
                      <td className={table.td}>
                        <div className="flex items-center gap-2.5">
                          <Switch on={c.active} busy={busyId === c.id} label={`Switch ${c.code} ${c.active ? "off" : "on"}`} onChange={() => void toggle(c)} />
                          <Badge tone={s.tone}>{s.label}</Badge>
                        </div>
                      </td>
                      <td className={`${table.td} text-right`}>
                        <button type="button" onClick={() => setEditing(c)} className={btn.ghost}>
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
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>

        <CouponForm
          key={editing?.id ?? "new"}
          editing={editing}
          onCancel={() => setEditing(null)}
          onSaved={async () => {
            setEditing(null);
            await reload();
          }}
        />
      </div>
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

function CouponForm({ editing, onCancel, onSaved }: { editing: Coupon | null; onCancel: () => void; onSaved: () => Promise<void> }) {
  const [f, setF] = useState<CouponInput>(editing ? { ...editing } : EMPTY);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const set = <K extends keyof CouponInput>(k: K, v: CouponInput[K]) => setF((cur) => ({ ...cur, [k]: v }));
  const num = (v: string) => Math.max(0, Math.round(Number(v.replace(/[^0-9]/g, "")) || 0));

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    const code = normalizeCode(f.code);
    if (!/^[A-Z0-9_-]{3,30}$/.test(code)) return setError("Use 3–30 letters, numbers, - or _ for the code, e.g. SPIN10.");
    if (f.amount < 1) return setError("Enter the discount.");
    if (f.kind === "percent" && f.amount > 100) return setError("A percentage can't be more than 100.");
    if (f.startsOn && f.endsOn && f.endsOn < f.startsOn) return setError("The end date is before the start date.");
    setPending(true);
    setError("");
    const err = await saveCoupon({ ...f, code }, editing?.id);
    setPending(false);
    if (err) return setError(err);
    toast(editing ? `${code} saved.` : `${code} created${f.active ? " and live" : ""}.`);
    if (!editing) setF(EMPTY);
    await onSaved();
  }

  return (
    <Card title={editing ? `Edit ${editing.code}` : "New coupon"} description={editing ? `Used ${editing.uses} time${editing.uses === 1 ? "" : "s"} so far.` : "Customers type the code at checkout or on the booking form."}>
      <form onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
        <Field label="Code" hint="What customers type, e.g. SPIN10. Letters and numbers.">
          <input
            value={f.code}
            onChange={(e) => set("code", e.target.value.toUpperCase().replace(/\s+/g, ""))}
            maxLength={30}
            placeholder="SPIN10"
            autoComplete="off"
            className={`${inputClass} font-mono uppercase`}
          />
        </Field>

        <div className="grid grid-cols-2 gap-3">
          <Field label="Type">
            <Picker
              label="Type"
              value={f.kind}
              onChange={(v) => set("kind", v as CouponKind)}
              options={[
                { value: "percent", label: "Percent off (%)" },
                { value: "fixed", label: "Naira off (₦)" },
              ]}
            />
          </Field>
          <Field label={f.kind === "percent" ? "Percent" : "Amount (₦)"}>
            <input value={f.amount || ""} onChange={(e) => set("amount", num(e.target.value))} inputMode="numeric" placeholder={f.kind === "percent" ? "10" : "2000"} className={inputClass} />
          </Field>
        </div>

        <Field label="Applies to" hint="Coupons never take money off the delivery fee.">
          <Picker
            label="Applies to"
            value={f.appliesTo}
            onChange={(v) => set("appliesTo", v as CouponScope)}
            options={[
              { value: "products", label: "Shop products" },
              { value: "services", label: "Services", hint: "Booking form & point of sale" },
              { value: "both", label: "Products & services" },
            ]}
          />
        </Field>

        <Field label="Minimum spend (₦, optional)" hint="On the products / services the coupon covers. Leave 0 for none.">
          <input value={f.minOrder || ""} onChange={(e) => set("minOrder", num(e.target.value))} inputMode="numeric" placeholder="0" className={inputClass} />
        </Field>

        <div className="grid grid-cols-2 gap-3">
          <Field label="Starts (optional)">
            <DatePicker label="Coupon starts" placeholder="Any time" value={f.startsOn ?? null} max={f.endsOn} onChange={(v) => set("startsOn", v)} />
          </Field>
          <Field label="Ends (optional)">
            <DatePicker label="Coupon ends" placeholder="Never" value={f.endsOn ?? null} min={f.startsOn} onChange={(v) => set("endsOn", v)} />
          </Field>
        </div>

        <Field label="Total uses allowed (optional)" hint="Leave blank for no limit.">
          <input
            value={f.maxUses ?? ""}
            onChange={(e) => set("maxUses", e.target.value.trim() === "" ? null : num(e.target.value) || null)}
            inputMode="numeric"
            placeholder="No limit"
            className={inputClass}
          />
        </Field>

        <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-ink/10 p-3">
          <input type="checkbox" checked={f.oncePerCustomer} onChange={(e) => set("oncePerCustomer", e.target.checked)} className="mt-0.5 h-4 w-4 accent-[var(--color-brand)]" />
          <span>
            <span className="block text-sm font-medium">Once per customer</span>
            <span className="block text-xs text-ink/55">Checked by account, email or phone number.</span>
          </span>
        </label>

        <Field label="Note for the team (optional)" hint="Only staff see this, e.g. Easter promo.">
          <input value={f.description} onChange={(e) => set("description", e.target.value)} maxLength={120} className={inputClass} />
        </Field>

        <label className="flex cursor-pointer items-center gap-3">
          <input type="checkbox" checked={f.active} onChange={(e) => set("active", e.target.checked)} className="h-4 w-4 accent-[var(--color-brand)]" />
          <span className="text-sm font-medium">On (customers can use it)</span>
        </label>

        {error && (
          <p role="alert" className="rounded-xl bg-red-50 px-3.5 py-2.5 text-sm text-red-700">
            {error}
          </p>
        )}

        <div className="flex gap-2">
          {editing && (
            <button type="button" onClick={onCancel} className={`${btn.secondary} flex-1`}>
              Cancel
            </button>
          )}
          <button type="submit" disabled={pending} className={`${btn.primary} flex-1 disabled:cursor-wait disabled:opacity-60`}>
            {pending ? <Busy text="Saving" /> : editing ? "Save changes" : "Create coupon"}
          </button>
        </div>
      </form>
    </Card>
  );
}
