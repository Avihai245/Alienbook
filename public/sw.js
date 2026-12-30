// Alienbook service worker: chat notifications only. It has no fetch handler and stores nothing, so a shared device
// never keeps one being's pages for the next. Pushes arrive empty: the line below is all there is to show.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));
self.addEventListener("push", (e) => {
  e.waitUntil((async () => {
    const open = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    if (open.some((c) => c.focused && c.visibilityState === "visible")) return; // the page itself shows new messages
    await self.registration.showNotification("Alienbook Chat", {
      body: "You have a new message", tag: "chat", renotify: true, icon: "/icons/icon-192.png", badge: "/icons/icon-192.png", data: { url: "/messages" },
    });
  })());
});
self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  e.waitUntil((async () => {
    const url = new URL("/messages", self.location.origin).href;
    const open = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    for (const c of open) if ("focus" in c) { await c.focus(); if (!new URL(c.url).pathname.startsWith("/messages") && "navigate" in c) await c.navigate(url).catch(() => undefined); return; }
    await self.clients.openWindow(url);
  })());
});
