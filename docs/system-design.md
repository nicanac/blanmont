# System Design — Club de Blanmont platform

> Codename **Sidereal Satellite** · repo `nicanac/blanmont` · version `0.29.1` · written 2026-11-25
>
> Audience: any engineer who needs the whole picture before changing the system.
> This is the **as-built** design, derived from the code. Where an older doc disagrees, the code wins and the gap is listed in §12.
> Related: [architecture.md](architecture.md) (conventions), [database.md](database.md) (node schemas), [admin-guide.md](admin-guide.md) (roles, FR), [validation.md](validation.md) (Zod), [DESIGN.md](../DESIGN.md) (visual system).

---

## 1. Context

The platform is the digital hub of the **CC Saint-Martin Blanmont** road-cycling club (Wallonia, Belgium). It replaces a static site plus Notion with one Next.js app that runs the club's weekly rituals: pick Saturday's route, poll who rides at the weekend, publish the calendar, count attendance ("Carré Vert"), and sell club kit.

| Item | Value |
|---|---|
| Live URL | `https://blanmont.nicode.eu` (Dokploy VPS standalone replica) · `https://blanmont.vercel.app` (legacy Vercel) · `cyclo-blanmont.be` DNS cut-over pending |
| Hosting | Self-hosted Dokploy (Next.js standalone `Dockerfile`, port 3000, health `/api/health`) + VPS crontab for the 6 scheduled jobs (`nicode-ci` releases & deploys on `master` push); Vercel kept as fallback (`vercel.json`, `cdg1`, crons moved off Vercel) |
| Data | Firebase Realtime Database, `europe-west1` |
| Team | 1 developer, a handful of club admins |
| UI language | French only; code/commits in English |

---

## 2. Requirements

### 2.1 Functional

| # | Capability | Main routes |
|---|---|---|
| F1 | Route catalogue ("Parcours"): filter, map, elevation profile, GPX download, ratings | `/traces`, `/traces/[id]` |
| F2 | Route import from GPX / Strava / Komoot metadata | `/admin/add-trace`, `/api/admin/parse-gpx`, `/api/admin/fetch-metadata` |
| F3 | Saturday route vote (`Draft → Voting → Closed`) | `/saturday-ride`, `app/actions/rides.ts` |
| F4 | Weekend attendance poll (day, speed group, custom QCM), WhatsApp summary | `/sondage`, `/admin/sondages`, cron `create-weekend-poll` |
| F5 | Club calendar, PDF import, iCal feed, ride weather | `/calendrier`, `/admin/events/import`, `/admin/events/prefill`, `/api/calendar/*.ics` |
| F6 | Carré Vert attendance + annual leaderboard | `/leaderboard`, `/admin/carre-vert`, `/admin/pointage-express` |
| F7 | Members directory, profiles, roles, password reset, account activation | `/members`, `/profile`, `/admin/members` |
| F8 | Club kit shop + orders | `/equipements` (`/api/equipements`), `/checkout`, `/admin/commandes` |
| F9 | Blog, photo galleries, homepage hero | `/blog`, `/galerie`, `/admin/blog`, `/admin/galerie`, `/admin/hero` |
| F10 | Prospects / trial rides ("Rejoindre") | `/rejoindre`, `/api/rejoindre`, `/admin/prospects`, `/admin/sorties-essai` |
| F11 | Activity logging + admin review, statistics | `/api/logs`, `/admin/logs`, `/admin/statistics` |
| F12 | Site version badge (footer) + changelog page, both read from `CHANGELOG.md` bundled as text at build time (`turbopack.rules`, `app/lib/changelog-source.ts`) | `/nouveautes` |

### 2.2 Non-functional

| Concern | Target / assumption |
|---|---|
| Users | ~100–200 members, ~5 admins. Peak = Friday evening / Saturday morning (vote + poll + GPX download) |
| Load | < 2 req/s at peak, ~1–3 k page views/week. Data set fits in memory (MBs, not GBs) |
| Latency | Mobile-first, "< 3 taps" to GPX/vote; cached reads ≤ 60 s stale; optimistic UI on votes |
| Availability | Best effort (club tool). Loss of the site on a Saturday morning is the only painful outage |
| Cost | Free / hobby tiers: Vercel, Firebase Spark/Blaze-low, Cloudinary free, Open-Meteo free |
| Security | Member PII (email, phone), orders. No payments in-app. Admin perimeter must hold |
| Privacy | GDPR: anonymised IPs in logs, consent banner (`app/lib/consent`), `/confidentialite` |
| Maintainability | One developer → conventions in `AGENTS.md`, Graft index, ~123 test files |

