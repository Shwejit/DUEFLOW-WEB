import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Bar } from "react-chartjs-2";
import { Chart as ChartJS, CategoryScale, LinearScale, PointElement, LineElement, BarElement, Title, Tooltip, Legend } from "chart.js";
import { cachedGet } from "../api/client";
import StatCard from "../components/StatCard";
import { formatMoney, useCurrency } from "../utils/currency";

ChartJS.register(CategoryScale, LinearScale, PointElement, LineElement, BarElement, Title, Tooltip, Legend);

function dateOnly(value) {
  return value?.slice(0, 10);
}

function parseCalendarDate(value) {
  if (!value) return null;
  const [year, month, day] = String(value).slice(0, 10).split("-").map(Number);
  if (!year || !month || !day) return null;
  return new Date(year, month - 1, day);
}

function formatDate(value) {
  if (!value) return "-";
  const d = parseCalendarDate(value);
  if (!d) return "-";
  return d.toLocaleDateString("en-US", {
    month: "short",
    day: "2-digit",
    year: "numeric"
  });
}

function daysUntil(value) {
  const due = parseCalendarDate(value);
  if (!due) return 0;
  due.setHours(0, 0, 0, 0);
  const now = new Date();
  now.setHours(0, 0, 0, 0);
  return Math.round((due.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));
}

function dueLabel(value, isOverdue) {
  const days = daysUntil(value);
  if (isOverdue || days < 0) return `${Math.abs(days)} day(s) overdue`;
  if (days === 0) return "Due today";
  return `Due in ${days} day(s)`;
}

const EMPTY_DASHBOARD = {
  dueThisWeek: [],
  unpaidTotal: 0,
  upcomingReminders: [],
  nextUpcomingPayment: null,
  nextReminder: null,
  monthlyTotals: []
};

function normalizeDashboardResponse(payload) {
  return {
    dueThisWeek: Array.isArray(payload?.dueThisWeek) ? payload.dueThisWeek : [],
    unpaidTotal: Number(payload?.unpaidTotal || 0),
    upcomingReminders: Array.isArray(payload?.upcomingReminders) ? payload.upcomingReminders : [],
    nextUpcomingPayment: payload?.nextUpcomingPayment || null,
    nextReminder: payload?.nextReminder || null,
    monthlyTotals: Array.isArray(payload?.monthlyTotals) ? payload.monthlyTotals : []
  };
}

