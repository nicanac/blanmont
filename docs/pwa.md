# PWA: installable app and offline page (proof of concept)

First step of ROADMAP Feature 2 ("Mode Peloton Hors-Ligne"): the site can be installed as an app, and
a page opened without network shows a club offline page instead of the browser's error. It caches
**no content**: routes, GPX and the member pass offline are the next step (see "Not in this step").

## Switch: off in production, on in Vercel previews

| Build | `NEXT_PUBLIC_PWA_ENABLED` | Result |
|---|---|---|
| Vercel **Production** (blanmont.vercel.app) | not set → `0` | Unchanged site: manifest `display: browser`, no worker, no install button, no extra `<head>` tags |
| Vercel **Preview** (every PR) | not set → `1` | PWA on |
| Local `next build` / `next dev` | not set → `0` | Unchanged site |
| Any | `1` / `0` set explicitly | Wins over the defaults above |

- Computed in `next.config.ts` (`VERCEL_ENV`), read through `isPwaEnabled()` in `app/lib/pwa/config.ts`.
- Inlined at build time: changing it needs a redeploy.
- **Turn it on in production:** Vercel → Project → Settings → Environment Variables → `NEXT_PUBLIC_PWA_ENABLED=1` for Production, then redeploy.
- **Turn it off in previews:** the same variable set to `0` for Preview.

## What changes when it is on

| Piece | File |
|---|---|
| Manifest: `display: standalone`, `id: '/'`, `scope: '/'` | `app/manifest.ts` |
| `theme-color` (paper `#fbfbf8` / night `#0d1013`, by system colour scheme), iOS title « Blanmont » | `app/lib/pwa/config.ts`, `app/layout.tsx` |
| Service worker registered after page load | `app/components/pwa/PwaRegistrar.tsx`, `app/lib/pwa/service-worker.ts` |
| « Installer l'app » in the footer row and on the member pass tip, shown only when the browser can install | `app/components/pwa/InstallAppButton.tsx`, `app/lib/pwa/install-prompt.ts` |
| Offline page (self-contained HTML, no `_next` assets) | `public/offline.html` |

Install button: uses `navigator.install()` when the browser has it (Chromium 158 does), otherwise the
captured `beforeinstallprompt` (older Chromium). Safari and Firefox get no button; their own menus
still work, and the pass page already says « Ajoutez cette page à l'écran d'accueil ».

## What the service worker does (`public/sw.js`)

- **Only** handles GET page navigations on this origin. Subresources, RSC payloads, Server Actions
  (POST), uploads, Firebase and Sentry are never touched.
- Every navigation goes to the network (navigation preload, so it is not slower and never sent
  twice). The response is the server's own: cookies, redirects (login, Strava OAuth), streaming and
  error pages behave as without a worker.
- Network failure → `/offline.html`. Not for `/api`, `/_next`, `/_vercel` URLs opened as pages:
  they fail the browser way.
- Stores one thing: `/offline.html`, in cache `blanmont-offline-v1`. No page, no member data, so
  nothing can be stale or another member's, and nothing needs purging at logout.
- `skipWaiting()`: a new worker version takes over at once (safe, it serves nothing stale), so no
  « nouvelle version » toast is needed despite several releases a day.
- **Bump `VERSION` in `sw.js`** whenever `sw.js` or `offline.html` changes: the old cache is dropped.
- `sw.js` is served `no-cache` with its own CSP (`next.config.ts`), and registered with
  `updateViaCache: 'none'`, so every phone picks up a change on its next visit.

## Kill switch

1. **Soft (normal case):** set `NEXT_PUBLIC_PWA_ENABLED=0` (or remove it) and redeploy. With the flag
   off, `PwaRegistrar` unregisters `/sw.js` and deletes the `blanmont-*` caches on the next page
   load. A browser that never had the worker only lists registrations and stops.
2. **Hard (the worker itself is broken and pages do not load):** replace `public/sw.js` with the
   body below and deploy. Browsers fetch `sw.js` on every navigation; the new worker deletes its
   caches, unregisters and reloads the open tabs without it.

```js
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) if (key.startsWith('blanmont-')) await caches.delete(key);
    await self.registration.unregister();
    for (const client of await self.clients.matchAll({ type: 'window' })) client.navigate(client.url);
  })());
});
```

Never delete `public/sw.js` to "turn it off": a 404 on the update check leaves the installed worker
running.

## Tests

- Unit (`npm test`): `tests/pwa/*` — flag off gives exactly the pre-PWA manifest, viewport and
  metadata; `sw.js` run in a sandbox (what it caches, what it ignores, offline fallback, preload);
  registration and kill switch; install button and prompt; offline page fetches nothing;
  `next.config.ts` flag defaults and `sw.js` headers.
- End to end (`tests/e2e/08-pwa.spec.ts`, against `next build && next start`): reads the served
  manifest to know which build runs, then checks that build's contract. Flag off: no worker, no
  `sw.js` request, no extra head tags, kill switch removes a leftover worker. Flag on: installable
  manifest and head, worker active, only `offline.html` cached, offline navigation shows the offline
  page with no failed request, recovery when the network returns, API URLs not dressed up.
  - `NEXT_PUBLIC_PWA_ENABLED=1 npm run build && npm run test:e2e -- tests/e2e/08-pwa.spec.ts`
  - `npm run build && npm run test:e2e -- tests/e2e/08-pwa.spec.ts`
- On a phone (PR preview URL): Android Chrome → « Installer l'app » in the footer → app opens in
  its own window; airplane mode → open a page → offline page; network back → page reloads. iOS
  Safari → Partager → Sur l'écran d'accueil.

## Known limits

- `theme-color` follows the system colour scheme, not the site's theme toggle.
- An installed iOS app has its own storage and cookies: the member logs in once more inside it.
- Strava OAuth started from the installed app: not yet tested on a real iPhone.
- The pass page tip says the pass and QR code work without network. In this step the pass data is
  offline (`localStorage`), but the page itself is not: offline it shows the offline page.

## Not in this step (ROADMAP Feature 2, next ticket)

Cache the pass page and the next ride's GPX after a visit (per member, purged at logout), map tiles
along the route, background sync of attendance. That is where per-member caching needs care.
