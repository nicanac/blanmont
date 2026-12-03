/*
 * CC Saint-Martin Blanmont service worker (PWA proof of concept, docs/pwa.md).
 *
 * One job: when a page navigation fails because there is no network, show /offline.html
 * instead of the browser's error page. Everything else goes to the network exactly as without
 * a worker:
 * - Pages are never cached (they are per member: session cookie, admin menus, the pass), so a
 *   cached page can never be stale or someone else's.
 * - Only GET navigations on this origin are handled. Subresources, RSC payloads, Server Actions
 *   (POST), uploads, Firebase and Sentry calls are not touched.
 * - The response is the network's own response (navigation preload when available), so cookies,
 *   redirects (login, Strava OAuth) and streaming behave as before.
 * - The only thing stored is /offline.html (self-contained: inline styles and icon), in the
 *   `blanmont-offline-*` cache.
 *
 * Web push (docs/pwa.md « Notifications »): a `push` event shows the notification the server sent
 * ({ title, body, url, tag }), a tap opens (or focuses) that page of this site. Nothing is cached.
 *
 * Registered by app/components/pwa/PwaRegistrar.tsx only when the PWA flag is on. When the flag
 * is off, the same component unregisters this worker and deletes its cache (kill switch).
 * Bump VERSION whenever this file or offline.html changes: the old cache is dropped on activate.
 */
const VERSION = 'v2';
const CACHE_PREFIX = 'blanmont-';
const CACHE = `${CACHE_PREFIX}offline-${VERSION}`;
const OFFLINE_URL = '/offline.html';
const PRECACHE = [OFFLINE_URL];
// Navigations that never get the offline page: a JSON or OAuth endpoint opened as a page must
// fail the browser's way rather than show a page that hides the error.
const NO_FALLBACK = /^\/(api|_next|_vercel)(\/|$)/;

self.addEventListener('install', (event) => {
  event.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE);
      // cache: 'reload' skips the HTTP cache so the stored fallback is the deployed one.
      await cache.addAll(PRECACHE.map((url) => new Request(url, { cache: 'reload' })));
      // The worker serves no stale content, so a new version can take over at once.
      await self.skipWaiting();
    })(),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      await Promise.all(
        keys.filter((key) => key.startsWith(CACHE_PREFIX) && key !== CACHE).map((key) => caches.delete(key)),
      );
      // Starts the page request in parallel with the worker's boot, so navigations are not slower.
      if (self.registration.navigationPreload) await self.registration.navigationPreload.enable();
    })(),
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.mode !== 'navigate' || request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  // The network's response; the offline page only when the network itself failed.
  event.respondWith(
    (async () => {
      try {
        // Navigation preload already sent this request: use it, never send it a second time.
        const preloaded = await event.preloadResponse;
        if (preloaded) return preloaded;
        return await fetch(request);
      } catch {
        if (NO_FALLBACK.test(url.pathname)) return Response.error();
        const offline = await caches.match(OFFLINE_URL, { cacheName: CACHE });
        return offline || Response.error();
      }
    })(),
  );
});

self.addEventListener('push', (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    // Not JSON: still show something, the browser requires a visible notification per push.
  }
  const text = (value) => (typeof value === 'string' ? value : '');
  // Only a path of this site: a tap never leaves the origin.
  const path = text(data.url);
  const url = path.startsWith('/') && !path.startsWith('//') ? path : '/';
  event.waitUntil(
    self.registration.showNotification(text(data.title) || 'CC Saint-Martin Blanmont', {
      body: text(data.body),
      icon: '/icons/icon-192.png',
      badge: '/icons/icon-192.png',
      // Same tag = the latest of a topic replaces the previous one instead of stacking.
      tag: text(data.tag) || undefined,
      data: { url },
    }),
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const target = new URL((event.notification.data && event.notification.data.url) || '/', self.location.origin).href;
  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      const open = windows.find((client) => new URL(client.url).origin === self.location.origin);
      if (open) {
        await open.focus();
        if ('navigate' in open) await open.navigate(target);
        return;
      }
      await self.clients.openWindow(target);
    })(),
  );
});
