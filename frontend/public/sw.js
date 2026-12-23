/* Luxury Café admin service worker — Web Push display + click routing. */

self.addEventListener("install", () => {
  self.skipWaiting();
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
      title: "Luxury Café",
      body: event.data ? event.data.text() : "You have a new notification.",
    };
  }

  const title = payload.title || "Luxury Café";
  const options = {
    body: payload.body || payload.message || "",
    icon: "/icon.svg",
    badge: "/icon.svg",
    tag: payload.tag || undefined,
    data: payload.data || { url: "/admin/orders" },
    renotify: Boolean(payload.tag),
    timestamp: Date.now(),
  };

  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const target =
    (event.notification.data && event.notification.data.url) ||
    "/admin/orders";

  event.waitUntil(
    (async () => {
      const allClients = await self.clients.matchAll({
        type: "window",
        includeUncontrolled: true,
      });
      for (const client of allClients) {
        try {
          await client.focus();
          if ("navigate" in client && client.url !== target) {
            await client.navigate(target);
          }
          return;
        } catch {
          /* try the next client */
        }
      }
      if (self.clients.openWindow) {
        await self.clients.openWindow(target);
      }
    })(),
  );
});
