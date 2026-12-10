const NOTIFICATION_ROUTES = new Set([
  "dashboard", "students", "student-workspace", "finances", "pending-fees", "verifications",
  "admissions", "events", "tournaments", "examinations", "performance", "rankings",
  "recognition", "management", "notification-timeline",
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
    payload = {
      title: "SKF FeeTrack Notification",
      body: event.data ? event.data.text() : "New FeeTrack update.",
    };
  }

  const title = payload.title || "SKF FeeTrack Notification";
  const options = {
    body: payload.body || "New FeeTrack update.",
    icon: sameOriginUrl(payload.icon)?.href || "/logo.png",
    badge: sameOriginUrl(payload.badge)?.href || "/logo.png",
    tag: payload.tag || "feetrack-update",
    data: {
      url: notificationDestination(payload.url),
      timestamp: payload.timestamp || Date.now(),
    },
    requireInteraction: true,
  };

  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = notificationDestination(event.notification?.data?.url);

  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((clients) => {
      for (const client of clients) {
        if ("focus" in client) {
          client.navigate(url);
          return client.focus();
        }
      }
      return self.clients.openWindow(url);
    }),
  );
});
