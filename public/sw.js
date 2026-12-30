/* eslint-disable no-undef */
/**
 * Invoices Master service worker.
 *
 * Strategy
 *  - App shell (HTML navigations): network first, fall back to the cached copy
 *    of that route, then to /offline.
 *  - Next.js hashed assets and local fonts/icons: cache first.
 *  - Supabase / Resend / cross-origin: never cached, always network.
 *  - Everything else same-origin GET: stale-while-revalidate.
 *
 * All business data lives in IndexedDB, so no API response is cached here.
 */

const VERSION = "v2";
const STATIC_CACHE = `im-static-${VERSION}`;
const PAGES_CACHE = `im-pages-${VERSION}`;
const MAX_PAGES = 40;

const PRECACHE = [
  "/",
  "/offline",
  "/manifest.webmanifest",
  "/icons/icon.svg",
  "/icons/icon-192.png",
  "/icons/icon-512.png",
  "/icons/icon-maskable-512.png",
  "/icons/apple-touch-icon.png",
  // Bundled so PDF generation also works offline after the first visit.
  "/fonts/Montserrat-Regular.ttf",
  "/fonts/Montserrat-SemiBold.ttf",
  "/fonts/Montserrat-Bold.ttf",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(STATIC_CACHE);
      await Promise.all(
        PRECACHE.map(async (url) => {
          try {
            await cache.add(new Request(url, { cache: "reload" }));
          } catch (error) {
            /* a missing asset must not block installation */
          }
        }),
      );
      await self.skipWaiting();
    })(),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(
        keys
          .filter((key) => key.startsWith("im-") && key !== STATIC_CACHE && key !== PAGES_CACHE)
          .map((key) => caches.delete(key)),
      );
      if (self.registration.navigationPreload) {
        await self.registration.navigationPreload.disable();
      }
      await self.clients.claim();
    })(),
  );
});

self.addEventListener("message", (event) => {
  if (event.data && event.data.type === "SKIP_WAITING") {
    self.skipWaiting();
  }
});

function isCacheableAsset(url) {
  return (
    url.pathname.startsWith("/_next/static/") ||
    url.pathname.startsWith("/icons/") ||
    url.pathname.startsWith("/fonts/") ||
    /\.(?:css|js|woff2?|ttf|png|jpg|jpeg|svg|webp|ico)$/.test(url.pathname)
  );
}

async function trimCache(cacheName, maxEntries) {
  const cache = await caches.open(cacheName);
  const keys = await cache.keys();
  if (keys.length <= maxEntries) return;
  await Promise.all(keys.slice(0, keys.length - maxEntries).map((key) => cache.delete(key)));
}

async function networkFirstPage(request) {
  const pageCache = await caches.open(PAGES_CACHE);
  try {
    const response = await fetch(request);
    if (response && response.ok && response.type === "basic") {
      pageCache.put(request, response.clone());
      await trimCache(PAGES_CACHE, MAX_PAGES);
    }
    return response;
  } catch (error) {
    const cached = await pageCache.match(request, { ignoreSearch: true });
    if (cached) return cached;
    const shell = await caches.match("/offline");
    if (shell) return shell;
    return new Response(
      "<!doctype html><meta charset=utf-8><title>Offline</title><body style='font-family:system-ui;padding:2rem'><h1>You are offline</h1><p>Open Invoices Master once while online to cache the app shell.</p></body>",
      { headers: { "Content-Type": "text/html; charset=utf-8" }, status: 200 },
    );
  }
}

async function cacheFirst(request) {
  const cache = await caches.open(STATIC_CACHE);
  const cached = await cache.match(request);
  if (cached) return cached;
  try {
    const response = await fetch(request);
    if (response && response.ok) await cache.put(request, response.clone());
    return response;
  } catch (error) {
    return cached || Response.error();
  }
}

async function staleWhileRevalidate(request) {
  const cache = await caches.open(STATIC_CACHE);
  const cached = await cache.match(request);
  const network = fetch(request)
    .then((response) => {
      if (response && response.ok && response.type === "basic") {
        cache.put(request, response.clone());
      }
      return response;
    })
    .catch(() => null);
  return cached || (await network) || Response.error();
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return; // never intercept Supabase etc.
  if (url.pathname.startsWith("/api/")) return; // server routes: network only
  if (url.pathname === "/sw.js" || url.pathname.startsWith("/auth/")) return;

  if (request.mode === "navigate") {
    event.respondWith(networkFirstPage(request));
    return;
  }

  if (isCacheableAsset(url)) {
    event.respondWith(cacheFirst(request));
    return;
  }

  event.respondWith(staleWhileRevalidate(request));
});
