# Back-office access control (RBAC)

Status: v1 spec, 2026-11-26. Decisions (Nico): one switch per section, roles and the matrix are admin-only, suggested defaults, a change takes effect within a minute.

## Model

- **Admin** (`checkIsAdmin` / `isSessionAdmin`, unchanged) has every access, always. It is not in the matrix and cannot be restricted.
- Every other role of `CLUB_ROLES` (`app/constants/roles.ts`) gets, per **admin section**, access or no access. Access = see the pages **and** run the actions/APIs of that section. A member with several roles gets the union.
- **Admin-only, never in the matrix:** the `/admin/acces` page and its action, and **assigning roles to members** (role selector in Membres and any action/API that changes `role`), so a delegated role can never grant itself Admin.
- `/admin` (dashboard) is open to anyone with at least one section. Admins get the full dashboard; other roles get links to their sections only (`DelegatedDashboard`), so no club-wide data (members, prospects) is loaded for them.

## Sections

`app/constants/admin-sections.ts` is the single registry: `{ id, label (FR), group (sidebar group), pages: path prefixes under /admin, apis: path prefixes under /api/admin }`. Ids are the admin folder names (statistics, retours, sondages, notifications, events, pointage-express, carre-vert, groupes, members, prospects, affiliations, contacts, sorties-essai, blog, galerie, hero, equipements, commandes, settings, parametres, logs, traces…; `commandes` covers campagnes and banque). Every page folder under `app/admin` and every route under `app/api/admin` must map to exactly one section or to admin-only; a test walks the filesystem and fails on an unmapped path. Unknown paths are **denied** (fail closed).

The club payment setup lives on `/admin/commandes/paiements` (section `commandes`), so the Trésorier does not need Paramètres.

## Storage

RTDB `/settings/admin-access`: `{ roles: { [roleKey]: { [sectionId]: true } }, customRoles: { [key]: { label, order } }, hiddenRoles: { [builtInKey]: true }, updatedAt, updatedBy }`. When the node is absent the code uses `DEFAULT_ADMIN_ACCESS`:

| Role | Sections |
| --- | --- |
| Trésorier | commandes, equipements, affiliations |
| Capitaine de Route | sondages, events, pointage-express, carre-vert |
| Secrétaire | members, prospects, affiliations, contacts, blog, galerie |
| Président | every section |
| Member | none |

## Enforcement (server is the guard, UI hiding is cosmetic)

- `app/lib/auth/admin-access.ts`: `getAdminAccessMatrix()` (Admin SDK, in-memory cache 60 s, cleared on save), `allowedAdminSections(session)`, `canAccessSection(session, id)`, `sectionForPath(pathname)`, `requireSectionAccess(id)` for server actions (same French errors as `requireAdminSession`), `verifySectionRequest(request, id)` for API routes. If the matrix cannot be read: admins only (fail closed).
- `middleware.ts`: no session → login / 401 (unchanged); admin → pass; otherwise resolve the section from the path and check the matrix (60 s cache); denied page → redirect to `/admin?acces=refuse` (or `/` when the user has no section at all); denied API → 403. Check in `node_modules/next/dist/docs` how this Next version lets middleware/proxy read the database (Node runtime) and keep the cache per instance.
- Every `requireAdminSession()` / `verifyAdminRequest()` in admin actions and `/api/admin` routes becomes the section guard of its folder, except the admin-only operations above, which keep the admin guard.

## Created and removed roles (added 2026-12-07)

Decisions (Nico): an admin creates roles on `/admin/acces` and ticks their sections; the built-in roles are editable too (removed and brought back); a created role applies to members by name.

- **Columns** = the built-in roles (`MATRIX_ROLES`: Capitaine de Route, Trésorier, Secrétaire, Membre) not in `hiddenRoles`, then the created roles in `order`. `getAdminAccessMatrix()` returns them as `roleDefs` (`{ key, label, custom }`).
- **Created role:** key `custom-<slug>-<base36 time>` (`newCustomRoleKey`, RTDB-safe, unchanged by a rename), label 2–40 characters. It applies to every member whose stored roles hold that exact name, case and accents aside (`foldRole`): no substring match, « Traceur adjoint » is not « Traceur ». Assigning it stays admin-only (the role selector in Membres, « Spécialités », lists the created roles first).
- **Refused names** (`matrixRoleNameError`, same rule on the page and the server): a built-in role's key, label or synonym (Admin and Président included), a name `isAdminRole` matches (it would already make its holders admins), a name that contains a club role name (`isStandardClubRole`: the member form would tick that role, « Capitaine adjoint », « Resp. membres »), the name of another created role. At most 30 created roles.
- **Removed built-in role:** its column disappears and it opens nothing; the code that uses the role elsewhere (badges, Carré Vert) is unchanged. Built-in roles are not renamed: their name drives other features.
- **« Rétablir les valeurs suggérées »** brings back every built-in role with its suggested sections and keeps the created roles and their sections.
- **Officers:** a member holding any role other than an exact Membre spelling (a built-in role, a created role, any other specialty such as « Resp. membres ») counts as an officer for the delegated email and password rules, like Trésorier or Secrétaire.

