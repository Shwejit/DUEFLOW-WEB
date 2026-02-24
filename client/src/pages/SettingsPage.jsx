import { useEffect, useState } from "react";
import api from "../api/client";

export default function SettingsPage() {
  const [theme, setTheme] = useState(() => (localStorage.getItem("dueflow_theme") === "dark" ? "dark" : "light"));
  const [currency, setCurrency] = useState(() => (localStorage.getItem("dueflow_currency") === "USD" ? "USD" : "INR"));
  const [pushEnabled, setPushEnabled] = useState(false);
  const [pushBusy, setPushBusy] = useState(false);
  const [showPasswordForm, setShowPasswordForm] = useState(false);
  const [pwd, setPwd] = useState({ oldPassword: "", newPassword: "", confirmPassword: "" });
  const [pwdMsg, setPwdMsg] = useState("");

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
    localStorage.setItem("dueflow_theme", theme);
  }, [theme]);

  useEffect(() => {
    localStorage.setItem("dueflow_currency", currency);
    window.dispatchEvent(new Event("dueflow-currency-change"));
  }, [currency]);

  useEffect(() => {
    (async () => {
      try {
        const { data } = await api.get("/notifications/status");
        setPushEnabled(Boolean(data.enabled));
      } catch (_e) {
        setPushEnabled(false);
      }
    })();
  }, []);

  const enablePush = async () => {
    if (!("serviceWorker" in navigator) || !("PushManager" in window)) {
      alert("Push notifications are not supported on this browser.");
      return;
    }
    setPushBusy(true);
    try {
      const permission = await Notification.requestPermission();
      if (permission !== "granted") return;

      const registration = await navigator.serviceWorker.register("/sw.js");
      const vapid = import.meta.env.VITE_VAPID_PUBLIC_KEY;
      if (!vapid) {
        alert("Missing VAPID public key in environment.");
        return;
      }

      let subscription = await registration.pushManager.getSubscription();
      if (!subscription) {
        subscription = await registration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: urlBase64ToUint8Array(vapid)
        });
      }

      const body = {
        endpoint: subscription.endpoint,
        p256dh: btoa(String.fromCharCode(...new Uint8Array(subscription.getKey("p256dh")))),
        auth: btoa(String.fromCharCode(...new Uint8Array(subscription.getKey("auth"))))
      };
      await api.post("/notifications/subscribe", body);
      setPushEnabled(true);
    } finally {
      setPushBusy(false);
    }
  };

  const disablePush = async () => {
    if (!("serviceWorker" in navigator)) return;
    setPushBusy(true);
    try {
      const registration = await navigator.serviceWorker.getRegistration("/sw.js");
      const sub = registration ? await registration.pushManager.getSubscription() : null;
      if (sub) {
        await api.post("/notifications/unsubscribe", { endpoint: sub.endpoint });
        await sub.unsubscribe();
      }
      setPushEnabled(false);
    } finally {
      setPushBusy(false);
    }
  };

  const changePassword = async (e) => {
    e.preventDefault();
    setPwdMsg("");
    if (pwd.newPassword !== pwd.confirmPassword) {
      setPwdMsg("New password and confirm password do not match.");
      return;
    }
    try {
      const { data } = await api.post("/auth/change-password", {
        oldPassword: pwd.oldPassword,
        newPassword: pwd.newPassword
      });
      setPwd({ oldPassword: "", newPassword: "", confirmPassword: "" });
      setPwdMsg(data.message || "Password changed.");
    } catch (err) {
      setPwdMsg(err.response?.data?.message || "Could not change password");
    }
  };

  return (
    <div className="space-y-4">
      <div className="glass rounded-2xl p-5 shadow-soft">
        <h1 className="text-xl font-bold mb-4">Settings</h1>

        <div className="grid md:grid-cols-2 gap-4">
          <div className="bg-white border rounded-xl p-4 space-y-3">
            <h2 className="font-semibold">Theme</h2>
            <p className="text-sm text-slate-500">Choose the appearance that is comfortable for you.</p>
            <div className="flex gap-2">
              <button
                className={`px-3 py-2 rounded ${theme === "light" ? "bg-brand text-white" : "bg-slate-100"}`}
                onClick={() => setTheme("light")}
              >
                Light
              </button>
              <button
                className={`px-3 py-2 rounded ${theme === "dark" ? "bg-brand text-white" : "bg-slate-100"}`}
                onClick={() => setTheme("dark")}
              >
                Dark
              </button>
            </div>

            <div className="pt-2">
              <label className="block text-sm font-medium mb-1">Select Currency</label>
              <select
                className="border rounded p-2 w-full"
                value={currency}
                onChange={(e) => setCurrency(e.target.value)}
              >
                <option value="INR">INR (Rs)</option>
                <option value="USD">USD ($)</option>
              </select>
            </div>
          </div>

          <div className="bg-white border rounded-xl p-4 space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-semibold">Notifications</h2>
              <span className={`text-xs px-2 py-1 rounded-full ${pushEnabled ? "bg-emerald-100 text-emerald-700" : "bg-slate-100 text-slate-600"}`}>
                {pushEnabled ? "Enabled" : "Disabled"}
              </span>
            </div>
            <div>
              {pushEnabled ? (
                <button className="px-3 py-2 rounded bg-red-600 text-white" onClick={disablePush} disabled={pushBusy}>
                  {pushBusy ? "Disabling..." : "Disable Notifications"}
                </button>
              ) : (
                <button className="px-3 py-2 rounded bg-brand text-white" onClick={enablePush} disabled={pushBusy}>
                  {pushBusy ? "Enabling..." : "Enable Notifications"}
                </button>
              )}
            </div>
            <p className="text-sm text-slate-500">
              You get browser push notifications 3 days before due, 1 day before due, and on due date (if unpaid).
            </p>
          </div>
        </div>
      </div>

      <div className="glass rounded-2xl p-5 shadow-soft">
        <div className="flex items-center justify-between">
          <h2 className="font-semibold">Change Password</h2>
          <button
            className="px-3 py-2 rounded bg-slate-800 text-white text-sm"
            onClick={() => setShowPasswordForm((v) => !v)}
          >
            {showPasswordForm ? "Hide Password Form" : "Change Password"}
          </button>
        </div>

        {showPasswordForm && (
          <div className="mt-3">
            <form onSubmit={changePassword} className="grid md:grid-cols-3 gap-3">
              <input className="border rounded p-2" type="password" placeholder="Old password" value={pwd.oldPassword} onChange={(e) => setPwd({ ...pwd, oldPassword: e.target.value })} required />
              <input className="border rounded p-2" type="password" placeholder="New password (min 8 chars)" value={pwd.newPassword} onChange={(e) => setPwd({ ...pwd, newPassword: e.target.value })} required />
              <input className="border rounded p-2" type="password" placeholder="Confirm new password" value={pwd.confirmPassword} onChange={(e) => setPwd({ ...pwd, confirmPassword: e.target.value })} required />
              <button className="md:col-span-3 bg-slate-800 text-white rounded p-2">Update Password</button>
            </form>
            {pwdMsg && <p className="text-sm text-slate-600 mt-2">{pwdMsg}</p>}
          </div>
        )}
      </div>
    </div>
  );
}

function urlBase64ToUint8Array(base64String) {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; ++i) outputArray[i] = rawData.charCodeAt(i);
  return outputArray;
}
