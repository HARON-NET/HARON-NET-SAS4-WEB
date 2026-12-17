// HARON NET AGENT WEB — Push-Only Service Worker (ZERO CACHING)
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));

self.addEventListener("push", (event) => {
  let d = {};
  try { d = event.data ? event.data.json() : {}; }
  catch (_) { d = { body: event.data ? event.data.text() : "" }; }
  const title = d.title || "HARON NET PRO";
  const body = d.body || "لديك إشعار جديد من مشترك";
  const url = d.url || "./";
  const tag = d.tag || ("haron_agent_" + Date.now());
  event.waitUntil(
    self.registration.showNotification(title, {
      body,
      icon: "haron_sas4_pwa_icon_1024.png",
      badge: "haron_sas4_pwa_icon_1024.png",
      tag,
      renotify: true,
      requireInteraction: true,
      vibrate: [220, 100, 220],
      dir: "rtl",
      lang: "ar",
      data: { url },
    })
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const targetUrl = (event.notification.data && event.notification.data.url) || "./";
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((list) => {
      for (const c of list) {
        if (c.url && "focus" in c) return c.focus();
      }
      return self.clients.openWindow(targetUrl);
    })
  );
});
