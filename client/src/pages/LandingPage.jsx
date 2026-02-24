import { Link } from "react-router-dom";
import { motion } from "framer-motion";

export default function LandingPage() {
  return (
    <div className="min-h-screen flex items-center">
      <div className="max-w-6xl mx-auto px-4 grid md:grid-cols-2 gap-8 items-center">
        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }}>
          <h1 className="text-5xl font-black text-slate-900 leading-tight">Take Control of Your Bills Before They Control You.</h1>
          <p className="mt-4 text-slate-600">Track bills, manage subscriptions, and get a built-in finance assistant.</p>
          <div className="mt-6 flex gap-3">
            <Link className="px-5 py-3 bg-brand text-white rounded-xl" to="/register">Start Free</Link>
            <Link className="px-5 py-3 bg-white rounded-xl border border-slate-300" to="/login">Login</Link>
          </div>
        </motion.div>
        <div className="glass rounded-3xl p-6 shadow-soft">
          <h3 className="font-semibold text-lg">Why DueFlow</h3>
          <ul className="mt-3 space-y-2 text-slate-600">
            <li>Smart reminders before every due date</li>
            <li>Recurring subscription monitoring</li>
            <li>Chat assistant for useful planning advice</li>
          </ul>
        </div>
      </div>
    </div>
  );
}
