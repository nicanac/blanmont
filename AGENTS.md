# AGENTS.md

Full-stack cycling club platform (`Club de Blanmont` / `CC Saint-Martin Blanmont`).
Tech stack: Next.js 16 (App Router), React 19, TypeScript (strict), Tailwind CSS v4, Firebase Realtime Database. Package manager: `npm`.

## Global Architecture

- `app/`: Next.js App Router (pages, client/server components, server actions)
- `docs/`: Modular technical specifications and operational guides
- `scripts/`: Operational utilities (DB backups, seed scripts)
- `tests/`: Unit (Vitest) and end-to-end (Playwright) test suites
- `public/`: Static assets and media

## Detailed Conventions & Guides

- System Design (as-built overview, read first): [docs/system-design.md](docs/system-design.md)
- Architecture & Business Logic: [docs/architecture.md](docs/architecture.md)
- Database Schemas & Access: [docs/database.md](docs/database.md)
- Design System (tool-agnostic package, read first for any UI work): [design-system/README.md](design-system/README.md), exact tokens in `design-system/tokens.json`, one card per component in `design-system/components/<Name>/`
- Design Tokens & Typography (narrative): [DESIGN.md](DESIGN.md)
- Input Validation (Zod): [docs/validation.md](docs/validation.md)
- E-mails (every e-mail, Resend, DNS, Firebase, failures; read before adding or changing one): [docs/emails.md](docs/emails.md)
- Admin Security & Roles: [docs/admin-guide.md](docs/admin-guide.md)
- Onboarding « Le Brevet » (members) and « Le Brevet du comité » (back office). Read before renaming a button, adding a server action to a member screen, adding a back-office page, or adding server code that sends something out of the site: [docs/brevet.md](docs/brevet.md)
- Product Vision & Personas: [PRODUCT.md](PRODUCT.md)
- Git & Documentation Workflow: [docs/git-workflow.md](docs/git-workflow.md)
- Tooling (skills, hooks, guards): `.claude/` is the only tooling setup in this repository. Any coding tool follows these rules and uses `.claude/skills/` and the hooks in `.claude/settings.json`; never add per-tool copies.

## Core Non-Negotiables

- **UI Language**: French (Français) for all user-facing text and copy. English for code, commits, and comments.
- **Visual Identity & Design System**: Strictly preserve the **"La Feuille de Blanmont — Carte IGN"** visual system specified in `design-system/` (start at `design-system/README.md`; code truth is `app/globals.css`), `DESIGN.md` and `.impeccable/design.json`. Every page, view, and component must adhere to the topographic sheet specifications:
  - **Grounds**: Day Map Paper (`bg-paper` / `#fbfbf8`), recessed paper (`bg-paper-2` / `#f0f1eb`), and nocturnal dark sheet (`bg-night` / `#0d1013`, `bg-night-2` / `#151a1f`).
  - **Spot Inks**: Route Red (`brand` / `#d63535`, map roads `brand-vif` / `#e03e3e`), Relief Bistre (`bistre` / `#b0703b`), Hydro Blue (`hydro` / `#1f6fbf`), Woodland Green (`vert` / `#2e7d45`, `bois` / `#dcebcf`), and Amber (`ambre` / `#e8962a`). Never use arbitrary saturated colors or generic SaaS blues.
  - **Typography**: Google variable font `Archivo` (`var(--font-archivo)`) with width-driven hierarchy (`font-wide` display, `font-semiwide` headlines, `font-narrow` labels/badges). Never use Poppins, Inter, or arbitrary fonts.
  - **Cartouches**: Page headers must use the `SheetHeader` component (`app/components/carte/SheetHeader.tsx`) with geodetic mark, coordinates (`50°37′23″ N · 4°38′32″ E`), and territory facts.
  - **Form Language & Precision**: Continuous 1px hairline neatlines (`border-line` / `border-night-line`), crisp 2px–6px sheet corners (`rounded-sm` to `rounded-2xl`), corner ticks (`corner-ticks`), and tabular figures (`tabular-nums`) for all cycling metrics (km, m D+, km/h, splits). Full pill radii (`rounded-full`) are strictly reserved for status chips and tags.
  - **Absolute Prohibitions**: No generic SaaS dashboards, no glassmorphism, no artificial drop-shadow blur halos, no gradient text, no uncalibrated inline styles.
