import { useEffect, useMemo, useState } from "react";
import api, { cachedGet, invalidateCache } from "../api/client";
import { formatMoney, useCurrency } from "../utils/currency";

const empty = { name: "", amount: "", category: "", due_date: "", reminder_days: 3, is_recurring: false, frequency: "" };

export default function BillsPage() {
  const currency = useCurrency();
  const [bills, setBills] = useState([]);
  const [loading, setLoading] = useState(true);
  const [form, setForm] = useState(empty);
  const [filters, setFilters] = useState({ month: "", status: "", search: "", sort: "due_asc" });
  const [deleteTarget, setDeleteTarget] = useState(null);

  const load = async () => {
    setLoading(true);
    try {
      const data = await cachedGet("/bills", { params: filters }, 20000);
      setBills(data);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { load(); }, [filters.month, filters.status, filters.search]);

  const submit = async (e) => {
    e.preventDefault();
    await api.post("/bills", {
      ...form,
      amount: Number(form.amount),
      reminder_days: Number(form.reminder_days),
      payment_method: null,
      frequency: form.is_recurring ? (form.frequency || "monthly") : null
    });
    invalidateCache(["/bills", "/dashboard", "/analytics"]);
    setForm(empty);
    load();
  };

  const markPaid = async (id) => {
    await api.patch(`/bills/${id}/pay`, {});
    invalidateCache(["/bills", "/dashboard", "/analytics"]);
    load();
  };
  const markUnpaid = async (id) => {
    await api.patch(`/bills/${id}/unpay`, {});
    invalidateCache(["/bills", "/dashboard", "/analytics"]);
    load();
  };
  const remove = async (id) => {
    await api.delete(`/bills/${id}`);
    invalidateCache(["/bills", "/dashboard", "/analytics"]);
    setDeleteTarget(null);
    load();
  };

  const totalUnpaid = useMemo(() => bills.filter((b) => b.status === "unpaid").reduce((acc, b) => acc + Number(b.amount), 0), [bills]);
  const sortedBills = useMemo(() => {
    const list = [...bills];
    if (filters.sort === "name_asc") list.sort((a, b) => a.name.localeCompare(b.name));
    if (filters.sort === "name_desc") list.sort((a, b) => b.name.localeCompare(a.name));
    if (filters.sort === "amount_asc") list.sort((a, b) => Number(a.amount) - Number(b.amount));
    if (filters.sort === "amount_desc") list.sort((a, b) => Number(b.amount) - Number(a.amount));
    if (filters.sort === "due_asc") list.sort((a, b) => new Date(a.due_date) - new Date(b.due_date));
    if (filters.sort === "due_desc") list.sort((a, b) => new Date(b.due_date) - new Date(a.due_date));
    return list;
  }, [bills, filters.sort]);

  return (
    <div className="space-y-5">
      <div className="glass rounded-2xl p-4 shadow-soft">
        <h2 className="font-semibold text-lg mb-3">Add Bill</h2>
        <form onSubmit={submit} className="grid md:grid-cols-4 gap-3">
          <label className="flex flex-col gap-1 text-sm text-slate-600">
            Bill Name
            <input className="border rounded p-2" placeholder="e.g. Electricity" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
          </label>
          <label className="flex flex-col gap-1 text-sm text-slate-600">
            Amount
            <input className="border rounded p-2" placeholder="e.g. 1200" type="number" step="0.01" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} required />
          </label>
          <label className="flex flex-col gap-1 text-sm text-slate-600">
            Category
            <input className="border rounded p-2" placeholder="e.g. Utility, Rent, Internet" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} required />
          </label>
          <label className="flex flex-col gap-1 text-sm text-slate-600">
            Due Date
            <input className="border rounded p-2" type="date" value={form.due_date} onChange={(e) => setForm({ ...form, due_date: e.target.value })} required />
          </label>
          <label className="flex flex-col gap-1 text-sm text-slate-600">
            Reminder Days Before Due Date
            <select className="border rounded p-2" value={form.reminder_days} onChange={(e) => setForm({ ...form, reminder_days: Number(e.target.value) })}>
              <option value={0}>0 day (on due date)</option>
              <option value={1}>1 day before due</option>
              <option value={2}>2 days before due</option>
              <option value={3}>3 days before due</option>
            </select>
          </label>
          <label className="flex flex-col gap-1 text-sm text-slate-600">
            Recurring
            <select
              className="border rounded p-2"
              value={String(form.is_recurring)}
              onChange={(e) => {
                const recurring = e.target.value === "true";
                setForm({ ...form, is_recurring: recurring, frequency: recurring ? (form.frequency || "monthly") : "" });
              }}
            >
              <option value="false">Not recurring</option>
              <option value="true">Recurring</option>
            </select>
          </label>
          <label className="flex flex-col gap-1 text-sm text-slate-600">
            Frequency
            <select
              className="border rounded p-2 disabled:bg-slate-100 disabled:text-slate-400"
              value={form.frequency || ""}
              onChange={(e) => setForm({ ...form, frequency: e.target.value })}
              disabled={!form.is_recurring}
            >
              <option value="">Select frequency</option>
              <option value="monthly">Monthly</option>
              <option value="yearly">Yearly</option>
            </select>
          </label>
          <div className="md:col-span-4 flex justify-end gap-2 pt-1">
            <button type="button" className="px-4 py-2 rounded border border-slate-300 text-slate-700 bg-white hover:bg-slate-50" onClick={() => setForm(empty)}>
              Reset
            </button>
            <button className="px-5 py-2 bg-brand text-white rounded hover:opacity-95">Add Bill</button>
          </div>
        </form>
        <p className="text-xs text-slate-500 mt-2">
          Recurring bills auto-create the next cycle when you mark the current one as paid.
        </p>
      </div>

      <div className="glass rounded-2xl p-4 shadow-soft">
        <div className="flex flex-wrap gap-2 mb-3">
          <label className="flex flex-col gap-1 text-sm text-slate-600">
            Search Bills
            <input className="border rounded p-2" placeholder="Search by bill name" onChange={(e) => setFilters({ ...filters, search: e.target.value })} />
          </label>
          <label className="flex flex-col gap-1 text-sm text-slate-600">
            Filter Month
            <input className="border rounded p-2" type="month" onChange={(e) => setFilters({ ...filters, month: e.target.value })} />
          </label>
          <label className="flex flex-col gap-1 text-sm text-slate-600">
            Payment Status
            <select className="border rounded p-2" onChange={(e) => setFilters({ ...filters, status: e.target.value })}><option value="">All status</option><option value="paid">Pay</option><option value="unpaid">Unpaid</option></select>
          </label>
          <label className="flex flex-col gap-1 text-sm text-slate-600">
            Sort By
            <select className="border rounded p-2" value={filters.sort} onChange={(e) => setFilters({ ...filters, sort: e.target.value })}>
              <option value="due_asc">Date (old to new)</option>
              <option value="due_desc">Date (new to old)</option>
              <option value="name_asc">Name (A-Z)</option>
              <option value="name_desc">Name (Z-A)</option>
              <option value="amount_asc">Amount (low to high)</option>
              <option value="amount_desc">Amount (high to low)</option>
            </select>
          </label>
          <div className="ml-auto font-semibold">Unpaid Amount: {formatMoney(totalUnpaid, currency)}</div>
        </div>
        <p className="text-xs text-slate-500 mb-2">Subscriptions are tracked separately in the Subscriptions page and merged in Dashboard/Analytics totals.</p>

        <div className="overflow-auto">
          {loading && <p className="text-sm text-slate-500 mb-2">Loading bills...</p>}
          <table className="w-full text-sm">
            <thead><tr className="text-left border-b"><th>Name</th><th>Amount</th><th>Category</th><th>Due</th><th>Recurrence</th><th>Status</th><th>Paid</th><th></th></tr></thead>
            <tbody>
              {sortedBills.map((bill) => (
                <tr key={bill.id} className="border-b">
                  <td>{bill.name}</td><td>{formatMoney(bill.amount, currency)}</td><td>{bill.category}</td><td>{bill.due_date?.slice(0, 10)}</td>
                  <td>{bill.is_recurring ? bill.frequency || "monthly" : "one-time"}</td>
                  <td><span className={`px-2 py-1 rounded-full text-xs ${bill.status === "paid" ? "bg-green-100 text-green-700" : "bg-amber-100 text-amber-700"}`}>{bill.status === "paid" ? "Pay" : "Unpaid"}</span></td>
                  <td className="py-2">
                    <input
                      type="checkbox"
                      className="h-4 w-4 accent-emerald-600"
                      checked={bill.status === "paid"}
                      onChange={(e) => (e.target.checked ? markPaid(bill.id) : markUnpaid(bill.id))}
                      aria-label={`Mark ${bill.name} as paid`}
                    />
                  </td>
                  <td className="py-2">
                    <button className="text-red-600 font-bold text-lg leading-none hover:text-red-700" onClick={() => setDeleteTarget(bill)} aria-label={`Delete ${bill.name}`}>
                      x
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {deleteTarget && (
        <div className="fixed inset-0 z-30 bg-slate-900/40 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl shadow-xl w-full max-w-sm p-4">
            <h3 className="font-semibold text-slate-800">Delete Bill</h3>
            <p className="text-sm text-slate-600 mt-2">
              Are you sure you want to delete <span className="font-medium">{deleteTarget.name}</span>? This will remove it from the app and database.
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
