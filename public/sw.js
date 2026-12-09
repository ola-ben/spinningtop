/* Spinning Top service worker — phone notifications.
   • Team: "New booking" / "New paid order" (opens the admin).
   • Customers: order and booking updates (opens My account).
   Both are sent by /api/order-mail.php. It does not cache pages. */

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));

self.addEventListener("push", (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = { title: "Spinning Top", body: event.data ? event.data.text() : "" };
  }
  const title = data.title || "Spinning Top";
  event.waitUntil(
    self.registration.showNotification(title, {
      body: data.body || "",
      icon: "/icon-192.png", // your logo, shown in colour beside the message
      badge: "/notification-badge.png", // white logo shape for the Android status bar
      tag: data.tag || undefined,
      renotify: true,
      requireInteraction: false,
      data: { url: data.url || "/admin/" },
    }),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = new URL((event.notification.data && event.notification.data.url) || "/admin/", self.location.origin).href;
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((list) => {
      // Reuse an open tab of the same side (admin for team alerts, the website for customers).
      const admin = new URL(url).pathname.startsWith("/admin");
      for (const client of list) {
        if (new URL(client.url).pathname.startsWith("/admin") === admin && "focus" in client) {
          client.navigate(url).catch(() => {});
          return client.focus();
        }
      }
      return self.clients.openWindow(url);
    }),
  );
});
