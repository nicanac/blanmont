# 🗄️ Database Architecture & Wiring Guide

> **Blanmont Cycling Club (`blanmont`)**  
> Complete documentation of the database layer, architecture, data schemas, access methods, caching strategies, and operational workflows.

---

## 1. 🏗️ High-Level Architecture Overview

The Blanmont web application operates on a **modern hybrid cloud architecture** centered around **Firebase Realtime Database (RTDB)** as the single source of truth for dynamic application data.

```
┌────────────────────────────────────────────────────────────────────────────────────────┐
│                                    NEXT.JS APPLICATION                                 │
├─────────────────────────────────────────┬──────────────────────────────────────────────┤
│               SERVER SIDE               │                  CLIENT SIDE                 │
│  (Server Components, Actions, Routes)   │              (React Components)              │
│                                         │                                              │
│         Firebase Admin SDK              │             Firebase Client SDK              │
│      (app/lib/firebase/admin.ts)        │         (app/lib/firebase/client.ts)         │
│   Uses FIREBASE_SERVICE_ACCOUNT_KEY     │         Uses NEXT_PUBLIC_FIREBASE_*          │
│       • Full read/write privileges      │        • Public read / Authenticated writes  │
│       • Bypasses security rules         │        • Governed by RTDB rules              │
│       • Admin Auth & Custom Claims      │        • Firebase Auth Client (login/state)  │
└────────────────────┬────────────────────┴───────────────────────┬──────────────────────┘
                     │                                            │
                     ▼                                            ▼
┌────────────────────────────────────────────────────────────────────────────────────────┐
│                       FIREBASE REALTIME DATABASE (europe-west1)                        │
│             https://blanmont-c11e3-default-rtdb.europe-west1.firebasedatabase.app      │
│                                                                                        │
│   ├── /traces            (Parcours & GPX routes)                                       │
│   ├── /members           (Club members, roles & profiles)                              │
│   ├── /calendar-events   (Annual ride calendar & events)                               │
│   ├── /attendance        (Carré Vert presence per event & group)                       │
│   ├── /saturday-rides    (Weekly Saturday ride proposals & status)                     │
│   ├── /votes             (Member votes on Saturday ride traces)                        │
│   ├── /blog              (Club news, articles & announcements)                         │
│   ├── /equipment         (Gobik club apparel catalogue)                                │
│   ├── /feedback          (Trace reviews and ratings)                                   │
│   ├── /messages          (Private messages, one thread per pair, docs/messaging.md)    │
│   ├── /inbox             (Each member's conversations and unread counts)               │
│   ├── /contact-requests  (Public /contact inquiries & back-office inbox status)        │
│   ├── /affiliation-requests (Yearly bulletins from /affiliation, docs/affiliation.md)   │
│   ├── /leaderboard       (Member participation statistics & dates)                     │
│   ├── /galleries         (Photo albums, Google Photos archives & image collections)    │
│   └── /admin-dashboard-layouts (Each admin's Quartier Général layout, Admin SDK only) │
└────────────────────────────────────────┬───────────────────────────────────────────────┘
                                         │
                 ┌───────────────────────┴───────────────────────┐
                 ▼                                               ▼
┌─────────────────────────────────┐             ┌─────────────────────────────────┐
│       CLOUDINARY STORAGE        │             │        NOTION FALLBACK          │
│  • Member avatar uploads        │             │  • Historical data source       │
│  • Blog cover pictures          │             │  • Fallback in mock mode        │
│  • Route & equipment media      │             │  • Optional legacy sync         │
└─────────────────────────────────┘             └─────────────────────────────────┘
```

---

## 2. 🔑 Environment Variables & Configuration

All database and cloud connections are configured via `.env.local`:

