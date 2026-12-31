/* eslint-disable no-undef */
/**
 * Hour Bill service worker.
 *
 * Strategy
 *  - App shell (HTML navigations): network first, fall back to the cached copy
 *    of that route, then to the offline page.
 *  - Next.js route payloads (`*.txt`): cache first, so client-side navigation
 *    keeps working without a connection.
 *  - Next.js hashed assets and local fonts/icons: cache first.
 *  - Appwrite / Resend / cross-origin: never cached, always network.
 *  - Everything else same-origin GET: stale-while-revalidate.
 *
 * All business data lives in IndexedDB, so no API response is cached here.
 * The worker derives its base path from its own scope, so the same file works
 * at the domain root and under a GitHub Pages project sub-path.
 */

const VERSION = "v6";
const STATIC_CACHE = `hb-static-${VERSION}`;
const PAGES_CACHE = `hb-pages-${VERSION}`;
const MAX_PAGES = 40;

// "/" or "/hourbill/" — always with a trailing slash.
const BASE = new URL(self.registration.scope).pathname;
const path = (suffix) => `${BASE}${suffix.replace(/^\//, "")}`;

const PRECACHE = [
  path(""),
  path("offline/"),
  path("manifest.webmanifest"),
  path("icons/icon.svg"),
  path("icons/icon-192.png"),
  path("icons/icon-512.png"),
  path("icons/icon-maskable-512.png"),
  path("icons/apple-touch-icon.png"),
  // Bundled so PDF generation also works offline after the first visit.
  path("fonts/Montserrat-Regular.ttf"),
  path("fonts/Montserrat-SemiBold.ttf"),
  path("fonts/Montserrat-Bold.ttf"),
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
          .filter(
            (key) =>
              (key.startsWith("hb-") || key.startsWith("im-")) &&
              key !== STATIC_CACHE &&
              key !== PAGES_CACHE,
          )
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
    url.pathname.startsWith(path("_next/static/")) ||
    url.pathname.startsWith(path("icons/")) ||
    url.pathname.startsWith(path("fonts/")) ||
    /\.(?:css|js|woff2?|ttf|png|jpg|jpeg|svg|webp|ico)$/.test(url.pathname)
  );
}

/**
 * The static export ships a React Server Component payload next to every
 * route (`/invoices/index.txt`). Serving it from cache lets the client router
 * navigate without the network.
 */
function isRoutePayload(url) {
  return url.pathname.endsWith(".txt");
}

async function cacheFirstPayload(request) {
  const cache = await caches.open(STATIC_CACHE);
  // The router appends a `?_rsc=<hash>` cache-buster that changes per build;
  // the payload itself is static, so any copy of the route is valid.
  const cached = await cache.match(request, { ignoreSearch: true });
  if (cached) return cached;
  try {
    const response = await fetch(request);
    if (response && response.ok && response.type === "basic") {
      await cache.put(request, response.clone());
    }
    return response;
  } catch (error) {
    return Response.error();
  }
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
    const shell = await caches.match(path("offline/"));
    if (shell) return shell;
    return new Response(
      "<!doctype html><meta charset=utf-8><title>Offline</title><body style='font-family:system-ui;padding:2rem'><h1>You are offline</h1><p>Open Hour Bill once while online to cache the app shell.</p></body>",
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
  if (url.origin !== self.location.origin) return; // never intercept Appwrite etc.
  if (!url.pathname.startsWith(BASE)) return; // outside this app's scope
  if (url.pathname === path("sw.js")) return;

  if (request.mode === "navigate") {
    // When the router cannot fetch a payload it falls back to a full page
    // navigation *to the payload file*. Send the browser to the real route
    // instead so the cached app shell is served.
    if (isRoutePayload(url)) {
      const route = new URL(url.pathname.replace(/index\.txt$/, ""), url.origin);
      event.respondWith(Response.redirect(route.href, 302));
      return;
    }
    event.respondWith(networkFirstPage(request));
    return;
  }

  if (isRoutePayload(url)) {
    event.respondWith(cacheFirstPayload(request));
    return;
  }

  if (isCacheableAsset(url)) {
    event.respondWith(cacheFirst(request));
    return;
  }

  event.respondWith(staleWhileRevalidate(request));
});
