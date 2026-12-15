const NOTIFICATION_ROUTES = new Set([
  "dashboard", "students", "student-workspace", "finances", "pending-fees", "verifications",
  "admissions", "events", "tournaments", "examinations", "performance", "rankings",
  "recognition", "management", "notification-timeline", "notifications", "notification-settings", "shop", "birthdays", "custom",
]);

function sameOriginUrl(value) {
  if (typeof value !== "string" || !value.trim()) return null;
  try {
    const url = new URL(value, self.location.origin);
    return /^https?:$/.test(url.protocol) && url.origin === self.location.origin && !url.username && !url.password ? url : null;
  } catch {
    return null;
  }
}

function notificationDestination(value) {
  const url = sameOriginUrl(value);
  const section = url?.pathname.split("/")[1];
  return url && section && NOTIFICATION_ROUTES.has(section) ? url.href : "/dashboard";
}

self.addEventListener("install", (event) => {
  event.waitUntil(self.skipWaiting());
});

self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener("push", (event) => {
  let payload = {};
  try {
    payload = event.data ? event.data.json() : {};
  } catch {
    payload = {};
  }
  if (!payload || typeof payload !== "object") payload = {};
  const title = "Team SKF";
  const options = {
    body: payload.body || "Open Team SKF for an update.",
    icon: "/brand/team-skf-icon-192.png",
    badge: "/brand/team-skf-icon-192.png",
    tag: payload.tag || "feetrack-update",
    data: {
      url: notificationDestination(payload.url),
      timestamp: payload.timestamp || Date.now(),
    },

  };

  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = notificationDestination(event.notification?.data?.url);

  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then(async (clients) => {
      for (const client of clients) {
        if ("focus" in client) {
          const destination = await client.navigate(url);
          return (destination || client).focus();
        }
      }
      return self.clients.openWindow(url);
    }),
  );
});