- **Styling**: Tailwind CSS v4 only. Strictly follow semantic tokens in `DESIGN.md` and `app/globals.css`. No CSS modules, no inline styles.
- **Database**: Firebase RTDB is the single source of truth (Admin SDK on server, Client SDK on client).
- **Test Verification & Completion**: Whenever editing, modifying, or creating code, always run related tests, complete any missing test coverage for changed or new code, and ensure all tests pass (`npm test`) before considering the task complete.
- **Reactive Updates**: Only add new rules here reactively when an error recurs, never preemptively.
- **Issue fix → ship and close**: When you fix a GitHub issue (from `nicanac/blanmont`, including reports from the feedback tool), take it all the way to production without asking, then close the issue:
  1. Branch from `master` (`<user>/fix/<name>`), fix the root cause, add or update the tests, run `npm test`, lint and the build.
  2. Commit (`fix(<scope>): <summary> (#<issue>)`, the summary written as a changelog line, see **Changelog lines** below), push, open the PR with `Fixes #<issue>` in the body.
  3. Merge it once the checks are green, through `node ~/brain/scripts/pr-merge.mjs <pr> --delete-branch` (it waits for `nicode-ci/verify` and refuses red): `--method squash` (default) for one issue, `--method rebase` when the PR fixes several issues with one commit each.
  4. Wait for the VPS production deploy (`nicode-ci/deploy` on the `chore(release): vX.Y.Z` commit pushed right after merge), read with `gh api repos/nicanac/blanmont/commits/<sha>/status`. It stays `pending` while Dokploy builds (about 2 min); `failure` means the VPS still serves the previous version, and its description holds the build's error line.
  5. Close the issue with a comment: what was wrong, the PR, the released version and the VPS deploy.
  - **Any step fails** (test, build, check, merge conflict, deploy) → stop, leave the issue open and comment what failed and where it stopped. Never close an issue whose fix is not live.
- **Changelog lines are read by members**: every commit subject that lands on `master` becomes a line on `/nouveautes` and in the footer version badge (`release.mjs` copies it into `CHANGELOG.md`; `app/lib/changelog.ts` drops the prefix, hash and trailing `(#n)` and turns the scope into a French area label). Write the subject as what changed for the member or admin, readable without opening the issue, in the style of the earlier entries: `fix(admin): « Voir » on the albums list opens the album in the club gallery (#461)`.
  - Never `review feedback #…`, `fix issues`, `address comments`, or issue numbers instead of a description. Use a scope from `AREA_LABELS` in `app/lib/changelog.ts` so the line gets its area label.
  - One PR fixing several issues: one commit per issue, each with its own subject, merged with `--rebase` (a squash folds them into one line).
  - A vague line already released: rewrite it in `CHANGELOG.md`, one line per change, keeping the version heading, date and hash, and ship it in a `docs(changelog):` PR.
- **Documentation Git Automation**: Whenever documenting design system changes (`/impeccable document` or updates to `DESIGN.md` / `.impeccable/design.json`), automatically execute the full Git flow defined in [docs/git-workflow.md](docs/git-workflow.md):
  1. Branch: create a branch following conventions (`bash scripts/git-branch.sh docs <name>` or `<user>/docs/<name>`).
  2. Commit: commit using Conventional Commits (`docs(design): ...`).
  3. Push: push the branch to remote (`git push -u origin <branch>`).
  4. PR: create a Pull Request via GitHub CLI (`gh pr create`).
  5. Merge: merge the PR (`gh pr merge --squash --delete-branch`).
  6. Sync: return to `master` and sync (`git checkout master && git pull origin master`).

## Codebase Navigation (Graft)

Use the pre-computed repo graph in `graft/` instead of scanning entire source files:
- `graft ask "<question>" --source`: Semantic retrieval with inlined code crux.
- `graft grep "<symbol>"`: Exhaustive symbol/caller find.
- `graft skeleton <file>`: Function/type signatures overview (~10x cheaper than reading file).
- `graft callers <symbol>`: Dependency and blast-radius tracing.
- Run `graft build` to refresh the index after major refactors.

<!-- super-board:begin v3.0.4 (managed; edits inside are overwritten on upgrade) -->
## Super Board

Board: Backlog · Ready · Building · QA · Review · Blocked · Done. Labels route: `qa` skips Building · `bug`, `feature`, none → built first.

