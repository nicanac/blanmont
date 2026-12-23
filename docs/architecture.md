# Sidereal Satellite - Project Context

## Executive Summary

Sidereal Satellite is a web application for the **Club de Blanmont**. It serves as a central hub for managing cycling routes ("Traces"), club members, the annual calendar, news/blog, club gear, Carré Vert attendance, and coordinating the weekly "Saturday Ride". The application uses **Firebase Realtime Database (RTDB)** as its single backend and database, with Cloudinary for media storage. Notion was the original data source; it is no longer read at runtime (only `scripts/migrate-notion-to-firebase.ts` remains). The as-built overview is [system-design.md](system-design.md). Detailed database wiring and schemas are documented in [database.md](database.md), and the future evolution plan is detailed in [ROADMAP.md](../ROADMAP.md).

## Tech Stack

- **Framework**: Next.js 16.0.8 (App Router with Turbopack)
- **Language**: TypeScript (Strict Mode)
- **Database**: Firebase Realtime Database (via Admin SDK & Client SDK) — See [database.md](database.md)
- **Authentication**: Firebase Authentication (Email/Password, Custom Admin Claims)
- **Storage**: Cloudinary (Image uploads) & Firebase Storage
- **Styling**: Tailwind CSS v4 (semantic tokens in `app/globals.css`), Headless UI, Heroicons.
- **Fonts**: Archivo variable font (`wdth` axis) via `next/font/google`; width utilities `font-wide`, `font-semiwide`, `font-narrow`, `font-condensed`.
- **Icons**: Heroicons (Solid & Outline)
- **Theme**: "Carte IGN" world — the site is printed as a topographic sheet of the club's territory (map paper, spot inks, neat-line frames). Light sheet by default, night sheet in dark mode. See [DESIGN.md](../DESIGN.md).
- **Motion**: GSAP + ScrollTrigger, dynamically imported after hydration (`app/lib/useSheetMotion.ts`); canvas wind field (`app/components/carte/WindField.tsx`); all motion respects `prefers-reduced-motion`.
- **Page navigation**: Animate UI's registry `PageTransition` wraps only the route content in the root layout (`effect="slide"`), leaving the navbar and footer outside. React/React DOM 19.3 and Motion 14 are required. Unsupported browsers navigate normally; reduced motion uses zero-duration transitions (no blur). Browser history navigation retains Next.js's normal instant behavior. The registry source lives in `app/components/animate-ui/components/page-transition.tsx`; `components.json` maps registry installs to the existing app aliases without changing the Carte IGN theme.
- **Picture and trace progress**: `UploadProgress` wraps Animate UI's Base UI Progress primitive with French labels, Carte IGN tokens and reduced-motion support. `useImageUpload` measures bytes sent to `/api/upload` through XMLHttpRequest; once the request body is sent, the progress becomes indeterminate until the server returns a valid image URL. GPX parsing, link imports, trace saving and the profile photo Server Action show named indeterminate stages because they expose no measurable completion percentage. Failures release the busy state and keep the existing error/toast feedback; requests are aborted on unmount.
- **Map assets**: `public/carte/*.svg` and `app/data/territory.json`, generated from AWS Terrain Tiles and OpenStreetMap by `node scripts/generate-territory-map.mjs` (cached in `scripts/.cache/`, `--refresh` to re-download). Attribution is shown in the footer.
- **Hosting environment**: Node.js (Vercel-compatible)

## Architecture & Folder Structure

```
/app
  /actions.ts         # Server Actions for mutations (Votes, Rides, Feedback)
  /components/        # Reusable UI components (Client & Server)
    Footer.tsx        # Responsive Footer with multi-column layout
    Navbar.tsx        # Client Component for AppBar/Navigation
    HeroActions.tsx   # Client Component for Landing Page interactions
    SaturdayRideView.tsx # Client View for Saturday Ride voting
  /context/
    AuthContext.tsx   # React Context for User Authentication state
  /le-club/           # Feature: Club information page (Bento layout)
  /lib/
    firebase/         # CORE DATA LAYER: one module per RTDB node (traces.ts, members.ts, calendar.ts…), admin.ts / client.ts SDK setup
    auth/             # session-token.ts (edge-safe HMAC cookie), session.ts (server helpers)
  /login/             # Feature: User Login page
  /saturday-ride/     # Feature: Weekly voting system interactions
  /traces/            # Feature: Route browsing and details
    [id]/page.tsx     # Route sheet (static, ISR)
    [id]/FeedbackForm.tsx, FeedbackList.tsx, AdminTraceTools.tsx # Session-aware client parts
  /features/traces/
    lib/catalogue.ts  # Pure catalogue logic: French labels, bands, facet counts, sort, URL state
    lib/route-shape.ts # Encoded polyline → SVG path for cards without a photo
    components/TraceList.tsx    # /traces catalogue: search, legend filters, grid or table, URL state
    components/TraceFilters.tsx # Legend rows with live counts + compass (sidebar and phone drawer)
    components/TraceCard.tsx    # Route card (also used by /saturday-ride with a custom footer)
    components/TraceTable.tsx   # Table view (stacks into labelled cards on phones)
  /types.ts           # Global TypeScript interfaces
  layout.tsx          # Root layout (Font, Navbar, Footer, AuthProvider, Toaster)
  page.tsx            # Landing page
```

