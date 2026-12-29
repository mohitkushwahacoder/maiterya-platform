/* MAITERYA service worker — R5 "PWA offline evaluation for field data
   capture" (docs/17 R5). Deliberately small and auditable:

   - never touches /api/* (session data is dynamic; offline report capture
     queues client-side in the outbox instead — ui/outbox.ts);
   - navigations: network-first, offline fallback page when unreachable;
   - static assets + icons: cache-first ONLY for content-hashed build
     output, which is production-safe. In dev (localhost / non-hashed
     Turbopack chunk names) static caching is DISABLED: names stay stable
     across recompiles, so a cache-first policy would serve stale code
     forever after an edit;
   - no HTML pages cached beyond the fallback (stale content is worse than
     an honest "you are offline" for this evaluation). */

const VERSION = "maiterya-sw-v2";
const IS_DEV = ["localhost", "127.0.0.1", "0.0.0.0"].includes(self.location.hostname);
const OFFLINE_URL = "/offline";
const PRECACHE = [OFFLINE_URL];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(VERSION)
      .then((cache) => cache.addAll(PRECACHE))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return; // writes always go to the network (or the outbox)

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return; // third-party — not ours to touch
  if (url.pathname.startsWith("/api/")) return; // dynamic data: never cached

  if (request.mode === "navigate") {
    // network-first with an offline fallback page
    event.respondWith(
      fetch(request).catch(() =>
        caches.match(OFFLINE_URL).then((cached) => cached ?? Response.error()),
      ),
    );
    return;
  }

  // production-only static caching: hashed build output, icons, manifest.
  // In dev the same chunk URLs change content on every recompile, so
  // caching them would freeze stale code onto the page.
  const isHashedStatic =
    /\/_next\/static\/[^/]+\/[0-9a-f]{8,}\.|^\/_next\/static\/chunks\/[0-9a-f]{8,}/.test(
      url.pathname,
    ) || url.pathname.startsWith("/_next/static/media/");
  const isIcon = url.pathname.startsWith("/icon-") || url.pathname === "/manifest.webmanifest";
  if (!IS_DEV && (isHashedStatic || isIcon)) {
    event.respondWith(
      caches.match(request).then(
        (cached) =>
          cached ??
          fetch(request).then((response) => {
            if (response.ok) {
              const copy = response.clone();
              caches.open(VERSION).then((cache) => cache.put(request, copy));
            }
            return response;
          }),
      ),
    );
  }
});
