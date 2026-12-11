import { disableDevice } from "@/lib/api";
import { clearFeeTrackSessionStorage } from "@/lib/client-auth";

export async function signOutFeeTrack(user: string) {
  try {
    const registration = await navigator.serviceWorker?.getRegistration();
    const device = await registration?.pushManager?.getSubscription();
    if (device) {
      try {
        await disableDevice(device.endpoint);
      } finally {
        await device.unsubscribe();
      }
    }
  } catch {
    /* Unsubscribe also runs if the server cannot be reached. */
  }
  const response = await fetch("/api/feetrack/auth/logout", { method: "POST" });
  if (!response.ok)
    throw new Error("Sign-out could not be confirmed. Please try again.");
  for (const key of Object.keys(sessionStorage)) {
    if (key.startsWith(user + ":skf_") || key.startsWith("skf_treasury_"))
      sessionStorage.removeItem(key);
  }
  clearFeeTrackSessionStorage();
}