| Variable | Purpose | Scope |
|---|---|---|
| `FIREBASE_SERVICE_ACCOUNT_KEY` | Full JSON string of Google Service Account credentials for Admin SDK (includes `private_key`, `client_email`, etc.) | **Server Only** |
| `NEXT_PUBLIC_FIREBASE_API_KEY` | Firebase Web API Key for Client SDK authentication | **Public / Client** |
| `NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN` | Firebase Auth Domain (e.g. `blanmont-c11e3.firebaseapp.com`) | **Public / Client** |
| `NEXT_PUBLIC_FIREBASE_DATABASE_URL` | RTDB instance URL (`https://blanmont-c11e3-default-rtdb.europe-west1.firebasedatabase.app`) | **Public / Client** |
| `NEXT_PUBLIC_FIREBASE_PROJECT_ID` | GCP / Firebase Project ID (`blanmont-c11e3`) | **Public / Client** |
| `NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET`| Firebase Cloud Storage bucket (`blanmont-c11e3.firebasestorage.app`) | **Public / Client** |
| `NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID` | Cloud Messaging Sender ID | **Public / Client** |
| `NEXT_PUBLIC_FIREBASE_APP_ID` | Firebase Web Application ID | **Public / Client** |
| `CLOUDINARY_CLOUD_NAME` / `_API_KEY` / `_API_SECRET` | Credentials for high-resolution image uploads | **Server Only** |
| `NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME` | Cloudinary cloud identifier | **Public / Client** |
| `NOTION_TOKEN` / `NOTION_*_DB_ID` | Notion API access token and database UUIDs (used for migration & legacy fallback) | **Server Only** |
| `STRAVA_CLIENT_ID` / `STRAVA_CLIENT_SECRET` | Strava OAuth credentials for syncing club rides | **Server Only** |
| `SESSION_SECRET` | HMAC key for the `ccb_session` cookie, at least 32 random characters. **Required in production**: without it logins are refused and no session verifies. Rotating it logs everyone out. | **Server Only** |
| `POINTAGE_TAG_SECRET` | HMAC-SHA256 key (at least 32 random characters, e.g. `openssl rand -base64 48`) that signs each member's pointage link (NFC tag and QR code of the pass, `app/lib/pointage-tag-server.ts`). Without it nothing is signed and `/api/admin/attendance` refuses every tick sent with `source: 'tag'` (503); manual ticks and older unsigned QR links still work. Rotating it invalidates every tag already written. | **Server Only** |
| `CRON_SECRET` | Bearer token Vercel Cron sends to `/api/cron/*`, at least 16 characters. **Required in production**: crons return 503 without it. | **Server Only** |
| `ADMIN_EMAILS` | Comma-separated e-mails granted admin regardless of their DB role (case-insensitive). Empty means roles only. | **Server Only** |
| `SMTP_HOST`, `MAIL_FROM` | Outgoing e-mail over SMTP (`app/lib/mail/send.ts`, nodemailer): the server to talk to (a relay on the club's VPS, a mailbox, a transactional service) and the sender (`Club <no-reply@example.org>`). **Both are needed**: while one is missing nothing is sent, `/api/cron/event-end-mail` answers 503 and Firebase sends the password emails. Setting them turns on both the end-of-ride emails and the site's own password email (`app/lib/auth/site-password-email.ts`). Both use the layout of `app/lib/mail/email-sheet.ts`. Values for production and the whole mail system: [emails.md](emails.md). | **Server Only** |
| `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASS`, `MAIL_REPLY_TO` | Optional SMTP settings: port (default 587), `SMTP_SECURE=true` for TLS from the first byte (port 465; otherwise STARTTLS is used when the server offers it), login (both user and password, or neither), and a reply-to address, which is also the visible "To" of each message (members are in Bcc; a password email goes to its member only): set it to a real mailbox whenever `MAIL_FROM` is a no-reply address, otherwise every send bounces once. Never commit them | **Server Only** |
| `SMTP_BACKUP_HOST`, `_PORT`, `_SECURE`, `_USER`, `_PASS` | Optional second mail service, same meaning as the `SMTP_*` ones and same `MAIL_FROM`. It sends what the first one refuses or does not answer ([emails.md](emails.md)). Ignored while `SMTP_HOST` is missing | **Server Only** |
| `MAIL_DAILY_LIMIT` | Optional: messages a day the first mail service allows (default 100), for the count on the dashboard | **Server Only** |
| `GITHUB_FEEDBACK_TOKEN` | GitHub token (fine-grained, `Issues` + `Contents` write on the target repo) used by the in-app feedback tool | **Server Only** |
| `GITHUB_FEEDBACK_REPO` | `owner/repo` receiving feedback issues and screenshots (default `nicanac/blanmont`, **public**) | **Server Only** |
| `NEXT_PUBLIC_VAPID_PUBLIC_KEY` | Web push public key (`npx web-push generate-vapid-keys`), also read by the browser; push stays off while it or the private key is missing | **Public / Client** |
| `VAPID_PRIVATE_KEY` | Web push private key, pair of the public one. Rotating the pair silently cuts every subscribed device (they must opt in again) | **Server Only** |
| `VAPID_SUBJECT` | Optional contact for the push services (`mailto:` or https URL); default: the site URL | **Server Only** |
| `GARMIN_API_TOKEN` | Read token of the club's garmin-api cache (`garmin-api.nicode.eu`, minted with `scripts/ops.sh token create blanmont` in `nicanac/garmin-api`; copy in Vaultwarden item `blanmont garmin-api read token`). `/annee/[year]` uses it to draw, for a ride with no catalog trace, the club part of a member's own Garmin ride that day (`app/lib/garmin-ride-tracks.ts`). Unset or unreachable: those rides are told without a course | **Server Only** |
| `GARMIN_API_URL` | Optional base URL of garmin-api; default `https://garmin-api.nicode.eu` | **Server Only** |
| `NEXT_PUBLIC_FEEDBACK_ENABLED` | Set to `false` to disable the feedback tool globally, whatever the admin switch says | **Public / Client** |

---

## 3. 📂 Data Schemas & RTDB Node Tree

### 3.1. `/traces` — Cycling Routes (Parcours)
Stores all club routes, GPS statistics, and GPX/Komoot metadata.
```json
{
  "trace_12338a3128914ee4b788916553028046": {
    "id": "trace_12338a3128914ee4b788916553028046",
    "name": "Boucle Méhaigne",
    "distance": 95,
    "elevation": 476,
    "direction": "← Ouest",
    "surface": "Road",
    "quality": 4,
    "rating": "⭐⭐⭐⭐",
    "mapUrl": "https://www.komoot.fr/tour/968833009",
    "gpxUrl": "https://...",
    "komootImageUrl": "https://...",
    "photoUrl": "/images/traces/mehaigne.jpg",
    "start": "Blanmont",
    "end": "Roux-Miroir",
    "description": "Belle sortie vallonnée avec passages bucoliques.",
    "isFavorite": false,
    "lastDone": "2024-06-05",
    "createdAt": "2022-11-02T12:21:00.000Z",
    "keyPoints": [
      { "id": "node/123456", "kind": "cafe", "name": "Taverne du Centre", "lat": 50.62585, "lon": 4.8107 }
    ],
    "lineEditedAt": "2026-12-22T10:00:00.000Z"
  }
}
```
- `keyPoints` (optional, 30 at most): stops set in the planner (`/admin/traces/planificateur`). `kind` is `eau`, `ravito`, `cafe` or `autre`; `id` is the OpenStreetMap object of a proposed stop, or a uuid. Their kilometre is never stored: it is read from the line. Shown on `/traces/[id]` and written as `<wpt>` in the GPX.
- `lineEditedAt` (optional): the line was redrawn in the planner, so `polyline` is the route. Enrichment and the GPX download stop reading the older GPX file or Garmin/Komoot link. A new GPX or link on the trace clears it.

### 3.2. `/members` — Club Members & Profiles
Contains all registered cyclos, their contact information, club roles, and linked Firebase Auth accounts.
```json
{
  "member_2cd9555c677980aaa529f4985fd6ebf7": {
    "id": "member_2cd9555c677980aaa529f4985fd6ebf7",
    "name": "Laurent Vanbelle",
    "email": "membre@exemple.be",
    "role": ["Member"],
    "bio": "Passionné de vélo de route et longues distances.",
    "phone": "+32 470 12 34 56",
    "photoUrl": "https://res.cloudinary.com/dizy3s5zh/image/upload/...",
    "authUid": "ZktaF5nP9hUDE5J23SRb42DMcqv1",
    "stravaId": "192380",
    "notionId": "2cd9555c-6779-80aa-a529-f4985fd6ebf7",
    "appDashboard": ["sondage", "depart", "calendrier", "carre-vert"],
    "createdAt": "2025-12-18T09:19:00.000Z"
  }
}
```
`tagEpoch` (optional integer): how many times the member's NFC badges were revoked, part of the tag signature; `badge` (optional `{ issuedAt, epoch }`): the last tag written for the current epoch. Written only by `app/lib/badge.ts` through the badge server actions. See [nfc-badges.md](nfc-badges.md).

`appDashboard`: the blocks of the member's phone-app home `/mon-tableau`, in order (ids from `app/lib/app-dashboard.ts`). Written only by `updateAppDashboardAction` for the session member (Admin SDK); absent means the default blocks. See [pwa.md](pwa.md) « Mon tableau ».

### 3.3. `/calendar-events` — Annual Event Calendar
Stores weekly scheduled rides and special events throughout the year.
```json
{
  "event_2d29555c677981068b31fca30da6374b": {
    "id": "event_2d29555c677981068b31fca30da6374b",
    "isoDate": "2026-03-08",
    "departure": "13h00",
    "location": "Club Blanmont",
    "address": "FECHERE",
    "distances": "80-110",
    "group": "",
    "remarks": "Ravitaillement prévu à mi-parcours",
    "alternative": "",
    "gpxUrl": "https://connect.garmin.com/modern/course/532374522",
    "traceId": "trace_dyle",
    "traceLabel": "110 km",
    "extraTraces": [
      { "label": "80 km", "gpxUrl": "https://connect.garmin.com/modern/course/532374999", "traceId": "trace_80" },
      { "label": "GR3", "gpxUrl": "https://www.strava.com/routes/123" }
    ],
    "notionId": "2d29555c-6779-8106-8b31-fca30da6374b",
    "createdAt": "2025-12-23T15:52:00.000Z"
  }
}
```
`gpxUrl` is the ride's trace link (members only on public pages, #252). `traceId` (optional, #255) is the `/traces` record the ride follows; when an admin sets it, the server copies that trace's link into `gpxUrl` (GPX file, else map page). A `gpxUrl` typed by hand removes `traceId`.

**Several traces per ride** (one per group or distance, like FFBC rides): `gpxUrl` / `traceId` stay the first (main) trace, so every single-trace reader keeps working; `traceLabel` names it ("GR1", "110 km") and `extraTraces` holds the others (`{ label?, gpxUrl, traceId? }`, at most 6 traces in all, labels ≤ 60 characters). Read them with `rideTraces()` and write them with `rideTraceFields()` (`app/lib/ride-traces.ts`). The event forms send the whole list as `traces` (`POST /api/admin/events`, `PUT /api/admin/events/[id]`): each row takes its catalog trace's link or joins the catalogue like a hand-typed `gpxUrl` (#263). `traceLabel` and `extraTraces` are written from `traces` only. Members download trace *n* at `/api/trace/<eventId>?t=<n>` (0 = main).

### 3.4. `/attendance` — Carré Vert Attendance & Groups
Tracks ride attendance per event and group allocation (V = Vert, J = Jaune, B = Bleu, R = Rouge).
```json
{
  "event_2d89555c67798102aff4c76cc1a45bd4": {
    "isoDate": "2026-07-05",
    "members": {
      "entry_1770390404487_13": {
        "memberId": "entry_1770390404487_13",
        "name": "Pascal Jacquemin",
        "group": "V",
        "markedAt": "2026-08-26T05:37:19.856Z"
      }
    },
    "pollPrefill": {
      "at": "2026-07-05T06:12:03.000Z",
      "by": "Capitaine de route",
      "memberIds": { "entry_1770390404487_13": true }
    }
  }
}
```
Keys of `members` are of two kinds: `/members` ids (Pointage Express, the NFC badge, the poll pre-check) and `/leaderboard` ids (`entry_…`, the admin Carré Vert page). The ranking, the home band, the statistics and the year page read them through `carreVertStandings` (`app/lib/carre-vert-attendance.ts`), which matches both kinds to the rider's `/leaderboard` entry; a member without an entry is ranked under the `/members` id. Code that compares them with a session or poll-answer id (who rode a ride: review request, review push, « Coureur du jour ») first re-keys the `/leaderboard` entries to the `/members` id of the same name with `withMemberIds` (`app/lib/ride-members.ts`).

`pollPrefill` (optional): members the weekend poll pre-checked in Pointage Express (`app/lib/poll-attendance.ts`). On the ride's day the page ticks the members who answered that they ride that day (any Saturday slot for a Saturday ride, the Sunday slot for a Sunday ride) through `POST /api/admin/attendance` `{ action: 'prefill-poll', onlyIfFirst: true }`, once per ride (the marker is claimed in a transaction, so two phones tick each member once). A member listed here is never ticked again by the poll: a no-show the captain unticked stays unticked. `{ action: 'undo-prefill', memberIds }` unticks members the poll ticked and drops them from the marker (the marker itself stays, so the automatic pre-check does not come back). Pre-checked ticks update `/leaderboard` like ticks by hand.

`endMail` (optional): `{ at, by, recipients }`, set once the end-of-event email went out (`app/lib/event-end-mail-server.ts`). It mails every admin (the app's `checkIsAdmin`: Président, Vice-Président, Admin / WebMaster, `ADMIN_EMAILS`) and every Capitaine de Route who has an address: the riders ticked (those the poll pre-checked are flagged) and the poll respondents not ticked, with links to Pointage Express and the Carré Vert page, asking them to check the list or correct it. Two triggers: the evening cron `/api/cron/event-end-mail` (18:00 UTC, every ride of the day in Brussels time that has a tick or a poll answer) and the « Terminer la sortie » button of Pointage Express (`POST /api/admin/attendance` `{ action: 'end-event', force? }`). The marker is claimed in a transaction before sending, so the two triggers send one email; a failed send releases it. `force` (« Renvoyer la liste ») sends again. The email only reads: it never ticks anyone.

### 3.5. `/saturday-rides` & `/votes` — Saturday Ride Voting System
Democratic voting mechanism for the upcoming weekend ride.
```json
// /saturday-rides/ride_2cd9555c677980a68fc7fa72667e5936
{
  "id": "ride_2cd9555c677980a68fc7fa72667e5936",
  "date": "2026-05-30",
  "status": "Voting",
  "candidateTraceIds": [
    "trace_fecacd0fbb1a49bf938f12db910f0d69",
    "trace_63395a9302e343ffbfc5e2629194d88f"
  ],
  "selectedTraceId": null,
  "createdAt": "2026-05-25T11:10:00.000Z"
}

// /votes/vote_2cd9555c67798104a0cff604ce636f3a
{
  "id": "vote_2cd9555c67798104a0cff604ce636f3a",
  "rideId": "ride_2cd9555c677980a68fc7fa72667e5936",
  "memberId": "member_2c59555c677980c9a95bc8ae763f6be3",
  "traceId": "trace_fecacd0fbb1a49bf938f12db910f0d69",
  "createdAt": "2026-05-26T08:15:00.000Z"
}
```

### 3.6. `/blog` — News & Articles
Club publications, technical gear guides, and ride reports.
```json
{
  "-OkdMWaZZ6Teznm7siy3": {
    "id": "-OkdMWaZZ6Teznm7siy3",
    "title": "Les nouveaux maillots sont là !",
    "slug": "les-nouveaux-maillots-sont-la",
    "excerpt": "Un grand merci à Fabian et Nicolas pour la gestion du projet et le redesign...",
    "content": "# Les nouveaux maillots sont là !\n\nC'est avec une grande fierté...",
    "coverImage": "https://res.cloudinary.com/dizy3s5zh/image/upload/...",
    "author": "Nicolas Bruyere",
    "authorAvatar": "/images/home-hero.jpg",
    "category": "Actualités",
    "publishedAt": "2026-02-04T15:55:59.124Z",
    "isPublished": true
  }
}
```

### 3.6b. `/equipment-orders` — Member Equipment Orders
Orders submitted from `/checkout` (server action `submitEquipmentOrderAction`, Admin SDK only). Price and availability are read server-side from `/equipment`; the client never sets them. Managed in `/admin/commandes` (status: `pending` → `confirmed` → `delivered` / `cancelled`, CSV export). Keep this node closed to client reads/writes in the RTDB rules. `imported: true` (here and on `/equipment-campaigns`) marks an order placed before the site and recreated from the club's files ([maillots.md](maillots.md), « Past orders »).
```json
"equipment-orders": {
  "order_1730000000000_ab12c": {
    "memberName": "Jean Dupont", "memberEmail": "jean@example.com", "memberPhone": "0470 00 00 00",
    "items": [{ "equipmentId": "maillot-1", "equipmentName": "Maillot été", "size": "M", "quantity": 1, "unitPrice": 79.5 }],
    "totalPrice": 79.5, "status": "pending", "notes": "", "createdAt": "2026-11-04T10:00:00.000Z"
  }
}
```

### 3.7. `/equipment` — Apparel Catalogue (Gobik)
Club cycling kit models, categories, and availability. An empty `imageUrl` shows the 2027 catalogue photo of the article's code ([maillots.md](maillots.md), « Article photos »).
```json
{
  "CoupeVent": {
    "id": "CoupeVent",
    "name": "Coupe vent",
    "category": "Veste",
    "description": "Gilet coupe-vent Plus 2.0 Homme. Code: CoupeVent",
    "gobikReference": "VEST PLUS 2.0 MEN CUSTOM",
    "imageUrl": "",
    "isAvailable": true,
    "createdAt": "2026-02-07T20:07:31.801Z"
  }
}
```

### 3.7b. `/equipment-purchases` and `/settings/stock-forecast` — Supplier Orders and Forecast
Orders the club placed with Gobik for its own stock, outside the group campaigns, and the settings of the forecast on `/admin/equipements/previsions` (section `equipements`, Admin SDK only). `status`: `ordered` (counted as incoming) → `received` (its units joined `/equipment/{id}/stock`). Rules: [maillots.md](maillots.md), « Stock forecast ».
```json
"equipment-purchases": {
  "purchase_2025-03-12_ab12cd34ef": {
    "orderedAt": "2025-03-12", "reference": "F-101", "status": "received", "receivedAt": "2025-04-30",
    "lines": [{ "equipmentId": "MaiCXPRO", "equipmentName": "Maillot CX PRO Unisex", "size": "M", "quantity": 5 }],
    "createdAt": "2026-12-29T10:00:00.000Z"
  }
},
"settings": { "stock-forecast": { "coverMonths": 6, "leadWeeks": 8, "serviceLevel": 95, "minPerModel": 5 } }
```

### 3.8. `/feedback` — Route Reviews
Member reviews, comments, and star ratings for specific routes.
```json
{
  "feedback_2c79555c677981138812fded1b6cdab1": {
    "id": "feedback_2c79555c677981138812fded1b6cdab1",
    "traceId": "trace_2c8c3186eb2246df81b1263b651ac503",
    "memberId": "member_2cd9555c677980aaa529f4985fd6ebf7",
    "memberName": "Laurent Vanbelle",
    "rating": 5,
    "comment": "Superbe tracé, routes calmes et très beau panorama !",
    "answers": { "surface": "lisse", "traffic": "calme", "effort": "prevu" },
    "createdAt": "2025-12-12T10:47:00.000Z"
  }
}
```
`answers` is optional (older reviews have none): the quick multiple-choice questions of the review form, `{ questionId: optionId }`. Questions and options are defined in [`trace-review-questions.ts`](app/lib/trace-review-questions.ts) (surface, traffic, felt effort); the server keeps only known ids, so any subset can be present. Saved ids are never renamed.

### 3.8a. `/settings/admin-access` — Back-office Access Matrix
Which non-admin role opens which admin section ([admin-rbac.md](admin-rbac.md)); edited on `/admin/acces` (admins only). Absent node = suggested defaults. Unknown roles/sections are ignored on read and refused on save.
```json
{ "roles": { "Trésorier": { "commandes": true, "equipements": true } }, "updatedAt": "2026-11-26T10:00:00.000Z", "updatedBy": { "id": "member_…", "name": "…" } }
```

### 3.8b. `/visual-feedback-settings` — In-app Feedback Tool Switch
Single object toggled from `/admin/settings` (site owner only, `OWNER_EMAILS`). Read server-side through `/api/feedback/config`; reports themselves are GitHub issues, not RTDB records.
```json
{ "enabled": true, "audience": "members", "updatedAt": "2026-11-26T08:00:00.000Z", "updatedBy": "member_…" }
```
`audience` is `admins` (default), `members` (any logged-in member) or `everyone`. Missing or invalid data means disabled.

### 3.8c. `/visual-feedback-secret` — Feedback GitHub Token (encrypted)
Server-only (Admin SDK; rules deny all client access). AES-256-GCM `{iv, tag, data}` with a key derived from `SESSION_SECRET`, plus `last4`, `updatedAt`, `updatedBy`. Used only when `GITHUB_FEEDBACK_TOKEN` is not set.

### 3.8d. `/visual-feedback-votes` — "+1" on Feedback Reports
`/visual-feedback-votes/<issueNumber>/<memberId>: "<ISO time>"`, one key per voter. Written only server-side (Admin SDK) by `POST /api/feedback/reports/<n>/vote`, which toggles the session member's vote after checking the board access rule and that the issue is a `visual-feedback` report; rules deny all client access. The list route returns only the count and the viewer's own vote.

### 3.8e. `/contact-requests` — Public Contact Form Inquiries
Messages submitted from `/contact` via `POST /api/contact` (Admin SDK only; RTDB rules deny all client reads/writes) and managed on `/admin/contacts` (`status`: `new` → `read` / `replied` / `archived`).
```json
{
  "contact_1732900000000_ab12c": {
    "id": "contact_1732900000000_ab12c",
    "fullName": "Claire Vermeulen",
    "email": "claire.vermeulen@example.be",
    "phone": "+32 472 18 45 90",
    "topic": "adhesion",
    "subject": "Cotisation et licence FFBC en cours de saison",
    "message": "Bonjour, je souhaite rejoindre le club...",
    "status": "new",
    "createdAt": "2026-11-29T09:15:00.000Z"
  }
}
```

### 3.8f. `/affiliation-requests` and `/settings/affiliation` — Yearly Affiliation Bulletin
Bulletins sent from `/affiliation` via `POST /api/affiliation` and handled on `/admin/affiliations` (section `affiliations`); the setup of the form (season, fields, tariffs, jersey, payment, extra questions) lives in `/settings/affiliation` and is edited on `/admin/affiliations/formulaire`. Admin SDK only; RTDB rules deny all client access. Amounts in requests are cents. Full spec: [docs/affiliation.md](affiliation.md).
```json
{
  "aff_1765700000000_k3x9a": {
    "id": "aff_1765700000000_k3x9a",
    "season": 2027,
    "status": "new",
    "applicant": { "firstName": "Jean", "lastName": "Dupont", "email": "jean@example.be", "birthDate": "1980-05-02", "mobile": "+32 470 12 34 56", "emergencyPhone": "+32 470 98 76 54", "disciplines": ["route"], "membershipType": "member" },
    "family": [{ "firstName": "Tom", "lastName": "Dupont", "birthDate": "2014-02-01", "disciplines": ["vtt"] }],
    "jerseys": 1,
    "quote": { "tariff": "family", "lines": [{ "label": "Toute la famille… (2 membres)", "amount": 5000 }], "total": 12800 },
    "confirmedTotal": 12800,
    "convertedMembers": { "p0": "member_1765800000000_0a1b2" },
    "createdAt": "2026-12-14T10:00:00.000Z"
  }
}
```

### 3.9. `/leaderboard` — Participation Ranking
Aggregated attendance count and historical participation dates per member.
```json
{
  "entry_1770390404485_0": {
    "id": "entry_1770390404485_0",
    "name": "Marc Dupont",
    "totalRides": 28,
    "dates": ["25/01/2025", "01/02/2025", "08/02/2025", "15/02/2025"],
    "createdAt": "2026-02-06T15:06:44.485Z"
  }
}
```

### 3.10. `/galleries` — Photo Albums & Historical Chronicles
Historical and ongoing photo albums of the club, containing Google Photos album links, categories, and direct photo URLs.
```json
{
  "album-2026-001-en-avril-ne-te-decouvre-pas-d-un-fil": {
    "id": "album-2026-001-en-avril-ne-te-decouvre-pas-d-un-fil",
    "title": "En avril, ne te découvre pas d'un fil ...",
    "description": "Chronique photographique : En avril, ne te découvre pas d'un fil ... — Saison 2026.",
    "year": 2026,
    "category": "Sorties",
    "coverUrl": "https://lh3.googleusercontent.com/pw/...",
    "externalAlbumUrl": "https://photos.app.goo.gl/CC5Y88BfT3eD8dAH6",
    "photoCount": 10,
    "featured": false,
    "createdAt": "2026-11-01T10:00:00.000Z",
    "images": [
      "https://lh3.googleusercontent.com/pw/..."
    ]
  }
}
```

### 3.11. `/group-settings` — Group Display Names
Display name of each group code, managed from `/admin/groupes`. Stored codes (`A`, `A-`, `B`, `BC`, `C`, `VTT`, `Gravel`) on `/leaderboard`, `/attendance`, `/members` and trial requests never change; only what is shown changes. Array order = display order (filters, legends, statistics). Codes absent from the list are shown as stored.
```json
{
  "groups": [
    { "code": "A", "label": "GR1" },
    { "code": "A-", "label": "A-" },
    { "code": "B", "label": "gr2" },
    { "code": "C", "label": "gr3" }
  ],
  "updatedAt": "2026-11-25T10:00:00.000Z"
}
```
Read once per render in the root layout (`getCachedGroupSettings`, `unstable_cache` tag `group-settings`) and exposed to client components via `useGroupLabels()` / `<GroupName code="A" />`. `PUT /api/admin/group-settings` validates with `GroupSettingsSchema`, then calls `revalidateTag('group-settings', { expire: 0 })` and `revalidatePath('/', 'layout')`.

### 3.x. `/push-subscriptions` — Web push devices
```json
{
  "member_2cd9555c677980aaa529f4985fd6ebf7": {
    "3f2a…32 hex chars": {
      "endpoint": "https://fcm.googleapis.com/fcm/send/…",
      "keys": { "p256dh": "…", "auth": "…" },
      "topics": ["message", "sondage", "trace"],
      "vapidKey": "B…(public key the device subscribed with)",
      "createdAt": "2026-12-03T09:00:00.000Z",
      "updatedAt": "2026-12-03T09:00:00.000Z"
    }
  }
}
```
One entry per device, keyed by the member and a hash of the endpoint (`app/lib/push/store.ts`); at most 10 devices a member. Written only by the push server actions for the session member, read only by `sendPush`. The rules deny every client read: the keys let anyone who holds them push to that device. A device the push service reports gone (404 / 410), or whose key it refuses while `vapidKey` is not the current one, is deleted on the next send. See [pwa.md](pwa.md) « Notifications ».

### 3.x. `/ride-review-push` — Post-ride review push markers
```json
{
  "<eventId>": {
    "member_2cd9555c677980aaa529f4985fd6ebf7": { "at": "2026-12-06T17:00:04.120Z", "devices": 2 }
  }
}
```
One marker per ride and member asked « Comment était le parcours ? » by web push (topic `avis`, `app/lib/ride-review-push.ts`), so a member is never asked twice about the same ride. Written by the cron `/api/cron/ride-review-push` (17:00 UTC, rides of the day before in Brussels time): claimed in a transaction before the send, given back when every device failed. `devices: 0` = the member has no device receiving the topic. Server only (Admin SDK); a separate node so the leaderboard sheet sync, which rewrites `attendance`, never drops it.

### 3.x. `/ride-kudos` — « Coureur du jour » votes
```json
{
  "<eventId>": {
    "member_2cd9555c677980aaa529f4985fd6ebf7": {
      "voterId": "member_2cd9555c677980aaa529f4985fd6ebf7",
      "nomineeId": "member_9a1…",
      "nomineeName": "Antoine Gallo",
      "reasons": ["relais", "allure"],
      "note": "Une locomotive dans le vent de face",
      "createdAt": "2026-12-06T09:12:00.000Z",
      "updatedAt": "2026-12-06T09:15:00.000Z"
    }
  }
}
```
One vote per ride and member, keyed by the voter: after a ride, each member who rode it names one other rider of that ride as « coureur du jour », with up to three reasons (`equipier`, `relais`, `allure`, `entraide`, `securite`, `ambiance`; labels in `RIDE_KUDOS_REASONS`, `app/lib/ride-kudos.ts`) and an optional note (140 characters). Riders = the check-in list, completed by the « présent » poll answers until the poll pre-check ran (same rule as `memberRodeRide`). Open during the ride's review window (`/ride-review-settings`), changeable until it closes. Written only by `submitRideKudosAction` (`app/actions/ride-kudos.ts`), which checks the session, the window, that the voter and the nominee rode it and that they differ. Shown on the home review strip (last step of a ride) and in the calendar drawer; the count (most voted rider, ties shared, reasons and notes, never the voters' names) shows on the home feedback strip and, in the drawer, once the member voted, to non-riders, and after the window. Server only (Admin SDK).

### 3.x. `/brevet` — Progress in « Le Brevet »
```json
{
  "member_2cd9555c677980aaa529f4985fd6ebf7": {
    "stamps": { "sondage": { "doneAt": "2026-12-26T09:12:00.000Z", "level": 3 } },
    "cards": { "sondage-envoi": { "box": 1, "due": "2026-12-29" } },
    "exam": { "passedAt": "2026-12-27T18:40:00.000Z", "score": 100 },
    "inviteHidden": true,
    "committee": { "stamps": { "banque": { "doneAt": "2026-12-28T19:00:00.000Z", "level": 2 } }, "cards": {} }
  }
}
```
One record per member (`app/lib/brevet/progress.ts`). `level`: 3 without help, 2 with a little, 1 mostly shown. `box`: how far apart the question comes back (1, 3, 7, 21, 60 days). `score` in %. Written only by `/api/brevet/progress` for the session member, in a transaction that merges with what is stored: two devices never undo each other's stamps. The member deletes it there too. `committee` holds the same fields for « Le Brevet du comité » (officers only). Administrators see the stamps, never the answers, on `/brevet` and `/admin/brevet`. Server only (Admin SDK). See [brevet.md](brevet.md).

### 3.x. `/ride-review-settings` — Post-ride review settings
```json
{ "closeWeekday": 4, "updatedAt": "2026-12-07T10:00:00.000Z", "updatedBy": "member_…" }
```
When a ride's review request closes, set by the site owner in `/admin/settings` (« Avis après la sortie », `PUT /api/admin/ride-review-settings`). `closeWeekday` is a weekday, 0 = Sunday, default 4 (Thursday): the request closes at the end of the first such day after the day the push goes out (`rideReviewCloseDate` in `app/lib/ride-review.ts`), so a Saturday ride stays open until the next Thursday and a midweek ride always keeps at least a full day. It closes the « Votre avis » strip on the member home page and sets the TTL of the `avis` push (a phone that is off keeps it until then). Missing or invalid: Thursday. Server only (Admin SDK).

---

## 4. 🔌 Code Wiring: Data Access Layers (`app/lib/firebase/`)

The application isolates database access in `app/lib/firebase/`:

| Module | Purpose | Key Exports |
|---|---|---|
| [`client.ts`](app/lib/firebase/client.ts) | Initializes Client SDK; provides helper utilities (`snapshotToArray`, `snapshotToObject`, `cleanId`, `isMockMode`) | `getFirebaseDatabase`, `getFirebaseAuth` |
| [`admin.ts`](app/lib/firebase/admin.ts) | Initializes Admin SDK with Service Account certificate; bypasses client rules on server side | `getAdminDatabase`, `getAdminAuth`, `isAdminConfigured` |
| [`traces.ts`](app/lib/firebase/traces.ts) | Queries & mutations for routes; Komoot OpenGraph image fetching; cache revalidation | `getTraceSummaries` (lists and matching, fits in the cache), `getTraces` (full, back office), `getTrace`, `createTrace`, `updateTrace`, `deleteTrace` |
| [`members.ts`](app/lib/firebase/members.ts) | Member listings, profile updates, photo sync, role validation | `getMembers`, `getMemberById`, `updateMemberPhoto`, `validateUser` |
| [`calendar.ts`](app/lib/firebase/calendar.ts) | Scheduled events, month view queries, upcoming ride resolution | `getCalendarEvents`, `getCalendarEventById`, `createCalendarEvent` |
| [`attendance.ts`](app/lib/firebase/attendance.ts) | Carré Vert attendance tracking, group allocations per event | `getAttendance`, `markAttendance`, `removeAttendance` |
| [`saturday-ride.ts`](app/lib/firebase/saturday-ride.ts) | Active weekly ride proposal, vote casting and vote tallying | `getActiveRides`, `voteForTrace`, `createSaturdayRide` |
| [`blog.ts`](app/lib/firebase/blog.ts) | Blog articles, slug querying, Markdown conversion, admin post editor | `getBlogPosts`, `getBlogPostBySlug`, `createBlogPost`, `updateBlogPost` |
| [`equipment.ts`](app/lib/firebase/equipment.ts) | Gobik gear items, categories, ordering, availability | `getEquipment`, `getEquipmentById`, `updateEquipment` |
| [`equipment-purchases.ts`](app/lib/firebase/equipment-purchases.ts) | Supplier orders for the club stock, forecast settings | `getEquipmentPurchases`, `createEquipmentPurchase`, `receiveEquipmentPurchase` |
| [`equipment-orders.ts`](app/lib/firebase/equipment-orders.ts) | Member equipment orders (create, list, status, delete) | `createEquipmentOrder`, `getEquipmentOrders`, `updateEquipmentOrderStatus` |
| [`leaderboard.ts`](app/lib/firebase/leaderboard.ts) | Member ranking calculations, attendance date sync | `getLeaderboard`, `updateLeaderboardEntry` |
| [`feedback.ts`](app/lib/firebase/feedback.ts) | Route reviews and star ratings | `getFeedbackForTrace`, `submitFeedback` |
| [`contact-requests.ts`](app/lib/firebase/contact-requests.ts) | Public `/contact` inquiries (create, list, update status/notes, delete) | `createContactRequest`, `getContactRequests`, `updateContactRequest`, `deleteContactRequest` |
| [`affiliation.ts`](app/lib/firebase/affiliation.ts) | Yearly affiliation bulletin: setup, requests, conversion into members | `getAffiliationConfig`, `saveAffiliationConfig`, `createAffiliationRequest`, `getAffiliationRequests`, `updateAffiliationRequest`, `convertAffiliationRequest` |
| [`galleries.ts`](app/lib/firebase/galleries.ts) | Photo album chronicles, historical archives, Google Photos collections | `getPhotoAlbums`, `getPhotoAlbumById`, `createPhotoAlbum`, `updatePhotoAlbum`, `deletePhotoAlbum` |

---

## 5. ⚡ Caching, Revalidation & Optimization Strategy

To achieve high performance and minimize database reads, data fetching combines Next.js **App Router caching** (`unstable_cache`) with **on-demand revalidation**:

```typescript
// Example: Cached Trace Fetching
export const getTraces = unstable_cache(
  async (): Promise<Trace[]> => {
    const db = getAdminDatabase();
    const snapshot = await db.ref('traces').once('value');
    return snapshotToArray<Trace>(snapshot);
  },
  ['all-traces'],
  {
    revalidate: 60,       // Stale-While-Revalidate after 60 seconds
    tags: ['traces'],     // Tag for on-demand invalidation
  }
);
```

### On-Demand Cache Invalidation
When mutations occur (via Server Actions or API routes), the cache is purged immediately:
```typescript
export const revalidateTracesCache = async () => {
  'use server';
  const { revalidatePath } = await import('next/cache');
  revalidatePath('/traces');
};
```

---

## 6. 🛡️ Authentication & Authorization Flow

1. **Firebase Authentication**:
   - Members authenticate via Email / Password using `signInWithEmailAndPassword` or password reset emails.
2. **Member Record Association**:
   - The user's Firebase Auth `UID` is stored in `/members/<id>/authUid`.
3. **Role-Based Access Control (RBAC)**:
   - User roles (`['President']`, `['Admin']`, `['Member']`) are checked server-side and in `AuthContext.tsx`.
   - Admin routes are protected server-side by `proxy.ts` (verifies the signed `ccb_session` cookie and the section access from `/settings/admin-access`: `/admin/*` redirects, `/api/admin/*` returns 401/403) and again by a section, admin or owner guard in each admin action and route handler ([admin-rbac.md](admin-rbac.md)).
   - [`AdminGuard.tsx`](app/admin/components/AdminGuard.tsx) only handles the client-side redirect and loading state; it is not a security boundary.
   - Custom claims (`{ admin: true }`) can be verified or granted using Admin SDK scripts.

---

## 7. 🛠️ Operational Scripts (`scripts/`)

The repository includes administrative and maintenance scripts located in `scripts/`:

| Command | Purpose |
|---|---|
| `npx tsx scripts/seed-blog.ts` | Populates / resets the 7 blog articles in French with proper image metadata and author attribution. |
| `npx tsx scripts/backup-db.ts` | Creates a full JSON backup of the RTDB tree to disk. Automatic daily copies are made by the `/api/cron/backup-db` cron (03:00 UTC) to Firebase Storage `backups/rtdb-YYYY-MM-DD.json.gz`, kept 30 days; restore with `gunzip` then `firebase database:set / <file>.json`. |
| `npx tsx scripts/set-admin-claim.ts <email>` | Grants Firebase Auth `{ admin: true }` custom claim to a member. |
| `npx tsx scripts/verify-admin.ts <email>` | Inspects token claims for an authenticated user. |
| `npx tsx scripts/migrate-notion-to-firebase.ts` | Historical migration utility to transfer pages from Notion databases into Firebase RTDB. |
| `npx tsx scripts/sync-carre-vert.js` | Synchronizes Carré Vert attendance scores with the calendar. |

---

## 8. 📝 Developer Recipes

### 8.1. How to Read Data in a Server Component
```tsx
import { getTraceSummaries } from '@/app/lib/firebase';

export default async function TracesPage() {
  const traces = await getTraceSummaries();
  return <TraceList initialTraces={traces} />;
}
```

### 8.2. How to Mutate Data in a Server Action / Route
```typescript
import { getAdminDatabase } from '@/app/lib/firebase/admin';
import { revalidatePath } from 'next/cache';

export async function addTrace(formData: FormData) {
  'use server';
  const db = getAdminDatabase();
  const newRef = db.ref('traces').push();
  await newRef.set({
    id: newRef.key,
    name: formData.get('name'),
    distance: Number(formData.get('distance')),
    createdAt: new Date().toISOString(),
  });
  revalidatePath('/traces');
}
```

---

## 9. 🔍 Troubleshooting & Common Issues

- **`FIREBASE_SERVICE_ACCOUNT_KEY` Private Key Newlines**:
  When storing JSON credentials in environment variables, newline characters in `private_key` must be properly unescaped. `app/lib/firebase/admin.ts` automatically converts literal `\n` to true newlines.
- **Mock Mode**:
  If `NEXT_PUBLIC_FIREBASE_API_KEY` is undefined, the application gracefully operates in mock mode with static fixtures.
- **Timezone Safety**:
  Date calculations for calendar events and Saturday rides use UTC or discrete `YYYY-MM-DD` string parsing (see [`app/lib/carreVert.ts`](app/lib/carreVert.ts)) to prevent timezone shifts across geographical client locations.
