// Barrio's service worker (ticket 024). It exists for web push only: it
// shows a push as a notification and opens the related page when the
// member taps it. No fetch handler, no caching, no offline strategy.
//
// Registered only after the member presses "activá los avisos"
// (components/notifications/push-device-card.tsx). The push payload is
// short text built by lib/push/payload.ts: { title, body, url, tag }.
// Nothing here holds a key or any other secret.

const FALLBACK_TITLE = "barrio";
const FALLBACK_URL = "/avisos";
const ICON = "/icons/icon-192.png";

self.addEventListener("install", () => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});

function text(value, fallback) {
  return typeof value === "string" && value.trim() ? value : fallback;
}

// Only ever a path on this origin: "/..." but never "//host" or a full URL.
function safePath(value) {
  if (typeof value !== "string" || !value.startsWith("/") || value.startsWith("//") || value.includes("\\")) {
    return FALLBACK_URL;
  }
  return value;
}

self.addEventListener("push", (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = {};
  }
  if (typeof data !== "object" || data === null) data = {};

  const options = {
    body: text(data.body, ""),
    icon: ICON,
    badge: ICON,
    lang: "es-AR",
    data: { url: safePath(data.url) },
  };
  if (typeof data.tag === "string" && data.tag) options.tag = data.tag;

  event.waitUntil(self.registration.showNotification(text(data.title, FALLBACK_TITLE), options));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const path = safePath(event.notification.data && event.notification.data.url);
  const target = new URL(path, self.location.origin).href;

  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
      for (const client of windows) {
        if (new URL(client.url).origin !== self.location.origin) continue;
        if ("navigate" in client) {
          const navigated = await client.navigate(target).catch(() => null);
          if (navigated && "focus" in navigated) return navigated.focus();
        }
      }
      return self.clients.openWindow(target);
    })(),
  );
});