| When | Use | NEVER |
|---|---|---|
| Set up / repair the board | `/super-board onboard` | DON'T hand-edit config mid-run |
| Check tickets before a run | `/super-board lint` | NEVER run with AC-less tickets |
| Drain the board | `/super-board run` | NEVER build, test or merge from the orchestrator |
| Board state / halt | `/super-board status` · `/super-board stop` | |
| Build one ticket | `/super-build` | NEVER build outside the card's worktree |
| QA a branch, or a live URL alone | `/super-qa` · `/super-qa <url>` | NEVER mark QA pass without evidence |
| Review a PR, merge | `/super-review` | NEVER `gh pr merge` direct — merge gate only |
| File bugs from Sentry, PostHog, PRs | `/super-collect` | DON'T file without a verifier pass |
| UI polish | `/ui-refine-loop` (human runs it) | board NEVER runs it |
| Diagram / explainer page | `/visual` | |
| Commit, pull, push this branch | `/git-sync` | NEVER force push or rebase shared history |

| Rule | Value |
|---|---|
| Config | `.claude/super-board/configs/<slug>.json` |
| Isolation | 1 card · 1 worktree · 1 branch |
| Merge | auto for normal changes · money, auth, destructive schema (DROP/TRUNCATE/RENAME) → human · PR > 400 changed lines → human |
| Migrations | additive → robot migrates allowed DBs only · live DB ALWAYS → 🙋 needs you |
| Blocked card | block-template comment · last line `blocked-by:` · 🙋 = needs you |
| Secrets | NEVER read `.env`; key names via `.claude/bin/super-board-env-check.sh` |

## Writing (super-board)

| Thing | Format → `.claude/skills/super-board/references/writing-standard.md` |
|---|---|
| Commit, PR title | `<emoji> [type] scope: subject` + short bullets · ✨ feat 🐛 fix 🔧 chore ♻️ refactor 🧪 test 📝 docs |
| PR body | blocks: status · Problem · Solution · AC + proof · history · Before\|After · Risk — `super-board-pr-body.sh` |
| Ticket | Problem · Context · Fix · AC · Risk · Blocked by → `docs/agents/issue-tracker.md` |
| Comment | `[role] [label] status` · Did · ✅ Done · ❌ Not done · Next · ≤ 8 lines |

- NEVER chain steps with arrows. One step per line, lettered under Where.
- NEVER link screenshots. Embed a raw URL pinned to a sha.
- DON'T list files in comments. DON'T write "Not verified" or "Next" in a PR body.
<!-- super-board:end -->

## Git, SemVer, Changelog & Release Workflow (Variant C — Zero GitHub Actions)
Every change MUST follow this workflow:
1. **Branch per change**: Never commit feature or fix work directly on `main`/`master`. Create a branch: `feat/<slug>`, `fix/<slug>`, `perf/<slug>`, `refactor/<slug>`, or `chore/<slug>`.
2. **Conventional Commits**: Format every commit message as `<type>(<scope>): <summary>` (e.g., `feat(ui): add dashboard filter`, `fix(api): handle empty payload`). Breaking changes use `!` or a `BREAKING CHANGE:` footer.
3. **Merge to default branch only on green**: Open a PR (`nicode-ci` runs verification on the VPS) and merge it only when `nicode-ci/verify` is `success` on its current head: `node ~/brain/scripts/pr-merge.mjs <pr> --delete-branch` (waits while pending, refuses red, merges the head it checked). Never merge while it is pending or red, and never push code straight to the default branch to skip it (GitHub does not enforce the check here). nicode-ci also verifies the default branch after each merge: an open "… is red" issue means fix the default branch first; a PR failure comment that says the base is red too inherited that failure.
4. **Zero-Actions Release & Deploy**: GitHub Actions is disabled (`0` Action minutes used; no `.github/workflows/*.yml`). Merging/pushing to the default branch triggers `nicode-ci` on the VPS (`https://ci.nicode.eu/webhook`), which runs `release.mjs` (computes the next SemVer in `VERSION` / `package.json`, updates `CHANGELOG.md`, creates tag `vX.Y.Z` + GitHub Release) and triggers a single Dokploy deploy (`dk application.deploy`), whose build result lands as the commit status `nicode-ci/deploy` on the release commit. You can also cut a release locally with `node ~/brain/scripts/release.mjs`.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