### 2.3 Constraints

- Stack fixed: Next.js 16 App Router, React 19, TS strict, Tailwind v4, Firebase RTDB.
- Visual system "La Feuille de Blanmont — Carte IGN" is non-negotiable (`DESIGN.md`).
- Zero GitHub Actions; releases via `nicode-ci` (Variant C), deploy via Vercel.

---

## 3. High-level architecture

```
                        ┌──────────────────────── Browser (mobile-first, FR) ───────────────────────┐
                        │ RSC HTML + client islands: Leaflet map, Chart.js, GSAP sheet motion,      │
                        │ AuthContext (mirrors session), Firebase Web SDK (few direct reads)        │
                        └───────────────┬───────────────────────────────────┬──────────────────────┘
                                        │ HTTPS, cookie ccb_session          │ webcal:// / .ics
                                        ▼                                   ▼
┌──────────────────────────────────────── Vercel ─────────────────────────────────────────────────────┐
│  proxy.ts (Node) ── HMAC verify ccb_session + RBAC matrix ── /admin/* (redirect), /api/admin/* (401/403)│
│                                                                                                        │
│  Next.js Node runtime                                                                                  │
│  ├─ Server Components (pages)  ──► app/lib/firebase/*  (unstable_cache 60 s, tags)                     │
│  ├─ Server Actions  app/actions/*.ts, app/actions.ts  (writes + revalidatePath)                        │
│  ├─ Route Handlers  app/api/**     (admin CRUD, uploads, ics, logs, crons)                             │
│  └─ Domain libs     carreVert · sondage-automation · calendar-ics · weather · strava · validation(Zod) │
│                                                                                                        │
│  Vercel Cron: 04:00 sync-elevation · Mon 06:00 create-weekend-poll (UTC)                               │
└───────┬──────────────┬───────────────┬───────────────┬───────────────┬───────────────┬────────────────┘
        │ Admin SDK    │ Auth (email/pw)│ upload        │               │ forecast      │ OAuth/API
        ▼              ▼                ▼               ▼               ▼               ▼
  Firebase RTDB   Firebase Auth     Cloudinary                      Open-Meteo      Strava / Komoot
  (europe-west1)  (+ Storage rules) (images)                        (weather)       (route import)
                                                                        Sentry (errors, 10 % traces)
```

### 3.1 Layers and responsibilities

| Layer | Location | Responsibility |
|---|---|---|
| Perimeter guard | `proxy.ts`, `app/lib/auth/admin-access.ts`, `app/constants/admin-sections.ts` | Verify signed cookie (Web Crypto), then admin / owner / section access from the RBAC matrix (docs/admin-rbac.md) |
| Pages | `app/**/page.tsx` (58 pages) | Server-render data, pass to client views |
| Writes | `app/actions/{auth,events,members,polls,rides,traces}.ts`, `app/actions.ts` | Validate (Zod) → Admin SDK write → `revalidatePath` |
| HTTP API | `app/api/**/route.ts` (28 handlers) | Admin CRUD, file parsing, uploads, feeds, telemetry, crons |
| Data access | `app/lib/firebase/*` | One module per RTDB node; `rtdbService.ts` isomorphic reader (Admin SDK on server, Web SDK in browser); mock mode when no keys |
| Domain | `app/lib/*` | Pure-ish business rules (Carré Vert scoring, poll automation, ICS, weather) |
| UI system | `app/components/carte/*`, `app/globals.css` | Carte IGN tokens, `SheetHeader`, motion |

---

## 4. Data model (Firebase RTDB)

Single JSON tree; every collection is a top-level node keyed by a string id (`trace_…`, `member_…`, push ids). Full JSON samples live in [database.md](database.md).

