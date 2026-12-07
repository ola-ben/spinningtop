"use client";

import { useState } from "react";
import { deleteZone, feeFor, saveZone, useDeliveryZones, type DeliveryZone } from "@/lib/delivery";
import { OUTLETS } from "@/lib/outlet-store";
import { formatNaira } from "@/lib/shop-data";
import Busy from "@/components/Busy";
import { toast } from "./Toast";
import { Badge, Card, Field, PageHeader, btn, inputClass, table } from "./ui";

/* /admin/delivery — areas customers can choose at checkout, with a delivery fee
   for each outlet (Oluyole / Dominion University). A blank fee means that outlet
   doesn't deliver to the area. Changes show on the website straight away. */

/** Read the per-outlet fee inputs (blank = not delivered from that outlet). */
const readPrices = (get: (outlet: string) => string): Record<string, number> =>
  Object.fromEntries(OUTLETS.map((o) => [o, get(o).trim()]).filter(([, v]) => v !== "").map(([o, v]) => [o, Number(v)]));

type Notice = { ok: boolean; text: string } | null;

export default function DeliveryScreen() {
  const { zones, loading, error, reload } = useDeliveryZones();
  const [notice, setNotice] = useState<Notice>(null);
  const [busyKey, setBusyKey] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);

  async function run(key: string, action: () => Promise<string | null>, success: string) {
    setBusyKey(key);
    setNotice(null);
    const err = await action();
    await reload();
    setBusyKey("");
    setNotice(null);
    toast(err ?? success, !err);
    return !err;
  }

  const activeCount = zones.filter((z) => z.active).length;

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title="Delivery" description="Areas customers can choose at checkout, with a delivery fee from each outlet. Leave a fee blank if that outlet doesn't deliver there." />

      {error && (
        <p role="alert" className="rounded-xl bg-red-50 px-3.5 py-2.5 text-sm text-red-700">
          {error}
        </p>
      )}
      {notice && (
        <p
          role={notice.ok ? "status" : "alert"}
          className={`rounded-xl px-3.5 py-2.5 text-sm ${notice.ok ? "bg-emerald-50 text-emerald-800" : "bg-red-50 text-red-700"}`}
        >
          {notice.text}
        </p>
      )}

      <div className="grid gap-6 lg:grid-cols-3">
        <Card title="Delivery areas" description={loading ? undefined : `${activeCount} shown at checkout`} className="lg:col-span-2" flush>
          <div className={table.wrap}>
            <table className={table.table}>
              <thead>
                <tr>
                  <th className={table.th}>Area</th>
                  {OUTLETS.map((o) => (
                    <th key={o} className={table.th}>
                      From {o}
                    </th>
                  ))}
                  <th className={table.th}>At checkout</th>
                  <th className={`${table.th} text-right`}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {loading && (
                  <tr>
                    <td colSpan={3 + OUTLETS.length} className="px-5 py-12 text-center text-sm text-ink/50">
                      Loading areas
                    </td>
                  </tr>
                )}
                {!loading && zones.length === 0 && (
                  <tr>
                    <td colSpan={3 + OUTLETS.length} className="px-5 py-12 text-center text-sm text-ink/50">
                      No areas yet. Add one on the right.
                    </td>
                  </tr>
                )}
                {zones.map((z) =>
                  editingId === z.id ? (
                    <EditRow
                      key={z.id}
                      zone={z}
                      busy={busyKey === `e:${z.id}`}
                      onCancel={() => setEditingId(null)}
                      onSave={async (area, outletPrices) => {
                        const ok = await run(`e:${z.id}`, () => saveZone({ id: z.id, area, outletPrices }), `${area} updated.`);
                        if (ok) setEditingId(null);
                      }}
                    />
                  ) : (
                    <tr key={z.id} className={table.row}>
                      <td className={`${table.td} font-semibold`}>{z.area}</td>
                      {OUTLETS.map((o) => {
                        const fee = feeFor(z, o);
                        return (
                          <td key={o} className={`${table.td} tabular-nums`}>
                            {fee === null ? <span className="text-xs text-ink/40">Not delivered</span> : formatNaira(fee)}
                          </td>
                        );
                      })}
                      <td className={table.td}>
                        <button
                          type="button"
                          disabled={busyKey === `t:${z.id}`}
                          onClick={() =>
                            void run(
                              `t:${z.id}`,
                              () => saveZone({ id: z.id, area: z.area, price: z.price, active: !z.active }),
                              z.active ? `${z.area} hidden from checkout.` : `${z.area} shown at checkout.`,
                            )
                          }
                          className="cursor-pointer disabled:opacity-60"
                          title={z.active ? "Click to hide from checkout" : "Click to show at checkout"}
                        >
                          {busyKey === `t:${z.id}` ? (
                            <Busy text="Saving" />
                          ) : (
                            <Badge tone={z.active ? "green" : "grey"}>{z.active ? "Shown" : "Hidden"}</Badge>
                          )}
                        </button>
                      </td>
                      <td className={`${table.td} text-right`}>
                        <button type="button" onClick={() => setEditingId(z.id)} className={btn.ghost}>
                          Edit
                        </button>
                        <button
                          type="button"
                          disabled={busyKey === `d:${z.id}`}
                          onClick={() => {
                            if (!confirm(`Delete ${z.area}? Customers won't be able to choose it any more.`)) return;
                            void run(`d:${z.id}`, () => deleteZone(z.id), `${z.area} deleted.`);
                          }}
                          className={`${btn.ghost} text-red-600 hover:bg-red-50 disabled:opacity-60`}
                        >
                          {busyKey === `d:${z.id}` ? <Busy text="Deleting" /> : "Delete"}
                        </button>
                      </td>
                    </tr>
                  ),
                )}
              </tbody>
            </table>
          </div>
        </Card>

        <div className="flex flex-col gap-6">
          <Card title="Add area">
            <form
              className="grid gap-4"
              onSubmit={async (e) => {
                e.preventDefault();
                const form = e.currentTarget;
                const data = new FormData(form);
                const area = String(data.get("area") ?? "").trim();
                const outletPrices = readPrices((o) => String(data.get(`price:${o}`) ?? ""));
                const sortOrder = Math.max(0, ...zones.map((z) => z.sortOrder)) + 1;
                const ok = await run("add", () => saveZone({ area, outletPrices, sortOrder }), `${area} added. Customers can choose it at checkout now.`);
                if (ok) form.reset();
              }}
            >
              <Field label="Area">
                <input name="area" required minLength={2} maxLength={80} placeholder="e.g. Agodi GRA" className={inputClass} />
              </Field>
              {OUTLETS.map((o, i) => (
                <Field key={o} label={`Fee from ${o} (₦)`} hint={i === 0 ? "Leave blank if this outlet doesn't deliver there." : undefined}>
                  <input name={`price:${o}`} type="number" min={0} step={50} inputMode="numeric" placeholder={i === 0 ? "600" : "2000"} className={inputClass} />
                </Field>
              ))}
              <button type="submit" disabled={busyKey === "add"} className={`${btn.primary} disabled:opacity-60`}>
                {busyKey === "add" ? <Busy text="Adding" /> : "Add area"}
              </button>
            </form>
          </Card>

        </div>
      </div>
    </div>
  );
}

