// HousingFinder service worker.
// Strategy:
//   - Page navigations: network only, falling back to /offline.html when the network is down.
//     Pages are never cached so signed-in data is never served stale or to another user.
//   - /_next/static/*: cache first (file names are content-hashed and immutable).
//   - Same-origin icons, brand and image assets: stale-while-revalidate.
//   - API routes, Supabase, Google Maps and other cross-origin requests: untouched.
//   - Push: shows notifications sent by /api/notify and opens their page when tapped.

const VERSION = "v5";
const STATIC_CACHE = `hf-static-${VERSION}`;
const ASSET_CACHE = `hf-assets-${VERSION}`;
const OFFLINE_URL = "/offline.html";

const PRECACHE = [
  OFFLINE_URL,
  "/icons/icon-192.png",
  "/icons/icon-512.png",
  "/icons/badge-96.png",
  "/brand/housingfinder-logo.png",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(STATIC_CACHE)
      .then((cache) => cache.addAll(PRECACHE))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key.startsWith("hf-") && key !== STATIC_CACHE && key !== ASSET_CACHE)
            .map((key) => caches.delete(key)),
        ),
      )
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith("/api/")) return;

  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request).catch(async () => (await caches.match(OFFLINE_URL)) || Response.error()),
    );
    return;
  }

  if (url.pathname.startsWith("/_next/static/")) {
    event.respondWith(cacheFirst(request, STATIC_CACHE));
    return;
  }

  if (/^\/(icons|brand|images|avatars)\//.test(url.pathname) || url.pathname === "/favicon.ico") {
    event.respondWith(staleWhileRevalidate(request, ASSET_CACHE));
  }
});

async function cacheFirst(request, cacheName) {
  const cached = await caches.match(request);
  if (cached) return cached;
  const response = await fetch(request);
  if (response.ok) {
    const cache = await caches.open(cacheName);
    cache.put(request, response.clone());
  }
  return response;
}

async function staleWhileRevalidate(request, cacheName) {
  const cache = await caches.open(cacheName);
  // Search every cache so precached files (e.g. the logo used by offline.html) are found too.
  const cached = await caches.match(request);
  const network = fetch(request)
    .then((response) => {
      if (response.ok) cache.put(request, response.clone());
      return response;
    })
    .catch(() => cached || Response.error());
  return cached || network;
}

// Unread count shown on the installed app's icon; the open app clears it.
let unread = 0;
self.addEventListener("message", (event) => {
  if (event.data?.type === "clear-badge") unread = 0;
});

// Payload from /api/notify: { title, body, url, tag }.
self.addEventListener("push", (event) => {
  let data = {};
  try { data = event.data ? event.data.json() : {}; } catch { data = { body: event.data?.text() }; }
  unread += 1;
  event.waitUntil(Promise.all([
    self.navigator.setAppBadge?.(unread).catch(() => {}),
    self.registration.showNotification(data.title || "HousingFinder", {
      body: data.body || "",
      tag: data.tag,
      icon: "/icons/icon-192.png",
      badge: "/icons/badge-96.png",
      data: { url: typeof data.url === "string" && data.url.startsWith("/") ? data.url : "/" },
    }),
  ]));
});

// Focus an open HousingFinder window on the notification's page, or open a new one.
self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const target = new URL(event.notification.data?.url || "/", self.location.origin).href;
  event.waitUntil((async () => {
    const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
    const open = windows.find((client) => new URL(client.url).origin === self.location.origin);
    if (open) {
      await open.focus();
      return open.navigate(target);
    }
    return self.clients.openWindow(target);
  })());
});
