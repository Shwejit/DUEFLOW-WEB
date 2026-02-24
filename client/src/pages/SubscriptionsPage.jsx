import { useEffect, useState } from "react";
import api, { cachedGet, invalidateCache } from "../api/client";
import { formatMoney, useCurrency } from "../utils/currency";

const empty = { name: "", amount: "", renewal_date: "", status: "active", is_autopay: false, billing_cycle: "monthly" };

function isRenewalDue(dateValue) {
  const d = new Date(dateValue);
  d.setHours(0, 0, 0, 0);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return d.getTime() <= today.getTime();
}

export default function SubscriptionsPage() {
  const currency = useCurrency();
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [form, setForm] = useState(empty);
  const [deleteTarget, setDeleteTarget] = useState(null);

  const load = async () => {
    setLoading(true);
    try {
      const data = await cachedGet("/subscriptions", {}, 20000);
      setItems(data);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, []);

  const submit = async (e) => {
    e.preventDefault();
    await api.post("/subscriptions", { ...form, amount: Number(form.amount) });
    invalidateCache(["/subscriptions", "/dashboard", "/analytics"]);
    setForm(empty);
    load();
  };

  const remove = async (id) => {
    await api.delete(`/subscriptions/${id}`);
    invalidateCache(["/subscriptions", "/dashboard", "/analytics"]);
    setDeleteTarget(null);
    load();
  };
  const payRenewal = async (id) => {
    await api.patch(`/subscriptions/${id}/pay`, {});
    invalidateCache(["/subscriptions", "/dashboard", "/analytics"]);
    load();
  };

  return (
    <div className="space-y-5">
      <div className="glass rounded-2xl p-4 shadow-soft">
        <h2 className="font-semibold text-lg mb-3">Add Subscription</h2>
        <form onSubmit={submit} className="grid md:grid-cols-5 gap-3">
          <label className="flex flex-col gap-1 text-sm text-slate-600">
            Service Name
            <input className="border rounded p-2" placeholder="e.g. Netflix" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
          </label>
          <label className="flex flex-col gap-1 text-sm text-slate-600">
            Cost
            <input className="border rounded p-2" placeholder="e.g. 499" type="number" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} required />
          </label>
          <label className="flex flex-col gap-1 text-sm text-slate-600">
            Renewal Date
            <input className="border rounded p-2" type="date" value={form.renewal_date} onChange={(e) => setForm({ ...form, renewal_date: e.target.value })} required />
          </label>
          <label className="flex flex-col gap-1 text-sm text-slate-600">
            Pay Mode
            <select className="border rounded p-2" value={String(form.is_autopay)} onChange={(e) => setForm({ ...form, is_autopay: e.target.value === "true" })}>
              <option value="true">Autopay</option>
              <option value="false">Manual</option>
            </select>
          </label>
          <label className="flex flex-col gap-1 text-sm text-slate-600">
            Billing Cycle
            <select className="border rounded p-2" value={form.billing_cycle} onChange={(e) => setForm({ ...form, billing_cycle: e.target.value })}>
              <option value="monthly">Monthly</option>
              <option value="yearly">Yearly</option>
            </select>
          </label>
          <div className="md:col-span-5 flex justify-end gap-2 pt-1">
            <button type="button" className="px-4 py-2 rounded border border-slate-300 text-slate-700 bg-white hover:bg-slate-50" onClick={() => setForm(empty)}>
              Reset
            </button>
            <button className="px-5 py-2 bg-brand text-white rounded hover:opacity-95">Add</button>
          </div>
        </form>
      </div>

      <div className="glass rounded-2xl p-4 shadow-soft space-y-2">
        {loading && <p className="text-sm text-slate-500">Loading subscriptions...</p>}
        {items.map((item) => (
          <div key={item.id} className="p-3 bg-white border rounded-xl flex items-center justify-between">
            <div>
              <p className="font-medium">{item.name} - {formatMoney(item.amount, currency)}</p>
              <p className="text-sm text-slate-500">
                Renewal: {item.renewal_date?.slice(0, 10)} | {item.is_autopay ? "AutoPay ON" : "Manual Pay"} | {item.billing_cycle || "monthly"}
              </p>
            </div>
            <div className="flex items-center gap-2">
              {!item.is_autopay && isRenewalDue(item.renewal_date) && (
                <button onClick={() => payRenewal(item.id)} className="px-2 py-1 rounded bg-emerald-600 text-white">Pay Renewal</button>
              )}
              {!item.is_autopay && !isRenewalDue(item.renewal_date) && (
                <span className="text-xs px-2 py-1 rounded-full bg-slate-100 text-slate-600">Not due yet</span>
              )}
              <button
                onClick={() => setDeleteTarget(item)}
                className="text-red-600 font-bold text-lg leading-none hover:text-red-700"
                aria-label={`Delete ${item.name}`}
              >
                x
              </button>
            </div>
          </div>
        ))}
      </div>

      {deleteTarget && (
        <div className="fixed inset-0 z-30 bg-slate-900/40 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-xl w-full max-w-sm p-4">
            <h3 className="font-semibold text-slate-800">Delete Subscription</h3>
            <p className="text-sm text-slate-600 mt-2">
              Are you sure you want to delete <span className="font-medium">{deleteTarget.name}</span>?
            </p>
            <div className="mt-4 flex justify-end gap-2">
              <button className="px-3 py-2 rounded border border-slate-300 text-slate-700" onClick={() => setDeleteTarget(null)}>No</button>
              <button className="px-3 py-2 rounded bg-red-600 text-white" onClick={() => remove(deleteTarget.id)}>Yes, Delete</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
