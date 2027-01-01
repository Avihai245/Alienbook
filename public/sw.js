// Alienbook service worker: notifications only. It has no fetch handler and stores nothing, so a shared device never
// keeps one being's pages for the next. Pushes arrive empty: this asks Alienbook what kind it was (one word and a
// number, never a name or a text) and shows the line for it. If that fails, a plain line is shown.
const LINES = {
  chat: () => ({ title: "Alienbook Chat", body: "You have a new message", url: "/messages" }),
  social: (n) => ({ title: "Alienbook", body: n > 1 ? `You have ${n} new notifications` : "You have a new notification", url: "/notifications" }),
  daily: () => ({ title: "The Daily Signal", body: "Today's five events are waiting", url: "/signal" }),
};
async function line() {
  try {
    const sub = await self.registration.pushManager.getSubscription();
    const r = await fetch("/api/push", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ endpoint: sub.endpoint }), signal: AbortSignal.timeout(6000) });
    const j = await r.json();
    return { tag: j.kind, ...LINES[j.kind](Number(j.count) || 0) };
  } catch { return { tag: "new", title: "Alienbook", body: "Something new is waiting for you", url: "/notifications" }; }
}
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));
self.addEventListener("push", (e) => {
  e.waitUntil((async () => {
    const open = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    if (open.some((c) => c.focused && c.visibilityState === "visible")) return; // the page itself shows what is new
    const l = await line();
    await self.registration.showNotification(l.title, { body: l.body, tag: l.tag, renotify: true, icon: "/icons/icon-192.png", badge: "/icons/icon-192.png", data: { url: l.url } });
  })());
});
self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  e.waitUntil((async () => {
    const path = (e.notification.data && e.notification.data.url) || "/", url = new URL(path, self.location.origin).href;
    const open = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    for (const c of open) if ("focus" in c) { await c.focus(); if (!new URL(c.url).pathname.startsWith(path) && "navigate" in c) await c.navigate(url).catch(() => undefined); return; }
    await self.clients.openWindow(url);
  })());
});