## UI

- `/admin/acces` (admin-only, sidebar group "Configuration"): « Rôles de la matrice » (create, rename or delete a created role, remove or bring back a built-in role), then the matrix: rows = sections grouped like the sidebar, columns = the roles above, plus a locked "Admin — accès total" column; checkboxes; one « Enregistrer » for roles and ticks; « Rétablir les valeurs suggérées »; last change date and author.
- Sidebar, command palette, dashboard and `AdminGuard` only show what the user may open (from a `getMyAdminAccessAction()` returning `{ isAdmin, sections }`).
- French copy, Carte IGN design system.


## Owner (added 2026-11-26)

- **Paramètres** (`/admin/settings`, `/admin/parametres` and their actions/APIs) is **owner-only**: not in the matrix, not open to other admins.
- Owner = a session whose **authenticated login email** (Firebase Auth, verified) is in the server env var `OWNER_EMAILS` (comma-separated, case-insensitive). Never compare against the editable member-record email: an admin can edit member emails. If the session does not carry the authenticated email today, add it at login (signed cookie), from the verified ID token.
- `OWNER_EMAILS` unset → nobody is owner (fail closed): Paramètres shows « Réservé au propriétaire du site ».
- The email is never written in the repo (public); it lives in Vercel env and `.env.local`.
- The owner is also an admin (everything else stays as above). `/admin/acces` stays admin-only.

## Practice « Le Brevet du comité » (added 2026-12-25)

An officer practises in the real back office on an invented club held in the server's memory ([brevet.md](brevet.md)). Rights are not part of the game: `proxy.ts` and every guard read the real matrix (`getRealAdminDatabase()`), so a practice opens the same pages as the officer's real back office, no more. `getAdminAccessMatrix()` alone, which `/admin/acces` shows and edits, answers with the invented matrix during a practice. A practice cannot start from a simulation, nor a simulation from a practice.

## Simulation « Voir en tant que… » (added 2026-12-07)

Lets an admin check the matrix and the page gates by browsing as another member, or as a visitor. Decisions (Nico): the server enforces the simulated member's rights exactly; allowed saves are dry-run (never persisted); the admin picks who to view as.

- **Who:** only a real admin (`isSessionAdmin` on `ccb_session`), from `/admin/acces` → « Voir en tant que… » (search a member, or « Voir en visiteur non connecté »).
- **Cookie:** `ccb_view_as` (httpOnly, 2 h, HMAC with `SESSION_SECRET` under its own purpose, so it can never pass as a session and vice versa) holds the issuing admin's id and a snapshot of the target's session identity (roles, admin flag), the same one their own login would sign now. `ccb_view_as_on=1` (not httpOnly) only tells the browser to ask for the banner; the server never trusts it.
- **Resolution (`app/lib/auth/view-as-token.ts`, `resolveEffectiveSession`):** on every request, `proxy.ts`, `getSessionUser()` and `getSessionUserFromRequest()` swap in the simulated session only when the real session is an admin **and** the cookie was issued to that admin. Otherwise the cookie is ignored. Every guard (`requireAdminSession`, `requireSectionAccess`, `verifyAdminRequest`, `verifySectionRequest`, `requireOwnerSession`, `getMyAdminAccessAction`, `AuthContext`) follows. A simulated visitor has no session (admin pages → `/login`, APIs → 401).
- **No escalation:** a simulated session never carries a verified login email, so it is never owner: Paramètres stays closed while simulating, whoever is simulated (the owner too). Owner accounts (`OWNER_EMAILS`) cannot be picked. Start/stop always authorise against the real session, so a simulated admin cannot start a nested simulation they could not start themself.
- **Dry-run (`app/lib/auth/simulation-guard.ts`):** writes are refused only after the simulated member's rights were checked, so refusals look real and allowed saves answer `Simulation : rien n’a été enregistré.` (`SimulationDryRunError`). Central guards: firebase-admin `Reference` prototype (`set`, `update`, `remove`, `transaction`, `setWithPriority`, `setPriority`, `push(value)`; RTDB has no client write, see `database.rules.json`), Firebase Admin Auth writes and links, and `assertNotSimulating()` in `sendMail`, `sendPush`, `uploadImageToCloudinary`, the two Storage uploads of traces, the GitHub feedback writes (`gh` non-GET) and the password e-mail request. Activity-journal lines of a simulated request are dropped too.
- **Not covered:** writes outside a request scope (`after()`, `unstable_cache` callbacks, cron) are not simulated requests; the Strava OAuth token exchange (`exchangeToken`) still calls Strava, its storage in RTDB is dry-run; anything a future helper sends to an outside service without going through the senders above.
- **Journal:** `admin:view_as_start` / `admin:view_as_stop` (category `admin`), by the real admin, with the target and the duration. They are the only writes allowed while simulating (`withSimulationWritesAllowed`).
- **Ending:** the banner's « Quitter la simulation », logout, a new login, or the 2 h expiry.
- **Banner (`app/components/layout/ViewAsBanner.tsx`):** fixed strip at the bottom of every page (public and admin): who is simulated, their roles, saves are simulated, « Quitter la simulation ».
