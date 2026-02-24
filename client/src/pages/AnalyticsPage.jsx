import { useEffect, useMemo, useState } from "react";
import { Bar, Doughnut } from "react-chartjs-2";
import { Chart as ChartJS, CategoryScale, LinearScale, ArcElement, BarElement, LineElement, PointElement, Title, Tooltip, Legend } from "chart.js";
import { cachedGet } from "../api/client";
import { formatMoney, useCurrency } from "../utils/currency";

ChartJS.register(CategoryScale, LinearScale, ArcElement, BarElement, LineElement, PointElement, Title, Tooltip, Legend);

export default function AnalyticsPage() {
  const currency = useCurrency();
  const [data, setData] = useState({ monthlyTrend: [], paidVsUnpaid: [], paidUnpaidItems: [] });
  const [loading, setLoading] = useState(true);
  const [hoveredStatus, setHoveredStatus] = useState("");
  const [range, setRange] = useState({ from: "", to: "" });

  useEffect(() => {
    let mounted = true;
    (async () => {
      setLoading(true);
      try {
        const response = await cachedGet("/analytics", {}, 20000);
        if (mounted) setData(response);
      } finally {
        if (mounted) setLoading(false);
      }
    })();
    return () => {
      mounted = false;
    };
  }, []);

  const monthRows = data.monthlyTrend
    .map((i) => ({ month: i.month, total: Number(i.total) }))
    .sort((a, b) => a.month.localeCompare(b.month));
  const filteredRows = monthRows.filter((row) => {
    if (!range.from && !range.to) return true;
    const monthDate = new Date(`${row.month}-01T00:00:00`);
    const fromDate = range.from ? new Date(`${range.from}T00:00:00`) : null;
    const toDate = range.to ? new Date(`${range.to}T23:59:59`) : null;
    if (fromDate && monthDate < new Date(fromDate.getFullYear(), fromDate.getMonth(), 1)) return false;
    if (toDate && monthDate > new Date(toDate.getFullYear(), toDate.getMonth(), 1)) return false;
    return true;
  });
  const rangeRows = filteredRows.length
    ? filteredRows
    : [{ month: `${new Date().getFullYear()}-${String(new Date().getMonth() + 1).padStart(2, "0")}`, total: 0 }];
  const monthLabels = rangeRows.map((row) => {
    const [y, m] = row.month.split("-");
    const d = new Date(Number(y), Number(m) - 1, 1);
    return d.toLocaleString(undefined, { month: "short", year: "2-digit" });
  });
  const monthValues = rangeRows.map((row) => row.total);
  const rangeTotal = monthValues.reduce((a, b) => a + b, 0);

  const trendOptions = {
    responsive: true,
    maintainAspectRatio: false,
    scales: {
      y: { beginAtZero: true, ticks: { callback: (value) => formatMoney(value, currency, 0) } },
      x: { ticks: { maxRotation: 0 } }
    },
    plugins: {
      tooltip: {
        callbacks: {
          label: (ctx) => `Monthly bill/subscription amount: ${formatMoney(ctx.raw, currency)}`
        }
      }
    }
  };

  const paidUnpaidMap = useMemo(() => {
    const groups = { paid: [], unpaid: [] };
    for (const row of data.paidUnpaidItems || []) {
      const status = row.status === "paid" ? "paid" : "unpaid";
      groups[status].push(row);
    }
    return groups;
  }, [data.paidUnpaidItems]);

  const doughnutLabels = data.paidVsUnpaid.map((i) => (i.status === "paid" ? "Paid" : "Unpaid"));
  const doughnutValues = data.paidVsUnpaid.map((i) => Number(i.count || 0));
  const activeList = hoveredStatus ? (paidUnpaidMap[hoveredStatus] || []) : [];

  return (
    <div className="grid lg:grid-cols-2 gap-4">
      {loading && <div className="lg:col-span-2 glass rounded-2xl p-4 shadow-soft text-slate-500">Loading analytics...</div>}
      <div className="glass rounded-2xl p-4 shadow-soft">
        <h2 className="font-semibold mb-2">Monthly Spending Trend (Bills + Subscriptions)</h2>
        <p className="text-xs text-slate-500 mb-2">Filter timeline by date range.</p>
        <div className="grid grid-cols-2 gap-2 mb-3 text-xs">
          <label className="flex flex-col gap-1">
            <span className="text-slate-500">From Date</span>
            <input
              type="date"
              className="border rounded p-2"
              value={range.from}
              onChange={(e) => setRange((prev) => ({ ...prev, from: e.target.value }))}
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-slate-500">To Date</span>
            <input
              type="date"
              className="border rounded p-2"
              value={range.to}
              onChange={(e) => setRange((prev) => ({ ...prev, to: e.target.value }))}
            />
          </label>
        </div>
        <div className="grid grid-cols-2 gap-2 mb-3 text-xs">
          <div className="bg-white border rounded-lg px-3 py-2">Monthly bill/subscription amount (selected range): <span className="font-semibold">{formatMoney(rangeTotal, currency)}</span></div>
          <div className="bg-white border rounded-lg px-3 py-2">Months in chart: <span className="font-semibold">{rangeRows.length}</span></div>
        </div>
        <div className="h-64">
          <Bar
            options={trendOptions}
            data={{
              labels: monthLabels,
              datasets: [
                {
                  label: "Monthly bill/subscription amount",
                  data: monthValues,
                  backgroundColor: "rgba(15,118,110,0.55)",
                  borderColor: "#0f766e",
                  borderWidth: 1,
                  borderRadius: 6
                }
              ]
            }}
          />
        </div>
      </div>
      <div className="glass rounded-2xl p-4 shadow-soft">
        <h2 className="font-semibold mb-2">Paid vs Unpaid</h2>
        <p className="text-xs text-slate-500 mb-2">
          Hover on a slice to see which items are included.
        </p>
        <div className="h-64">
          <Doughnut
            options={{
            responsive: true,
            maintainAspectRatio: false,
            onHover: (_event, elements, chart) => {
              if (!elements.length) {
                setHoveredStatus("");
                return;
              }
              const index = elements[0].index;
              const rawLabel = chart?.data?.labels?.[index];
              const normalized = String(rawLabel || "").toLowerCase();
              setHoveredStatus(normalized === "paid" ? "paid" : normalized === "unpaid" ? "unpaid" : "");
            },
            plugins: {
              legend: { position: "bottom" },
              tooltip: {
                callbacks: {
                  label: (ctx) => `${ctx.label}: ${ctx.raw} item(s)`,
                  afterBody: (items) => {
                    const label = String(items?.[0]?.label || "").toLowerCase();
                    const status = label === "paid" ? "paid" : "unpaid";
                    const list = paidUnpaidMap[status] || [];
                    if (!list.length) return ["No items"];
                    const top = list.slice(0, 6).map((it) => {
                      const date = it.status === "paid" && it.paid_on ? it.paid_on.slice(0, 10) : it.due_on?.slice(0, 10);
                      const dateLabel = it.status === "paid" ? "paid on" : "due";
                      return `${it.name} (${it.type}, ${dateLabel} ${date})`;
                    });
                    if (list.length > 6) top.push(`+${list.length - 6} more`);
                    return top;
                  }
                }
              }
            }
          }}
            data={{
            labels: doughnutLabels,
            datasets: [{
              data: doughnutValues,
              backgroundColor: data.paidVsUnpaid.map((i) => (String(i.status).toLowerCase() === "paid" ? "#10b981" : "#f59e0b")),
              borderWidth: 2,
              borderColor: "#ffffff"
            }]
            }}
          />
        </div>
        <div className="mt-3 bg-white border rounded-xl px-3 py-2 text-xs text-slate-600 min-h-[88px]">
          {!hoveredStatus && <p>Hover on Paid or Unpaid to preview item list here.</p>}
          {!!hoveredStatus && (
            <div className="space-y-1">
              <p className="font-semibold text-slate-700 capitalize">{hoveredStatus} items</p>
              {activeList.slice(0, 5).map((it, idx) => (
                <p key={`${it.name}-${idx}`}>
                  {it.name} ({it.type}) {it.status === "paid" && it.paid_on ? `paid on ${it.paid_on.slice(0, 10)}` : `due ${it.due_on?.slice(0, 10)}`}
                </p>
              ))}
              {activeList.length > 5 && <p>+{activeList.length - 5} more</p>}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
