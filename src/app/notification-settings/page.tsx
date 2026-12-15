"use client";

import { useEffect, useState } from "react";
import PageShell from "@/components/ui/PageShell";
import { useFeeTrackAuth } from "@/lib/client-auth";
import { deviceStatus, disableDevice, getPushConfig, savePushSubscription, testDevice, type DevicePreferences, type PushConfig } from "@/lib/api";

const categories = ["admissions", "payments", "shop", "communication", "birthdays", "events", "dues"];
const initial = { categories, quietStart: 22, quietEnd: 7 };
const hours = Array.from({ length: 24 }, (_, hour) => hour);
const supported = () => "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
const workerTimeout = <T,>(promise: Promise<T>) => new Promise<T>((resolve, reject) => {
  const timer = window.setTimeout(() => reject(new Error("The app is still preparing device notifications. Refresh and try again.")), 10000);
  promise.then(value => { clearTimeout(timer); resolve(value); }, error => { clearTimeout(timer); reject(error); });
});

export default function NotificationSettings() {
  const { user, role, checking } = useFeeTrackAuth();
  const [preferences, setPreferences] = useState<DevicePreferences>(initial);
  const [config, setConfig] = useState<PushConfig | null>(null);
  const [status, setStatus] = useState("Checking this device…");
  const [registered, setRegistered] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [dirty, setDirty] = useState(false);
  const canRegister = ["admin", "instructor", "fee_manager"].includes(role);
  const visibleCategories = categories.filter(category => role === "admin" || !["shop", "communication"].includes(category));

  useEffect(() => {
    if (checking || !user) return;
    let active = true;
    async function refresh() {
      try {
        const next = await getPushConfig();
        if (!active) return;
        setConfig(next);
        if (!canRegister) { setStatus("Device alerts are available to operator accounts. You can review updates in the app."); return; }
        if (!supported()) { setStatus("Use a browser that supports device notifications. On iPhone, add Team SKF to your Home Screen and open it there."); return; }
        if (next.available === false || !next.publicKey) { setStatus(next.reason || "Device notifications are awaiting server setup."); return; }
        const registration = await navigator.serviceWorker.getRegistration();
        const sub = await registration?.pushManager.getSubscription();
        const saved = sub ? await deviceStatus(sub.endpoint) : null;
        if (!active) return;
        const enabled = Notification.permission === "granted" && Boolean(saved?.registered);
        setRegistered(enabled);
        if (saved?.preferences) setPreferences(saved.preferences);
        setStatus(enabled ? "Registered on this device" : Notification.permission === "denied" ? "Notifications are blocked. Allow them in your browser or device settings." : "Device notifications are off");
      } catch (error) {
        if (active) setStatus(error instanceof Error ? error.message : "Device registration could not be checked.");
      } finally { if (active) setLoading(false); }
    }
    void refresh();
    return () => { active = false; };
  }, [user, checking, canRegister]);

  async function update(action: "enable" | "disable" | "test") {
    if (busy) return;
    setBusy(true);
    setMessage("");
    try {
      if (!supported()) throw new Error("This browser does not support device alerts. On iPhone, use the installed Home Screen app.");
      if (action === "enable" && (!canRegister || config?.available === false || !config?.publicKey)) throw new Error(config?.reason || "Device notifications are not available yet.");
      // Keep permission inside the original click gesture for iOS Safari.
      if (action === "enable" && (await Notification.requestPermission()) !== "granted") throw new Error("Permission was not granted. Check your device notification settings.");
      const reg = await workerTimeout(navigator.serviceWorker.ready);
      let sub = await reg.pushManager.getSubscription();
      if (action === "enable") {
        const encoded = config!.publicKey.replace(/-/g, "+").replace(/_/g, "/");
        const key = Uint8Array.from(atob(encoded.padEnd(Math.ceil(encoded.length / 4) * 4, "=")), c => c.charCodeAt(0));
        const existingKey = sub?.options?.applicationServerKey;
        if (sub && existingKey && (key.length !== existingKey.byteLength || key.some((value, index) => value !== new Uint8Array(existingKey)[index]))) {
          await disableDevice(sub.endpoint);
          await sub.unsubscribe();
          sub = null;
        }
        if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
        await savePushSubscription(sub.toJSON(), preferences);
        if (!(await deviceStatus(sub.endpoint)).registered) throw new Error("Device registration could not be confirmed.");
        setRegistered(true);
        setDirty(false);
        setStatus("Registered on this device");
        setMessage(config?.deliveryEnabled === false ? config.reason || "Preferences saved. Automatic alerts are awaiting rollout." : "Notification preferences saved.");
      } else if (action === "disable") {
        if (sub) { await disableDevice(sub.endpoint); await sub.unsubscribe(); }
        setRegistered(false);
        setStatus("Device notifications are off");
      } else if (sub && (await testDevice(sub.endpoint))) setMessage("The push provider accepted the test for this device.");
      else throw new Error("Test not accepted. Wait a minute before trying again.");
    } catch (error) { setMessage(error instanceof Error ? error.message : "Device update failed."); }
    finally { setBusy(false); }
  }
  if (checking || !user) return null;
  const unavailable = !canRegister || !config?.publicKey || config.available === false;
  return (
    <PageShell hud={{ title: "Settings", backHref: "/academy" }}>
      <header className="workspace-head"><h1 className="ws-title">Notification settings</h1></header>
      <section className="surface-card p-[16px] space-y-[16px]" aria-busy={busy || loading}>
        <h2 className="surface-title">This device</h2>
        <p role="status">{status}</p>
        {config?.available && config.deliveryEnabled === false && <p className="inline-notice">{config.reason}</p>}
        <fieldset disabled={busy || loading || unavailable} className="grid gap-[4px]">
          <legend className="field-label">Notify me about</legend>
          {visibleCategories.map(category => <label key={category} className="flex min-h-[44px] items-center gap-[12px] capitalize">
            <input type="checkbox" checked={preferences.categories.includes(category)} onChange={event => {
              setDirty(true);
              setPreferences({ ...preferences, categories: event.target.checked ? [...preferences.categories, category] : preferences.categories.filter(c => c !== category) });
            }} />{category}
          </label>)}
        </fieldset>
        <fieldset disabled={busy || loading || unavailable} className="grid grid-cols-2 gap-[12px]">
          <legend className="field-label">Quiet hours · India time</legend>
          {(["quietStart", "quietEnd"] as const).map((key, index) => <label key={key}>{index ? "Until" : "From"}
            <select className="input-minimal" value={preferences[key]} onChange={event => { setDirty(true); setPreferences({ ...preferences, [key]: Number(event.target.value) }); }}>
              {hours.map(hour => <option key={hour} value={hour}>{String(hour).padStart(2, "0")}:00</option>)}
            </select>
          </label>)}
        </fieldset>
        <p className="surface-meta">Choose the same start and end hour to receive alerts throughout the day.</p>
        <button disabled={busy || loading || unavailable || (registered && !dirty)} className="btn-primary w-full" onClick={() => void update("enable")}>{registered ? "Save preferences" : "Enable notifications"}</button>
        {registered && <div className="flex flex-wrap gap-[8px]">
          {role === "admin" && <button disabled={busy} className="btn-ghost" onClick={() => void update("test")}>Test this device</button>}
          <button disabled={busy} className="btn-ghost" onClick={() => void update("disable")}>Disable notifications</button>
        </div>}
        {message && <p role="status">{message}</p>}
      </section>
    </PageShell>
  );
}
