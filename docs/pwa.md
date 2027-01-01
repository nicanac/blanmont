# PWA: installable app and offline page

First step of ROADMAP Feature 2 ("Mode Peloton Hors-Ligne"): the site can be installed as an app, and
a page opened without network shows a club offline page instead of the browser's error. It caches
**no content**: routes, GPX and the member pass offline are the next step (see "Not in this step").

## Switch: on for Vercel deployments, off locally

| Build | `NEXT_PUBLIC_PWA_ENABLED` | Result |
|---|---|---|
| Vercel **Production** (blanmont.vercel.app) | not set → `1` | PWA on (since 2026-12-02) |
| Vercel **Preview** (every PR) | not set → `1` | PWA on |
| Local `next build` / `next dev` | not set → `0` | No worker, `display: browser`, no install button, no extra `<head>` tags |
| Any | `1` / `0` set explicitly | Wins over the defaults above |

- Computed in `next.config.ts` (`VERCEL_ENV`), read through `isPwaEnabled()` in `app/lib/pwa/config.ts`.
- Inlined at build time: changing it needs a redeploy.
- **Roll back in production:** Vercel → Project → Settings → Environment Variables → `NEXT_PUBLIC_PWA_ENABLED=0` for Production, then redeploy. The kill switch below removes the worker from phones on their next visit.
- **Turn it off in previews:** the same variable set to `0` for Preview.

## What changes when it is on

| Piece | File |
|---|---|
| Manifest: `display: standalone`, `id: '/'`, `scope: '/'` | `app/manifest.ts` |
| `theme-color` (paper `#fbfbf8` / night `#0d1013`, by system colour scheme), iOS title « Blanmont » | `app/lib/pwa/config.ts`, `app/layout.tsx` |
| Service worker registered after page load | `app/components/pwa/PwaRegistrar.tsx`, `app/lib/pwa/service-worker.ts` |
| « Installer l'app »: icon in the header bar (phones and tablets; desktop bar from 1440 px, where it fits), link in the footer row, button on the member pass tip | `app/components/pwa/InstallAppButton.tsx`, `app/lib/pwa/install-prompt.ts`, `app/components/layout/Navbar.tsx` |
| iPhone / iPad how-to sheet (« Partager → Sur l'écran d'accueil ») | `app/components/pwa/IosInstallSheet.tsx` |
| Manifest `related_applications` (the app itself), so Chromium can report it installed | `app/manifest.ts` |
| Offline page (self-contained HTML, no `_next` assets) | `public/offline.html` |

Install button (`installMode()` in `install-prompt.ts`):

| Browser | Button | Tap |
|---|---|---|
| Chromium 158+ (Chrome, Edge) | shown | `navigator.install()`, the browser's install dialog |
| Older Chromium, Samsung Internet | shown once `beforeinstallprompt` fires | the captured prompt |
| iPhone / iPad (any browser: all are WebKit, no install API) | shown in the header and footer, not on the pass tip (its text already explains it) | the how-to sheet |
| Firefox desktop | hidden | — |
| App already installed | hidden | — |

"Already installed" = running in the app window (`display-mode: standalone`, `navigator.standalone`
on iOS), Chromium's `getInstalledRelatedApps()` lists it (browser tab on Android), or it was just
installed. Safari cannot tell a page whether the app is on the home screen, so in a Safari tab the
button stays (it hides inside the installed app).

## « Mon tableau »: the app's own home (members choose its blocks)

The installed app opens on `/mon-tableau` (manifest `start_url`; the manifest `id` stays `/`, so
existing installs remain the same app). Inside the app the header logo leads there too. The page has
no visible title block (an `sr-only` h1 stays); a tool icon next to the theme switch in the header
(`CustomizeDashboardLink`, app only, members only) opens the settings below. A guest has
« Se connecter » in its place (`HeaderSignIn`), which comes back to the dashboard.

