/**
 * The changelog of this deploy, for the footer version badge and the /nouveautes page.
 *
 * CHANGELOG.md is bundled as text at build time (`turbopack.rules` in next.config.ts gives
 * it the `text` module type; a Vite plugin in vitest.config.mts does the same for tests)
 * rather than read with `fs`: Vercel does not ship the file with the serverless functions,
 * so a page regenerated at runtime would not find it. The release commit that bumps the
 * version also writes the changelog, and it is the commit Vercel builds, so the newest
 * release in it is the version that is live.
 *
 * Import from server components only: a client component would ship the whole file.
 */
import changelogMarkdown from '@/CHANGELOG.md';
import packageJson from '@/package.json';
import { parseChangelog, type ChangelogRelease } from './changelog';

let releases: ChangelogRelease[] | null = null;

/** Every release in the changelog, newest first (parsed once per server instance). */
export function getReleases(): ChangelogRelease[] {
  releases ??= parseChangelog(changelogMarkdown);
  return releases;
}

/**
 * The deployed version and its release day. Falls back to package.json (no date) if the
 * changelog has no dated release, so the badge never disappears.
 */
export function getCurrentVersion(): { version: string; date: string | null } {
  const latest = getReleases()[0];
  return latest
    ? { version: latest.version, date: latest.date }
    : { version: packageJson.version, date: null };
}
