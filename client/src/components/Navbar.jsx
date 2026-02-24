import { NavLink } from "react-router-dom";
import { useAuth } from "../context/AuthContext";

const links = [
  ["/dashboard", "Dashboard"],
  ["/bills", "Bills"],
  ["/subscriptions", "Subscriptions"],
  ["/analytics", "Analytics"],
  ["/settings", "Settings"]
];

export default function Navbar() {
  const { logout } = useAuth();

  return (
    <header className="glass sticky top-0 z-10 border-b border-slate-200">
      <div className="w-full px-4 md:px-6 xl:px-8 py-3 flex items-center justify-between gap-4">
        <NavLink to="/dashboard" className="text-xl font-bold text-brand">DueFlow</NavLink>
        <nav className="flex gap-3 text-sm">
          {links.map(([to, label]) => (
            <NavLink
              key={to}
              to={to}
              className={({ isActive }) => `px-3 py-1 rounded-full ${isActive ? "bg-brand text-white" : "text-slate-600 hover:bg-slate-100"}`}
            >
              {label}
            </NavLink>
          ))}
        </nav>
        <button
          onClick={logout}
          className="text-sm font-medium px-4 py-2 rounded-lg border border-slate-300 bg-white text-slate-700 hover:bg-slate-50 hover:border-slate-400 transition-colors"
        >
          Logout
        </button>
      </div>
    </header>
  );
}
