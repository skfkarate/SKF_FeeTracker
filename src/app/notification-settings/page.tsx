"use client";

import { useEffect, useState } from "react";
import PageShell from "@/components/ui/PageShell";
import { useFeeTrackAuth } from "@/lib/client-auth";
import {
  deviceStatus,
  disableDevice,
  getPushConfig,
  savePushSubscription,
  testDevice,
  type DevicePreferences,
} from "@/lib/api";

const categories = [
  "admissions",
  "payments",
  "shop",
  "communication",
  "birthdays",
  "events",
  "dues",
];
const initial = { categories, quietStart: 22, quietEnd: 7 };
const hours = Array.from({ length: 24 }, (_, hour) => hour);

export default function NotificationSettings() {
  const { user, role, checking } = useFeeTrackAuth();
  const [preferences, setPreferences] = useState<DevicePreferences>(initial);
  const [status, setStatus] = useState("Checking device…");
  const [registered, setRegistered] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [dirty, setDirty] = useState(false);
  useEffect(() => {
    if (checking || !user) return;
    let active = true;
    async function refresh() {
      if (
        !("serviceWorker" in navigator) ||
        !("PushManager" in window) ||
        !("Notification" in window)
      ) {
        if (active)
          setStatus(
            "On iPhone, add Team SKF to your Home Screen and open it there to enable notifications.",
          );
        return;
      }
      const registration = await navigator.serviceWorker.getRegistration();
      const sub = await registration?.pushManager.getSubscription();
      const saved = sub ? await deviceStatus(sub.endpoint) : null;
      if (!active) return;
      const enabled =
        Notification.permission === "granted" && Boolean(saved?.registered);
      setRegistered(enabled);
      if (saved?.preferences) setPreferences(saved.preferences);
      setStatus(
        enabled
          ? "Registered on this device"
          : Notification.permission === "denied"
            ? "Blocked. Allow notifications in iPhone Settings."
            : "Device notifications are off",
      );
    }
    void refresh().catch(() => {
      if (active) setStatus("Device registration could not be checked.");
    });
    return () => {
      active = false;
    };
  }, [user, checking]);

  async function update(action: "enable" | "disable" | "test") {
    if (busy) return;
    setBusy(true);
    setMessage("");
    try {
      if (
        !("Notification" in window) ||
        !("PushManager" in window) ||
        !("serviceWorker" in navigator)
      )
        throw new Error(
          "Open the installed Home Screen app on a supported iPhone.",
        );
      if (
        action === "enable" &&
        (await Notification.requestPermission()) !== "granted"
      )
        throw new Error(
          "Permission was not granted. Check your device notification settings.",
        );
      const reg = await navigator.serviceWorker.ready;
      let sub = await reg.pushManager.getSubscription();
      if (action === "enable") {
        if (!sub) {
          const { publicKey } = await getPushConfig();
          if (!publicKey) throw new Error("Server push is unavailable.");
          const key = Uint8Array.from(
            atob(publicKey.replace(/-/g, "+").replace(/_/g, "/")),
            (c) => c.charCodeAt(0),
          );
          sub = await reg.pushManager.subscribe({
            userVisibleOnly: true,
            applicationServerKey: key,
          });
        }
        await savePushSubscription(sub.toJSON(), preferences);
        if (!(await deviceStatus(sub.endpoint)).registered)
          throw new Error("Device registration could not be confirmed.");
        setRegistered(true);
        setDirty(false);
        setStatus("Registered on this device");
      } else if (action === "disable") {
        if (sub) {
          await disableDevice(sub.endpoint);
          await sub.unsubscribe();
        }
        setRegistered(false);
        setStatus("Device notifications are off");
      } else if (sub && (await testDevice(sub.endpoint))) {
        setMessage("The push provider accepted the test for this device.");
      } else
        throw new Error(
          "Test not accepted. Wait a minute before trying again.",
        );
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : "Device update failed.",
      );
    } finally {
      setBusy(false);
    }
  }
  if (checking || !user) return null;
  return (
    <PageShell hud={{ title: "Settings", backHref: "/academy" }}>
      <header className="workspace-head">
        <h1 className="ws-title">Notification settings</h1>
      </header>
      <section className="surface-card p-[16px] space-y-[16px]">
        <h2 className="surface-title">This device</h2>
        <p role="status">{status}</p>
        <fieldset disabled={busy} className="grid gap-[4px]">
          <legend className="field-label">Notify me about</legend>
          {categories.map((category) => (
            <label
              key={category}
              className="flex min-h-[44px] items-center gap-[12px] capitalize"
            >
              <input
                type="checkbox"
                checked={preferences.categories.includes(category)}
                onChange={(e) => {
                  setDirty(true);
                  setPreferences({
                    ...preferences,
                    categories: e.target.checked
                      ? [...preferences.categories, category]
                      : preferences.categories.filter((c) => c !== category),
                  });
                }}
              />
              {category}
            </label>
          ))}
        </fieldset>
        <fieldset className="grid grid-cols-2 gap-[12px]">
          <legend className="field-label">Quiet hours · India time</legend>
          {(["quietStart", "quietEnd"] as const).map((key, i) => (
            <label key={key}>
              {i ? "Until" : "From"}
              <select
                className="input-minimal"
                value={preferences[key]}
                onChange={(e) => {
                  setDirty(true);
                  setPreferences({
                    ...preferences,
                    [key]: Number(e.target.value),
                  });
                }}
              >
                {hours.map((h) => (
                  <option key={h} value={h}>
                    {String(h).padStart(2, "0")}:00
                  </option>
                ))}
              </select>
            </label>
          ))}
        </fieldset>
        <button
          disabled={busy || (registered && !dirty)}
          className="btn-primary w-full"
          onClick={() => void update("enable")}
        >
          {registered ? "Save preferences" : "Enable notifications"}
        </button>
        {registered && (
          <div className="flex flex-wrap gap-[8px]">
            {role === "admin" && (
              <button
                disabled={busy}
                className="btn-ghost"
                onClick={() => void update("test")}
              >
                Test this device
              </button>
            )}
            <button
              disabled={busy}
              className="btn-ghost"
              onClick={() => void update("disable")}
            >
              Disable notifications
            </button>
          </div>
        )}
        {message && <p role="status">{message}</p>}
      </section>
    </PageShell>
  );
}