| Piece | File |
|---|---|
| Block catalogue (ids, labels, defaults, members-only), shared by page, settings and validation | `app/lib/app-dashboard.ts` |
| Page: the member's blocks in their order, built from the home sections | `app/mon-tableau/page.tsx` |
| Loader: fetches only what the chosen blocks need; traces and pass never loaded for a guest | `app/lib/home-sections.ts` (`loadAppDashboardSections`, shared helpers also used by `app/page.tsx`) |
| Browser tab → sent to `/` (the page is app-only); PWA flag off → server redirect to `/` | `app/components/app-dashboard/AppOnlyGuard.tsx`, `app/mon-tableau/page.tsx` |
| Settings « Mon tableau de bord » on `/profile#mon-tableau`, shown only inside the app: a switch per block, up/down to reorder, Enregistrer | `app/components/app-dashboard/AppDashboardSettings.tsx` |
| Save: `updateAppDashboardAction` (session member only, zod `AppDashboardSchema`, at least one block) | `app/actions/members.ts`, `app/lib/validation.ts` |
| Stored as `members/{id}/appDashboard` (ordered ids) | `docs/database.md` §3.2 |

Blocks: Prochain départ (`depart`), Sondage du week-end (`sondage`), Calendrier (`calendrier`),
Traces du week-end (`traces`, members), Carré Vert (`carre-vert`), Mon pass (`pass`, members),
Actualités (`actualites`), Photos (`photos`). Default: the first six. Guests get the default
without the members-only blocks. A block whose data is empty (no
upcoming ride, no ranking yet) renders nothing, as on the home page. Adding a block = one entry in
`APP_WIDGETS`, its data in `loadAppDashboardSections`, its section in the page's `Block` switch.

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
- Push: see « Notifications » below. Bumping `VERSION` (now `v2`) only re-creates the offline cache.
- `sw.js` is served `no-cache` with its own CSP (`next.config.ts`), and registered with
  `updateViaCache: 'none'`, so every phone picks up a change on its next visit.

## New version prompt (open app picks up a deploy)

An installed app can stay open for days on the old bundle. `PwaRegistrar` checks on every return to
the app (`visibilitychange`, at most once per 5 minutes): it asks the browser to recheck `sw.js`,
then compares the bundle's `NEXT_PUBLIC_BUILD_ID` (commit SHA, inlined by `next.config.ts`) with
`GET /api/version` (`no-store`). When they differ, a sonner toast « Nouvelle version disponible »
offers « Mettre à jour » (reload). When the build gets no commit (the VPS builds), it compares
`NEXT_PUBLIC_APP_VERSION` with the version of the same response instead.

## Stale tabs and Server Actions

Symptom: saving a form fails with `Server Action "40cfe2…" was not found on the server`. A tab (or the
installed app) opened **before** a deploy still holds the previous build's action ids, and the new
server does not know them. Releases ship several times a day, so it happens to anyone who leaves a tab
open. Two layers:

| Layer | What | Where |
|---|---|---|
| Fewer breakages: **stable action ids** | The id of an action is a hash salted with `NEXT_SERVER_ACTIONS_ENCRYPTION_KEY`. Unset, Next draws a new random key on every build (the Docker build starts with an empty `.next/cache`), so every deploy renames every action. Pinned, an unchanged action keeps its id and an old tab keeps working. | `Dockerfile` (BuildKit secret, like `FIREBASE_SERVICE_ACCOUNT_KEY_B64`) |
| A clear way out: **reload prompt** | When a call hits an unknown id (the server answers 404 + `x-nextjs-action-not-found: 1`), a persistent toast « Le site vient d'être mis à jour… » with « Recharger » replaces the raw English error. The form stays on screen until the member reloads. | `app/components/pwa/StaleActionGuard.tsx` (watches every action response), `app/lib/stale-action.ts` |