export default function DashboardPage() {
  const currency = useCurrency();
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState(EMPTY_DASHBOARD);

  useEffect(() => {
    let mounted = true;
    (async () => {
      setLoading(true);
      try {
        const response = await cachedGet("/dashboard", {}, 15000);
        if (mounted) setData(normalizeDashboardResponse(response));
      } catch (_err) {
        if (mounted) setData(EMPTY_DASHBOARD);
      } finally {
        if (mounted) setLoading(false);
      }
    })();
    return () => {
      mounted = false;
    };
  }, []);

  const monthlyMap = Object.fromEntries((data.monthlyTotals || []).map((x) => [x.month, Number(x.total)]));
  const monthSeries = Array.from({ length: 6 }, (_v, idx) => {
    const d = new Date();
    d.setMonth(d.getMonth() + idx);
    const month = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
    return month;
  });

  const monthlyValues = monthSeries.map((month) => monthlyMap[month] || 0);

  const chartData = {
    labels: monthSeries,
    datasets: [{
      type: "bar",
      label: "Projected due amount",
      data: monthlyValues,
      backgroundColor: "rgba(15,118,110,0.35)",
      borderRadius: 6
    }, {
      type: "line",
      label: "Trend",
      data: monthlyValues,
      borderColor: "#0f766e",
      backgroundColor: "#0f766e",
      pointRadius: 4,
      pointHoverRadius: 6,
      tension: 0.3
    }]
  };

  const chartOptions = {
    responsive: true,
    scales: {
      y: { beginAtZero: true, ticks: { callback: (value) => formatMoney(value, currency, 0) } }
    },
    plugins: {
      tooltip: {
        callbacks: {
          label: (ctx) => `${ctx.dataset.label}: ${formatMoney(ctx.raw, currency)}`
        }
      }
    }
  };

  return (
    <div className="space-y-6">
      <div className="grid md:grid-cols-3 gap-4">
        <StatCard title="Due Soon + Overdue" value={data.dueThisWeek.length} subtitle="Unpaid bills and upcoming subscriptions" />
        <StatCard title="Total Open Commitments" value={formatMoney(data.unpaidTotal || 0, currency)} subtitle="Unpaid bills + active subscriptions" />
        <StatCard title="Upcoming Reminders" value={data.upcomingReminders.length} subtitle="Next notification schedule" />
      </div>

      {loading && <div className="glass rounded-2xl p-4 shadow-soft text-slate-500">Loading dashboard...</div>}

      <div className="grid md:grid-cols-2 gap-4">
        <div className="glass rounded-2xl p-4 shadow-soft">
          <h2 className="font-semibold mb-1">Monthly Expense Trend</h2>
          <p className="text-xs text-slate-500 mb-3">Shows next 6 months (bills + subscriptions)</p>
          <Bar data={chartData} options={chartOptions} />
        </div>

        <div className="glass rounded-2xl p-4 shadow-soft">
          <h2 className="font-semibold mb-3">Upcoming Payments</h2>
          <div className="space-y-3">
            {data.dueThisWeek.map((item) => (
              <div key={`${item.type}-${item.id}`} className={`p-3 rounded-xl bg-white border flex justify-between ${item.is_overdue ? "border-red-200" : "border-slate-200"}`}>
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <p className="font-semibold">{item.name}</p>
                    <span className={`text-[11px] px-2 py-0.5 rounded-full ${item.type === "subscription" ? "bg-blue-100 text-blue-700" : "bg-slate-100 text-slate-700"}`}>
                      {item.type}
                    </span>
                    <span className={`text-[11px] px-2 py-0.5 rounded-full ${item.is_overdue ? "bg-red-100 text-red-700" : "bg-emerald-100 text-emerald-700"}`}>
                      {dueLabel(item.due_on, item.is_overdue)}
                    </span>
                  </div>
                  <p className="text-xs text-slate-500">Due date: {dateOnly(item.due_on)}</p>
                </div>
                <span className={item.is_overdue ? "text-red-700 font-semibold" : ""}>{formatMoney(item.amount, currency)}</span>
              </div>
            ))}

            {!data.dueThisWeek.length && (
              <div className="text-sm text-slate-600 bg-white border border-slate-200 rounded-xl px-3 py-2">
                <p className="font-medium">No dues in the next 7 days.</p>
                {data.nextUpcomingPayment && (
                  <p className="mt-1 text-xs">
                    Next payment: <span className="font-medium">{data.nextUpcomingPayment.name}</span> ({data.nextUpcomingPayment.type}) on{" "}
                    <span className="font-medium">{dateOnly(data.nextUpcomingPayment.due_on)}</span>.
                  </p>
                )}
              </div>
            )}
          </div>

          <h3 className="font-semibold mt-4 mb-2">Next Reminder Triggers</h3>
          <div className="space-y-2">
            {data.upcomingReminders.map((item, idx) => (
              <div key={`${item.type}-${item.name}-${idx}`} className="bg-white border border-slate-200 rounded-xl px-3 py-3 shadow-sm">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <p className="font-semibold text-slate-800">{item.name}</p>
                    <span className={`text-[11px] px-2 py-0.5 rounded-full ${item.type === "subscription" ? "bg-blue-100 text-blue-700" : "bg-slate-100 text-slate-700"}`}>
                      {item.type}
                    </span>
                    {item.is_recurring_cycle && (
                      <span className="text-[11px] px-2 py-0.5 rounded-full bg-violet-100 text-violet-700">
                        recurring cycle
                      </span>
                    )}
                  </div>
                </div>
                <div className="mt-2 grid grid-cols-2 gap-2 text-xs">
                  <div className="rounded-lg bg-slate-50 border border-slate-100 px-2 py-1.5">
                    <p className="text-slate-500">Reminder Date</p>
                    <p className="font-medium text-slate-700">{formatDate(item.notify_on)}</p>
                  </div>
                  <div className="rounded-lg bg-slate-50 border border-slate-100 px-2 py-1.5">
                    <p className="text-slate-500">Due Date</p>
                    <p className="font-medium text-slate-700">{formatDate(item.due_on)}</p>
                  </div>
                </div>
              </div>
            ))}

            {!data.upcomingReminders.length && (
              <div className="text-sm text-slate-600 bg-white border border-slate-200 rounded-xl px-3 py-2">
                <p className="font-medium">No reminder in the next few days.</p>
                {data.nextReminder && (
                  <p className="mt-1 text-xs">
                    Next reminder: <span className="font-medium">{data.nextReminder.name}</span> ({data.nextReminder.type}) on{" "}
                    <span className="font-medium">{dateOnly(data.nextReminder.notify_on)}</span>
                    {data.nextReminder.is_recurring_cycle ? " (next recurring cycle)." : "."}
                  </p>
                )}
              </div>
            )}
          </div>

          <Link to="/bills" className="inline-block mt-4 px-3 py-2 rounded-lg bg-brand text-white">Quick Add Bill</Link>
          <Link to="/subscriptions" className="inline-block mt-4 ml-2 px-3 py-2 rounded-lg bg-slate-700 text-white">Quick Add Subscription</Link>
        </div>
      </div>
    </div>
  );
}
