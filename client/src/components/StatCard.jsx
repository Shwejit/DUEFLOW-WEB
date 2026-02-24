export default function StatCard({ title, value, subtitle }) {
  return (
    <div className="glass rounded-2xl shadow-soft p-5 transition hover:-translate-y-1">
      <p className="text-base font-semibold text-slate-800">{title}</p>
      <p className="text-2xl font-bold text-slate-800 mt-2">{value}</p>
      <p className="text-xs text-slate-500 mt-1">{subtitle}</p>
    </div>
  );
}