| Node | Key | Purpose | Written by |
|---|---|---|---|
| `traces` | `trace_<id>` | Routes: distance, elevation, surface, direction, Komoot/GPX URLs | admin |
| `members` | `member_<id>` | Profile, `role[]`, `authUid`, Strava id | admin, member (own profile) |
| `calendar-events` | `event_<id>` | Season calendar (`isoDate`, departure, distances, group, `gpxUrl`, `traceId` = catalog trace the ride follows, #255; `traceLabel` + `extraTraces` = one trace per group or distance, `app/lib/ride-traces.ts`) | admin, PDF import, past-season import |
| `attendance` | `<eventId>/members/<memberId>` | Carré Vert presence + group (V/J/B/R); `pollPrefill` = members the weekend poll pre-checked (`app/lib/poll-attendance.ts`) | admin, pointage-express |
| `leaderboard` | `entry_<id>` | Aggregated `totalRides`, `dates[]` | `/api/admin/attendance`, past-season import |
| `saturday-rides` | `ride_<id>` | Candidate traces, status, selected trace | admin |
| `votes` | `vote_<id>` | (ride, member, trace) | member |
| `weekend-polls` | poll id | Weekly poll definition, status `active/closed`, custom questions | cron, admin |
| `weekend-poll-responses` | per poll | Day, speed group, answers, notes | member |
| `feedback` | `feedback_<id>` | Route rating 1–5 + comment | member |
| `event-reviews` | `<eventId>/…` | Reviews per calendar event | member |
| `ride-kudos` | `<eventId>/<voterId>` | « Coureur du jour » votes: one per rider and ride (`app/lib/ride-kudos.ts`) | member (server action) |
| `brevet` | `<memberId>` | Progress in « Le Brevet », the onboarding of members and officers ([brevet.md](brevet.md)) | member (own record, `/api/brevet/progress`) |
| `blog` | push id | Markdown articles, slug, cover | admin |
| `galleries` | album slug | Google Photos albums, cover, images | admin |
| `equipment` | code | Gobik kit catalogue, price, availability | admin |
| `equipment-orders` | `order_<ts>_<rand>` | Orders; price recomputed server-side; status `pending→confirmed→delivered/cancelled` | server action only |
| `trial-requests` | id | Prospect sign-ups and trial-ride follow-up | public form → admin |
| `hero-settings` | singleton | Homepage hero config | admin |
| `activity-logs` | `<YYYY-MM>/<id>` | Telemetry, anonymised IP, review flags; month-sharded for pruning | `/api/logs` |

```
members ──1:n── votes ──n:1── saturday-rides ──n:m (candidateTraceIds)── traces ──1:n── feedback
members ──1:n── weekend-poll-responses ──n:1── weekend-polls ──(date)── calendar-events
calendar-events ──1:1── attendance ──(aggregated by carreVert.ts)──► leaderboard
equipment ──n:m (items[])── equipment-orders
```

**Modelling choices**
- Denormalised names (`memberName`, `equipmentName`) in child records → cheap reads, accepted drift on rename.
- Relations are id strings, no referential integrity; deletes do not cascade.
- Month sharding only on `activity-logs` (the only node that grows unbounded).

---

## 5. Interfaces

### 5.1 Server Actions (primary write path)

| Module | Examples |
|---|---|
| `actions/auth.ts` | `loginAction`, `logoutAction`, `getCurrentSessionUserAction`, `requestAccountActivationAction` |
| `actions/rides.ts` | create ride, cast vote, close vote |
| `actions/polls.ts` | answer poll, admin poll CRUD |
| `actions/events.ts` | calendar CRUD, PDF import commit |
| `actions/members.ts`, `actions/traces.ts` | profile / trace mutations |
| `app/actions.ts` | legacy grab-bag (feedback, `submitEquipmentOrderAction`, …) |

### 5.2 Route handlers

| Path | Method | Auth | Notes |
|---|---|---|---|
| `/api/admin/**` | CRUD | proxy **+** `verifySectionRequest` (`verifyOwnerRequest` for feedback-settings) | members, events, blog, equipment, attendance, hero, galerie, CSV import, GPX parse, metadata fetch |
| `/api/admin/events/trace-links` | GET | section `events` | Catalog traces with a link + upcoming rides, for the trace pickers (#255). A ride is linked with `PUT /api/admin/events/[id]` `{ traceId }`: the server copies the trace's link (GPX file, else map) into `gpxUrl`; `''` unlinks; a `gpxUrl` typed by hand (event create/edit, PDF import) links the ride to the catalog trace of the same course, or to a new public catalog trace made from the link (#263, `app/lib/event-trace-catalog.ts`); when the catalogue cannot be written the ride keeps its link without `traceId` |
| `/api/admin/events/trace-catalog` | POST | section `events` | Backfill (#263): links each ride that has a trace link and no `traceId` to its catalog trace, creating one per new course. Works ~8 s per call and answers `{ linked, created, failed, remaining }`; the /admin/traces button calls it again while rides remain. Safe to repeat |
| `/api/admin/planner/stops` | POST | section `traces` | Water, food and coffee stops within 350 m of a `{ polyline }`, read from OpenStreetMap (Overpass; `OVERPASS_URLS` overrides the servers). Answers `{ stops }`, 503 when no server answers |
| `/api/brevet/comite` | POST / GET / PATCH / DELETE | officer of the page (POST), then a signed pass | Opens, shows, plays and closes the invented club of a back-office practice, in the server's memory ([brevet.md](brevet.md)) |
| `/api/upload` | POST | session | Cloudinary upload |
| `/api/logs` | POST / GET / PATCH / DELETE | POST open (session optional), others admin | telemetry ingestion, review, pruning |
| `/api/rejoindre` | POST | public | trial request (Zod-validated) |
| `/api/equipements` | GET | public | catalogue |
| `/api/traces/[id]` | GET / PATCH / DELETE | GET public, writes admin (`verifyAdminRequest`) | route data |
| `/api/trace/[eventId]` | GET | member (guests → `/login`) | Calendar ride trace: Garmin course as a GPX file, other sources redirected. `?t=<n>` = the ride's n-th trace when it has one per group or distance (0 = main) |
| `/api/admin/attendance` | GET / POST | section `pointage-express` | Ticks (`add` / `remove`), and the weekend poll pre-check: `prefill-poll` ticks the respondents of the ride's day (automatic once per ride when the page opens today's or an upcoming ride, or the « Cocher les répondants » button), `undo-prefill` unticks them. `end-event` mails the admins and road captains the list to check (« Terminer la sortie »; `force` resends; 409 if already sent, 503 without SMTP). A tick with `source: 'tag'` (scanned NFC tag or QR code) must carry `tagSig`, the HMAC of the member id (`POINTAGE_TAG_SECRET`): 403 if wrong, 503 if the key is unset |
| `/api/calendar/ics`, `/api/calendar/subscribe.ics` | GET | public | iCalendar feed |
| `/api/auth/strava/callback` | GET | OAuth | Strava link |
| `/api/cron/create-weekend-poll` | GET/POST | `CRON_SECRET` if set | weekly poll |
| `/api/cron/event-end-mail` | GET/POST | `CRON_SECRET` | evening: mails the admins and road captains the Carré Vert of each ride of the day to check (`docs/database.md` §3.4, SMTP env vars in §2) |
| `/api/cron/ride-review-push` | GET/POST | `CRON_SECRET` | the day after a ride: pushes « Comment était le parcours ? » (topic `avis`) to its riders with a trace left to review, once per ride and member, kept on the phone until the closing weekday of `/ride-review-settings` (`docs/pwa.md` « Notifications », `docs/database.md` `/ride-review-push`) |
| `/api/cron/sync-elevation` | GET | `CRON_SECRET` if set | **still targets Notion** (see §12) |

---

## 6. Key flows

### 6.1 Login and session
```
Browser ─loginAction(email,pw)─► Server Action
   Zod validate ─► Firebase Auth signInWithEmailAndPassword (Web SDK, server side)
   ─► find /members where email matches (sync authUid if missing) ─► reject if no member
   ─► role[] + ADMIN_EMAILS ─► isAdmin
   ─► signSessionToken (HMAC-SHA256, 14 d) ─► Set-Cookie ccb_session (HttpOnly, Secure, Lax)
Later requests: proxy.ts verifies the HMAC and the section access; route handlers and actions re-verify (defence in depth).
```
Role changes take effect at next login (token carries `isAdmin`).

### 6.2 Weekly cycle
```
Mon 06:00 UTC  cron create-weekend-poll ─► find Saturday sortie in calendar-events
               ─► close previous polls ─► create weekend-polls (distance options from event)
Mon–Fri        members answer /sondage · admin opens Saturday vote (saturday-rides: Voting)
Fri            admin closes vote ─► selectedTraceId ─► WhatsApp summary export
Sat/Sun        ride ─► pointage-express: poll respondents of the day start ticked (prefill-poll),
               captain unticks no-shows, ticks the others (QR / taps) ─► attendance/{eventId}
               ─► ranking computed from attendance at each read (carreVert.ts)
```

### 6.3 Carré Vert scoring (`app/lib/carreVert.ts`)
- Weekend (Sat and/or Sun) = max **1** point; each weekday ride = **+1**.
- Fidelity = member carrés / possible carrés to date × 100.
- One input: the check-ins made on the website (`attendance`); the leaderboard is derived.

### 6.4 Equipment order
Client cart ─► `submitEquipmentOrderAction` ─► prices/availability **re-read from `/equipment`** server-side ─► `equipment-orders` (Admin SDK only) ─► `/admin/commandes` status workflow + CSV export. No payment processing.

### 6.5 Calendar PDF import
Upload PDF ─► server parse (`pdf-parse`) ─► editable preview table ─► commit batch to `calendar-events`. Two-step to keep admins in control of OCR-ish errors.

---

## 7. Caching and freshness

| Mechanism | Where | Behaviour |
|---|---|---|
| `unstable_cache` | 14 readers in `app/lib/firebase/*` | 60 s stale-while-revalidate, tagged (`traces`, …) |
| `revalidatePath` | every Server Action / admin route after a write | Immediate purge of affected pages |
| `force-dynamic` | crons, feeds | Never cached |
| Client optimistic UI | votes, poll answers | Instant feedback, server reconciles |

Reads fetch **whole nodes** (`ref('x').once('value')`) and filter in memory. Fine at club scale, cheap thanks to the 60 s cache.

---

## 8. Security model

| Control | Implementation |
|---|---|
| Authentication | Firebase Auth (email/password, reset e-mails); member record required |
| Session | Stateless HMAC-SHA256 token, 14 days, `HttpOnly; Secure; SameSite=Lax` |
| Authorisation | `role[]` ∈ {Admin, President, WebMaster} or `ADMIN_EMAILS` → `isAdmin` |
| Perimeter | `proxy.ts` on `/admin/*`, `/api/admin/*` + a section/admin/owner guard in each admin action and handler (docs/admin-rbac.md) |
| DB access | Server uses Admin SDK (bypasses rules); browser Web SDK governed by RTDB rules |
| Storage | `storage.rules`: images only, 5 MB members / 10 MB blog, owner-or-admin writes |
| Input | Zod schemas (`app/lib/validation*`), `sanitizeHtml.ts` for rich text |
| Practice | « Le Brevet du comité »: signed 3 h pass, only in the tab that shows it, an invented database under the real pages; a write that would reach the real one is refused ([brevet.md](brevet.md)) |
| Privacy | IP anonymiser, consent module, month-sharded logs with pruning |
| Monitoring | Sentry client/server/edge, 10 % trace sampling in prod |

---

## 9. Scale and reliability

**Load estimate.** 200 members × ~10 page views/week ≈ 2 k views/week; peak bursts ≈ 30 concurrent users Saturday 07:00–09:00. With 60 s caching, RTDB sees a few reads per minute per node — orders of magnitude under RTDB limits (200 k concurrent connections, 1 k writes/s).

**Where it breaks first (in order):**
1. Whole-node reads on `activity-logs` and `attendance` as years accumulate → payload size, not QPS.
2. Function cold starts on Vercel Hobby at the Saturday peak (perceived latency, not failure).

**Failure modes**

| Failure | Impact | Mitigation today | Gap |
|---|---|---|---|
| Firebase outage | Site read-only/empty | Mock mode only in dev | No static fallback |
| Cloudinary down | Missing images | — | acceptable |
| Open-Meteo down | No weather badge | Badge degrades | — |
| Bad admin write | Data loss | `scripts/backup-db.ts` (manual) | No scheduled backup |

**Observability.** Errors in the journal (`/admin/logs`, category « Technique »: error pages, uncaught browser errors, error messages shown to a member, server errors; `app/lib/logging/{report-error,technical-log}.ts`), and in Sentry once it has a DSN. `activity-logs` for behaviour, Vercel logs for crons. No alert on cron failure.

---

## 10. Trade-offs

| Decision | Chosen | Alternative | Why | Cost accepted |
|---|---|---|---|---|
| Database | Firebase RTDB | Postgres (nicode starter), Firestore | Already migrated from Notion, free tier, realtime, zero ops | No joins/constraints, whole-node reads, schema lives in code |
| Writes | Server Actions + Admin SDK | Client SDK + rules | Validation and secrets stay server-side; rules stay simple | Every write is a function invocation |
| Session | Custom HMAC cookie | Firebase ID tokens / session cookies, Auth.js | Edge-verifiable without Firebase in middleware bundle | Own crypto code; role change needs re-login; no server-side revocation |
| Hosting | Vercel | nicode VPS (Dokploy) | Edge middleware, cron for free | Vendor features (cron, `unstable_cache`) tie code to Vercel |
| Attendance source | App-only (since December 2026) | Google Sheet + live toggles | One writer: nothing erases a tick overnight | Every presence must be ticked on the website |
| Media | Cloudinary | Firebase Storage only | Transformations, free CDN | Third vendor |
| Caching | 60 s tagged cache | Realtime listeners everywhere | Cheap, SSR-friendly | Up to 60 s staleness outside revalidated paths |

---

## 11. What to revisit as it grows

| Trigger | Change |
|---|---|
| > 1 season of logs / attendance | Query by key range (`orderByKey().startAt`) instead of whole-node reads; archive past seasons |
| Second developer or more admins | Version RTDB security rules in repo (`database.rules.json`) and deploy them with `firebase deploy` |
| Payments in the shop | Move orders to a provider (Stripe/Mollie) with webhooks; never trust client totals (already true) |
| More automation | Cron health table + Sentry cron monitors |
| Leaving Vercel | Replace Vercel Cron with VPS cron/`nicode-ci`, `unstable_cache` with `use cache` / Redis |
| Relational reporting needs | Mirror RTDB to Postgres for statistics; keep RTDB for live data |

---

## 12. Known issues and doc drift (2026-11-25)

Ranked by risk. Status is tracked here; update the line when the fix lands.

| # | Issue | Status |
|---|---|---|
| 1 | Crons checked `CRON_SECRET` only if set | Fix in [nicanac/blanmont#188](https://github.com/nicanac/blanmont/pull/188): shared `verifyCronRequest`, fails closed in production |
| 2 | Session secret fell back to `FIREBASE_SERVICE_ACCOUNT_KEY`, then to a committed string | Fix in #188: `SESSION_SECRET` (≥ 32 chars) required in production |
| 3 | RTDB rules not in the repo | Fix in #188: `database.rules.json` = live rules (deny all client access) |
| 4 | `/api/cron/sync-elevation` wrote to the legacy Notion DB | Fix in #188: ported to Firebase `/traces` |
| 5 | Admin e-mail allow-list hard-coded (incl. a personal address) | Fix in #188: `ADMIN_EMAILS` env; client uses the session's `isAdmin` |
| 6 | Google Sheet URL hard-coded | Closed: the sheet sync was removed in December 2026 |
| 7 | No scheduled RTDB backup | Fix in #188: daily `/api/cron/backup-db` → Storage `backups/`, 30 days |
| 8 | Doc drift in `architecture.md` (Notion data layer, old branch convention) and `database.md` (`AdminGuard` as perimeter) | Fixed in this PR |
| 9 | Some server-side helpers went through the Web SDK (`getFirebaseDatabase`); under the live deny-all rules those writes are rejected | Traces fixed in #254: every write in `app/lib/firebase/traces.ts` (create, update, delete, map preview; used by the GPX / Strava import, `/api/admin/add-trace` and `PATCH /api/traces/[id]`) goes through `rtdbService` (Admin SDK on the server). Open: check the remaining modules |

Until #188 is merged and its four env vars are set on Vercel, rows 1–7 describe production as it runs today.

---

## 13. Glossary (FR → EN)

| FR | Meaning |
|---|---|
| Parcours / Trace | Cycling route |
| Sortie (du samedi) | Group ride (Saturday) |
| Sondage du weekend | Weekend attendance poll |
| Carré Vert | Attendance point; annual fidelity challenge |
| Pointage express | QR- and NFC-based quick attendance check-in (signed tag link; Web NFC scan on Chrome Android) |
| Équipements | Club kit (Gobik) |
| Rejoindre / sortie d'essai | Join the club / trial ride |
| Groupe A/B/C/VTT; V/J/B/R | Speed groups; attendance colour groups |