function EditRow({
  zone,
  busy,
  onCancel,
  onSave,
}: {
  zone: DeliveryZone;
  busy: boolean;
  onCancel: () => void;
  onSave: (area: string, outletPrices: Record<string, number>) => Promise<void>;
}) {
  const [area, setArea] = useState(zone.area);
  const [prices, setPrices] = useState<Record<string, string>>(() =>
    Object.fromEntries(OUTLETS.map((o) => [o, feeFor(zone, o)?.toString() ?? ""])),
  );
  return (
    <tr className="bg-tint/40">
      <td className={table.td}>
        <input value={area} onChange={(e) => setArea(e.target.value)} aria-label="Area" className={`${inputClass} py-1.5`} />
      </td>
      {OUTLETS.map((o) => (
        <td key={o} className={table.td}>
          <input
            value={prices[o]}
            onChange={(e) => setPrices((p) => ({ ...p, [o]: e.target.value }))}
            type="number"
            min={0}
            step={50}
            placeholder="Blank = no"
            aria-label={`Delivery fee from ${o}`}
            className={`${inputClass} w-28 py-1.5`}
          />
        </td>
      ))}
      <td className={table.td} />
      <td className={`${table.td} text-right`}>
        <button type="button" onClick={onCancel} className={btn.ghost}>
          Cancel
        </button>
        <button type="button" disabled={busy} onClick={() => void onSave(area, readPrices((o) => prices[o] ?? ""))} className={`${btn.ghost} disabled:opacity-60`}>
          {busy ? <Busy text="Saving" /> : "Save"}
        </button>
      </td>
    </tr>
  );
}