**Setup (once, Dokploy):** generate a key with `openssl rand -base64 32` and add it as a **build secret**
named `NEXT_SERVER_ACTIONS_ENCRYPTION_KEY` on the app (next to `FIREBASE_SERVICE_ACCOUNT_KEY_B64`), then
redeploy. Never commit it: it also encrypts the variables a closure sends to the browser. The first
deploy after setting it renames the ids one last time (tabs open at that moment see the toast); after
that they stay put. Not set = the Dockerfile still builds, and only the reload prompt protects members.

A renamed export, a moved file or a changed argument list still breaks an old tab: the reload prompt
covers that case.

## Notifications (web push)

Members opt in on `/profile` (« Notifications », per device) and pick topics; the server pushes to them
through the push service of their browser. Off until both VAPID keys are set (`docs/database.md` §2).

| Topic | Sent when | Where |
|---|---|---|
| `sondage` | a poll is created **active** (admin form or the Monday cron; drafts stay silent) | `createWeekendPoll` in `app/lib/firebase/polls.ts` |
| `trace` | a trace is saved (add-trace, Garmin / Strava import, admin form) | `createTrace`, `createTraceFromAdmin`, `createTraceWithGPX` in `app/lib/firebase/traces.ts` |
| `avis` | the day after a club ride, to each member who rode it (checked in, or « présent » in the poll before the check-in list) while a trace of it is unreviewed: « Comment était le parcours de samedi ? », opening the trace's review form (one trace left) or the home strip (several). Once per ride and member; a phone that is off keeps it until the closing weekday set in `/admin/settings` (Thursday by default). | cron `/api/cron/ride-review-push` (17:00 UTC), `app/lib/ride-review-push.ts` |
| `message` | the committee sends one from `/admin/notifications` (section `notifications`; « M'envoyer un test » sends to oneself only) | `sendAdminPushAction` in `app/actions/push.ts`, logged in the activity log |

| Piece | File |
|---|---|
| Topics, VAPID config, subscription schema (endpoint allow-list), store, send, messages | `app/lib/push/*` |
| Opt-in card on `/profile` (renders nothing while push is off) | `app/components/pwa/PushSettings.tsx`, `app/lib/push/client.ts` |
| Member and admin actions | `app/actions/push.ts` |
| `push` and `notificationclick` handlers (a tap only opens a path of this site) | `public/sw.js` |
| Back office page | `app/admin/notifications/` |

- **Setup:** `npx web-push generate-vapid-keys`, then `NEXT_PUBLIC_VAPID_PUBLIC_KEY` and `VAPID_PRIVATE_KEY` in
  Dokploy (the public key also as a build argument) and redeploy: the public key is inlined at build time. Never commit the keys.
- **Sends run after the response** (`after()`): saving a poll or a trace never waits for, or fails because of, a push.
- **Endpoint allow-list:** the server POSTs to each subscription's endpoint, so only the browsers' push services
  are accepted (FCM, Mozilla, Apple, Windows). Anything else is refused at save time.
- **A subscription belongs to one VAPID key and one site address.** Changing the key pair, or moving the site to
  another address, cuts every device: each member turns notifications on again on `/profile` (in December 2026 the
  move from `blanmont.vercel.app` to `blanmont.nicode.eu` did both). Each device is stored with the key it used
  (`vapidKey`). When the push service refuses the key (401, 403, or Apple's 400 `VapidPkHashMismatch`), the device
  is deleted if it used another key or an unknown one, and kept if it used the current one, because then the
  server's own keys are wrong.
- **Failures** are logged with the push service's host, status and message (`[push] …`), and their status shows in
  the history of `/admin/notifications`.
- **iPhone / iPad:** Safari tabs have no push; the member installs the app first (the card says so).
- **Android Chrome and desktop** work in a normal tab once the PWA flag is on.
- One notification per topic is shown at a time (`tag`), so a burst of imported traces does not stack.
- **Opt-out topics:** a topic added later (`since` in `app/lib/push/topics.ts`) is on for every device saved before it existed, until the member saves their choice again (`effectiveTopics`).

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