## Business Logic & Core Flows

### 1. Trace Management

- **Goal**: Catalog valid cycling routes.
- **Data**: Stored in Firebase RTDB `/traces` (`app/lib/firebase/traces.ts`).
- **Features**:
  - Catalogue `/traces`: search (name, place, direction; accents ignored), filters by distance band, climb band, departure, compass direction and road condition, each option with a live count; sort (best rated by default, recently added, recently ridden, distance, climb, name); grid or table view. The whole state is in the URL (`?q=&distance=&denivele=&depart=&direction=&revetement=&tri=&vue=`), so a filtered view can be shared and survives the round trip to a route sheet.
  - Stored values are normalised for display only (`app/features/traces/lib/catalogue.ts`): `surface` holds either a Notion road-condition score ("4 - good" → « Bon ») or a type ("Road" → « Route »), directions ("North", "↗ Nord Ouest") become compass points, a 0 distance or elevation reads as unknown, numbers use fr-BE (`app/utils/format.ts`). Nothing is rewritten in RTDB.
  - An empty catalogue and a failed read are told apart (`getTraceCatalogue`); a failed read is never cached (#318).
  - Route sheet `/traces/[id]`: the cartouche carries the facts and two actions, « Télécharger le GPX » (built from the stored polyline, else the stored `gpxUrl`) and the online map named after its service (« Voir sur Komoot »). The body shows the photo or the drawn track, the album previews and the members' reviews. The page is static: the review form, the edit shortcut on one's own review and the admin tools are decided client-side from the session, and the server actions check again. Reviews go through `submitTraceReview` (`app/actions/traces.ts`), which takes the author from the session, never from the form. Only review authors' name and photo reach the browser.
  - "Google Photos" integration (scraping album previews).

### 2. Saturday Ride (Voting System) & Weekend Attendance Polls

- **Goal**: Democratic choice of the weekly ride and weekend attendance coordination.
- **Saturday Ride Route Voting**:
  - Propose multiple traces for upcoming Saturday (`saturday-rides`).
  - Members vote for their preferred route.
- **Weekend Attendance Poll (QCM)**:
  - Weekly poll (`weekend-polls` & `weekend-poll-responses`) accessible at `/sondage`.
  - Members choose ride day (Samedi / Dimanche / Les deux / Absent), cycling speed group (Groupe A/B/C/VTT), custom admin QCM questions, and notes.
  - Live tally dashboard with group distribution and rider list.
  - Full admin management at `/admin/sondages` with 1-click WhatsApp formatted summary export.

### 3. Feedback Loop

- **Goal**: Assess route quality.
- **Flow**: Members rating traces (1-5 stars) and leaving comments relative to specific experiences.
- **Auth**: Requires Login. Feedback is automatically attributed to the logged-in user.

### 4. Authentication & User Management

- **System**: Secure session-based authentication backed by Firebase Auth & Realtime Database with `HttpOnly`, `Secure`, `SameSite=Lax` cookies (`ccb_session`).
- **Session Layer**: Centralized in `app/lib/auth/session.ts` using tamper-proof Web Crypto HMAC-SHA256 tokens.
- **Proxy & Route Protection**: `proxy.ts` (Node runtime) intercepts `/admin/*` and `/api/admin/*` and applies the back-office RBAC matrix ([admin-rbac.md](admin-rbac.md)), coupled with defense-in-depth guards (`requireSectionAccess` / `verifySectionRequest`, admin-only and owner-only guards) in every admin action and API endpoint.
- **Context**: `AuthContext` provides client-side reactivity (`user`, `isAuthenticated`, `isAdmin`) synchronized with the server session cookie via Server Actions (`loginAction`, `logoutAction`, `getCurrentSessionUserAction`).

### 5. Localization

- **Language**: French (Français) is the primary language for all public-facing text.
- **Scope**: Navbar, Footer, Home, Traces, Voting, Feedback.
- **Ride times in copy**: never type a departure or meeting time (« 8h30 », « 13h00 », « samedi matin ») in a page or message. Read them from `weekendSchedule()` (`app/lib/weekendSchedule.ts`: summer morning, winter 13h00, Sunday 9h00) and derive the rendez-vous with `weekendTimes()` / `meetingTime()` (meeting = departure − 15 min). Static pages that print them export `revalidate = 3600` so the season flips with the clock change. Poll titles come from `weekendPollTitle()` (`app/lib/pollTitle.ts`).

### 6. Calendar & Weather System

- **Goal**: Display the club's annual schedule, live meteorological forecasts, and automatic agenda synchronization.
- **Data**: Stored in Firebase Realtime Database `calendar-events`.
- **Features**:
  - **Month View**: Client-side interactive calendar (`CalendarView.tsx`).
  - **iCalendar Feed Sync**: Live dynamic `.ics` subscription (`/api/calendar/subscribe.ics` & `/api/calendar/ics`) supporting Apple Calendar (`webcal://`), Google Calendar, Outlook, and manual download.
  - **Live Weather & Wind Direction**: Open-Meteo API integration (`app/lib/weather.ts` & `RideWeatherBadge.tsx`) displaying forecast temperatures, sky conditions, rain probability, wind speed in km/h, and cardinal wind direction with animated arrows on calendar events and the footer next ride block.
  - **Calendar prefill (2 steps)**: `/admin/events/prefill` fills a period before the official calendar is out (winter: January to March, from October and November). `previewPrefillAction` reads `calendar-events`, takes for Saturday and Sunday the most common value of each field (departure, location, address, distances, group, remarks, alternative) among the rides of a reference period, and proposes one ride per Saturday and Sunday of the period to fill; dates that already have a ride are left out and trace fields are never copied. The admin edits and unchecks rows, then `savePrefillAction` writes them in the shape of `POST /api/admin/events`, re-reading the calendar first so a date filled since the preview is skipped, never overwritten. Pure logic in `app/lib/season-prefill.ts` (shared with `scripts/seed-winter-events.ts`).
  - **2-Step PDF Calendar Ingestion**: `/admin/events/import` enables administrators to upload official club calendar PDFs, preview and edit detected rows in an interactive table, and commit them safely into the database.
  - **Events**: Cycling sorties, meetings, and special events.
  - **Visuals**: Color-coded days (Weekdays vs Weekends) and event types.
  - **Admin Navigation**: When logged in as an administrator/president, clicking an event in the calendar directly redirects to the admin edit page (`/admin/events/[id]/edit`) with visual edit indicators and quick-action buttons in the event drawer.
- **Flow**: Server component fetches all events -> hydrated to client for instant month navigation.

### 7. Carré Vert & Leaderboard System
- **Goal**: Track member attendance and calculate annual fidelity ranking.
- **Rules**:
  - **Weekend**: Participation on Saturday and/or Sunday gives **1 Carré Vert point max** per weekend. Both individual dates are preserved in the member's history.
  - **Weekdays**: Each ride on Monday-Friday (including public holidays) gives **+1 Carré Vert point**.
  - **Fidelity Rate**: $\frac{\text{Member Carrés}}{\text{Total Possible Carrés to Date}} \times 100$.
- **Source of Truth**: the check-ins made on the website, in `attendance/{eventId}`: Pointage Express, the poll pre-check, the NFC/QR badge and the Carré Vert page, all through `/api/admin/attendance`. No spreadsheet is read (the Google Sheets sync was removed in December 2026); `/admin/carre-vert/import` only accepts seasons before 2026 (`FIRST_WEBSITE_SEASON`).
- **Engine**: Centralized in `app/lib/carreVert.ts` (`calculateMemberCarres`, `getPossibleCarresCount`, `calculateLeaderboardFromAttendance`). Every reader passes its data through `carreVertStandings` (`app/lib/carre-vert-attendance.ts`) first: check-ins carry `/members` or `/leaderboard` ids, and it matches both to the same rider, so a tick counts whichever screen made it.
- **Data Model**: Firebase Realtime Database `attendance/{eventId}` and `leaderboard/{memberId}`. Detailed documentation in `memory/CARRE_VERT_PROCESS.md`.

## Key Technical Conventions

1.  **Data Fetching**:
    - All data access goes through the modules in `app/lib/firebase/` (re-exported by `app/lib/firebase/index.ts`).
    - Do NOT call the Firebase SDKs directly in components; use the helpers (`getTraces`, `getActiveRides`, …).
    - Server code uses the Admin SDK (`getAdminDatabase`). The RTDB security rules (`database.rules.json`) deny all client access, so browser-side reads through the Web SDK fail by design.
    - Use `cleanId()` to normalise legacy Notion-style ids.

2.  **State & Mutations**:
    - Use **Server Actions** (`actions.ts`) for all writes (POST/PATCH).
    - Use `revalidatePath` to refresh data after mutations.
    - Implement **Optimistic UI** for high-latency interactions (e.g., Voting).

3.  **Styling & UI**:
    - **Tailwind First**: All new components should use Tailwind CSS classes.
    - **Aesthetics**: "Carte IGN" topographic sheet — map paper, black Archivo lettering, spot inks (route red, relief bistre, hydro blue, woodland green, amber), 2–6px sheet corners. Use the semantic tokens (`bg-paper`, `text-ink`, `bg-brand`, `border-line`…), never raw hex classes.
    - **Page headers**: Use `SheetHeader` (`app/components/carte/SheetHeader.tsx`).
    - **Fonts**: Archivo via `font-sans` (`--font-archivo`); hierarchy is carried by width (`font-wide`) and weight, not uppercase tracking.
    - **Responsive**: Mobile-first approach is mandatory.

4.  **Localization**:
    - **French**: All UI text must be in French.
    - **Terminology**:
      - "Traces" -> "Parcours"
      - "Rides" -> "Sorties"
      - "Members" -> "Membres"

5.  **Mock Mode**:
    - Without Firebase keys the data layer runs in mock mode (`isMockMode`) and returns fixtures, so the UI can be developed locally without secrets.

6.  **Version Control**:
    - Follow the Variant C workflow in [AGENTS.md](../AGENTS.md) and [git-workflow.md](git-workflow.md).
    - **Branch Naming**: one short-lived branch per change, `<type>/<slug>` with `feat`, `fix`, `perf`, `refactor`, `chore` or `docs` (e.g. `feat/trace-filtering`).
    - **Commit Messages**: Conventional Commits, `type(scope): subject` (e.g. `feat(voting): add optimistic UI for vote button`); breaking changes use `!` or a `BREAKING CHANGE:` footer.
    - Merging to `master` triggers `nicode-ci`, which bumps SemVer, updates `CHANGELOG.md` and tags the release.
    - **Task Completion Rule**:
      - When a task or sub-task is verified and completed, **ALWAYS** commit and push the changes immediately.
      - Do not leave uncommitted changes at the end of a session or task block.

7.  **Continuous Documentation**:
    - **Rule**: Every time a feature is added or code is modified, the corresponding documentation (JSDoc, `docs/`, etc.) MUST be updated immediately.
    - **Scope**: Keep `AGENTS.md` and `docs/` in sync with the codebase state.

8.  **Date & Timezone Handling**:
    - **Issue**: `new Date('YYYY-MM-DD')` parses as UTC 00:00:00. in timezones east of UTC (like Europe), this works, but in timezones west of UTC (like US), or if any time component is added, it can shift to the _previous day_. Conversely, `new Date(year, month, day)` creates a local time date.
    - **Rule**: When parsing pure dates (e.g., "2026-05-30") for visual display:
      - **Avoid**: `new Date(isoString)` which risks timezone shifts.
      - **Prefer**: Manual parsing `const [y, m, d] = isoString.split('-')` or `new Date(y, m-1, d)` which uses local browser time.
      - **Reason**: We want the date "May 30" to appear as "May 30" regardless of whether the user is in Tokyo, Brussels, or New York.

9.  **Graft Context Graph & Token Economy**:
    - **Purpose**: This repository is indexed with **Graft** (`@nanonets/graft`) to dramatically reduce token consumption (up to 40-60%+ savings) and eliminate repetitive cold exploration overhead.
    - **Usage**:
      - For semantic exploration / code location: `npx graft ask "<query>" --source` (or `npm run graft:ask -- "<query>" --source`).
      - For viewing file API skeleton: `npx graft skeleton <file>` (~200 tokens).
      - For dependency and caller blast-radius tracing: `npx graft callers <symbol> --depth 2`.
      - For codebase structure map: `npx graft map` (or `npm run graft:map`).
      - For exhaustive regex search across indexed code: `npx graft grep "<pattern>"`.
      - Rebuild index after major code updates: `npm run graft:build`.
    - **MCP Server**: Graft MCP server is configured in `.vscode/mcp.json` and `.mcp.json` providing native MCP tools (`graft_find_code`, `graft_file_api`, `graft_trace_calls`, etc.).
