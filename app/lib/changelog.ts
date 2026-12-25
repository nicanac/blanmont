/**
 * Reader for CHANGELOG.md (Keep a Changelog, written by the nicode-ci release script).
 *
 * Each `## [x.y.z] - YYYY-MM-DD` block becomes a release whose entries are cleaned up for
 * club members: the commit prefix (`feat(sondage):`, `✨ [feat] maillots:`), the PR numbers
 * and the commit hash go, the commit scope becomes a French area label ("Sondage") and a
 * security fix is printed as one generic line, without the details of what was exposed.
 *
 * Pure functions only: the file itself is loaded by `changelog-source.ts`.
 */
import { parseIsoDate } from '@/app/utils/date';

export type ChangeKind = 'added' | 'changed' | 'fixed' | 'chores';

export interface ChangelogEntry {
  kind: ChangeKind;
  /** French label of the part of the site the change touches ("Sondage"), when known. */
  area: string | null;
  /** The change in one line, prefix and references removed. */
  text: string;
  /** A security fix: `text` is a generic line, the original subject is not kept. */
  security: boolean;
}

export interface ChangelogRelease {
  version: string;
  /** Release day, ISO `YYYY-MM-DD`. */
  date: string;
  entries: ChangelogEntry[];
}

/** Display order and French titles of the change kinds. */
export const KIND_ORDER: readonly ChangeKind[] = ['added', 'changed', 'fixed', 'chores'];

export const KIND_LABELS: Record<ChangeKind, string> = {
  added: 'Nouveautés',
  changed: 'Améliorations',
  fixed: 'Corrections',
  chores: 'Maintenance',
};

export const SECURITY_TEXT = 'Renforcement de la sécurité du site';

// Keep a Changelog sections (plus the release script's "Chores") → kind.
const SECTION_KINDS: Record<string, ChangeKind> = {
  added: 'added',
  changed: 'changed',
  deprecated: 'changed',
  removed: 'changed',
  fixed: 'fixed',
  security: 'fixed',
  chores: 'chores',
};

/** Commit scopes → the name members know that part of the site by. */
const AREA_LABELS: Record<string, string> = {
  a11y: 'Accessibilité',
  accueil: 'Accueil',
  admin: 'Administration',
  ai: 'IA',
  annee: 'L’année du club',
  api: 'API',
  app: 'Application',
  auth: 'Connexion',
  avatars: 'Portraits',
  badge: 'Pied de page',
  blog: 'Actualités',
  brand: 'Identité',
  brevet: 'Le Brevet',
  calendar: 'Calendrier',
  calendrier: 'Calendrier',
  'carre-vert': 'Carré Vert',
  carte: 'Carte',
  changelog: 'Nouveautés',
  checkout: 'Boutique',
  club: 'Le Club',
  commandes: 'Commandes',
  contact: 'Contact',
  copy: 'Textes',
  cron: 'Tâches automatiques',
  data: 'Données',
  deps: 'Dépendances',
  design: 'Charte graphique',
  equipement: 'Équipement',
  equipment: 'Équipement',
  feedback: 'Avis',
  filter: 'Filtres',
  firebase: 'Base de données',
  footer: 'Pied de page',
  forms: 'Formulaires',
  galerie: 'Galerie',
  garmin: 'Garmin',
  groups: 'Groupes',
  hero: 'Accueil',
  home: 'Accueil',
  import: 'Import GPX',
  landing: 'Accueil',
  layout: 'Mise en page',
  leaderboard: 'Carré Vert',
  'le-club': 'Le Club',
  logging: 'Journal',
  login: 'Connexion',
  maillots: 'Maillots',
  manuel: 'Manuel',
  members: 'Membres',
  messages: 'Messages',
  mobile: 'Mobile',
  motion: 'Animations',
  nav: 'Navigation',
  navbar: 'Navigation',
  navigation: 'Navigation',
  notion: 'Import',
  orders: 'Commandes',
  pass: 'Pass sécurité',
  payments: 'Paiements',
  pointage: 'Pointage',
  'pointage-express': 'Pointage',
  poll: 'Sondage',
  polls: 'Sondage',
  privacy: 'Confidentialité',
  profile: 'Profil',
  push: 'Notifications',
  pwa: 'Application',
  rejoindre: 'Rejoindre le club',
  retours: 'Avis',
  reviews: 'Avis',
  schedule: 'Calendrier',
  security: 'Sécurité',
  // The safety charter page (/securite), not a security fix: no SECURITY_TEXT for it.
  securite: 'Charte de sécurité',
  sentry: 'Suivi des erreurs',
  seo: 'Référencement',
  shop: 'Boutique',
  site: 'Site',
  sondage: 'Sondage',
  sondages: 'Sondage',
  statistics: 'Statistiques',
  stats: 'Statistiques',
  storage: 'Stockage',
  strava: 'Strava',
  trace: 'Parcours',
  'trace-detail': 'Parcours',
  traces: 'Parcours',
  typography: 'Typographie',
  ui: 'Interface',
  ux: 'Interface',
  whatsapp: 'WhatsApp',
  // Developer tooling: one label, members do not need the detail.
  actions: 'Outillage',
  agents: 'Outillage',
  architecture: 'Outillage',
  audit: 'Outillage',
  build: 'Outillage',
  ci: 'Outillage',
  config: 'Outillage',
  cors: 'Outillage',
  coverage: 'Outillage',
  e2e: 'Outillage',
  lint: 'Outillage',
  repo: 'Outillage',
  roadmap: 'Outillage',
  'super-board': 'Outillage',
  test: 'Outillage',
  tooling: 'Outillage',
  tools: 'Outillage',
  utils: 'Outillage',
  workflow: 'Outillage',
};

const COMMIT_TYPES = new Set([
  'build',
  'bugfix',
  'chore',
  'ci',
  'docs',
  'feat',
  'fix',
  'perf',
  'refactor',
  'revert',
  'security',
  'style',
  'test',
  'tests',
]);

const RELEASE_HEADING = /^##\s+\[?v?(\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?)\]?\s*[-–—]\s*(\d{4}-\d{2}-\d{2})\b/;
const SECTION_HEADING = /^###\s+(.+?)\s*$/;
const LIST_ITEM = /^[-*]\s+(.+?)\s*$/;
const TRAILING_SHA = /\s*\(`[0-9a-f]{7,40}`\)\s*$/i;
const TRAILING_REFS = /\s*\(\s*#\d+(?:\s*,\s*#\d+)*\s*\)\s*$/;
const LEADING_EMOJI = /^(?:\p{Extended_Pictographic}|️|‍)+\s*/u;
// "[feat] maillots: …" (super-board style, after the emoji) and "feat(sondage)!: …"
const BRACKET_PREFIX = /^\[([a-z]+)\]\s+(?:([\w,/-]+):\s+)?/i;
const CONVENTIONAL_PREFIX = /^([a-z]+)(?:\(([^)]*)\))?!?:\s+/i;
const SECURITY_HINT =
  /\b(?:security|sécurité|securite|vulnerab\w*|xss|csrf|takeover|injection|exploit|cve-\d+|credentials?|secrets?|api[ -]?keys?|tokens? (?:leak|exposure)|exposed)/i;

// Commit types and scopes that only matter to the developers; members never see them.
const INTERNAL_TYPES = new Set(['build', 'ci', 'docs', 'test', 'tests']);
const INTERNAL_SCOPES = new Set(['deploy', 'release', 'workflow', 'repo', 'ci', 'build', 'test', 'tests', 'e2e', 'lint', 'tooling', 'agents', 'super-board', 'roadmap', 'config', 'coverage']);
const INTERNAL_JARGON = /\b(?:nicode-ci|dokploy|vps|dockerfile|github actions|vitest|playwright|eslint)\b/i;

/**
 * True for a changelog line about developer tooling (CI, deploy, docs, tests, repo chores):
 * it stays in CHANGELOG.md but is not shown to club members on /nouveautes.
 */
export function isInternalChange(raw: string): boolean {
  let text = raw.trim().replace(TRAILING_SHA, '').replace(LEADING_EMOJI, '');
  const prefix = BRACKET_PREFIX.exec(text) ?? CONVENTIONAL_PREFIX.exec(text);
  if (prefix && COMMIT_TYPES.has(prefix[1].toLowerCase())) {
    const type = prefix[1].toLowerCase();
    const scope = prefix[2]?.split(/[,/]/)[0]?.trim().toLowerCase() ?? '';
    text = text.slice(prefix[0].length);
    if (INTERNAL_TYPES.has(type) || INTERNAL_SCOPES.has(scope)) return true;
  }
  return INTERNAL_JARGON.test(text);
}

function areaLabel(scope: string | null): string | null {
  const first = scope?.split(/[,/]/)[0]?.trim().toLowerCase();
  if (!first) return null;
  if (AREA_LABELS[first]) return AREA_LABELS[first];
  const words = first.replace(/[-_]+/g, ' ');
  return words.charAt(0).toUpperCase() + words.slice(1);
}

/**
 * Turns one changelog line into an entry: commit prefix, PR numbers and hash removed,
 * scope mapped to an area label, security fixes reduced to `SECURITY_TEXT`.
 */
export function parseEntry(raw: string, kind: ChangeKind, section = ''): ChangelogEntry {
  let text = raw.trim().replace(TRAILING_SHA, '');
  while (TRAILING_REFS.test(text)) text = text.replace(TRAILING_REFS, '');
  text = text.replace(LEADING_EMOJI, '');

  let type: string | null = null;
  let scope: string | null = null;
  const bracket = BRACKET_PREFIX.exec(text);
  const conventional = bracket ? null : CONVENTIONAL_PREFIX.exec(text);
  const prefix = bracket ?? conventional;
  if (prefix && COMMIT_TYPES.has(prefix[1].toLowerCase())) {
    type = prefix[1].toLowerCase();
    scope = prefix[2]?.trim() || null;
    text = text.slice(prefix[0].length);
  }

  text = text.trim();
  text = text.charAt(0).toUpperCase() + text.slice(1);

  const security =
    type === 'security' ||
    scope?.toLowerCase() === 'security' ||
    section.toLowerCase() === 'security' ||
    SECURITY_HINT.test(text);

  if (security) {
    return { kind, area: AREA_LABELS.security, text: SECURITY_TEXT, security: true };
  }
  return { kind, area: areaLabel(scope), text, security: false };
}

/** Compares two `x.y.z` versions; negative when `a` is older. Pre-release suffixes sort first. */
export function compareVersions(a: string, b: string): number {
  const [coreA, preA] = a.split('-', 2);
  const [coreB, preB] = b.split('-', 2);
  const partsA = coreA.split('.').map(Number);
  const partsB = coreB.split('.').map(Number);
  for (let i = 0; i < 3; i += 1) {
    const diff = (partsA[i] ?? 0) - (partsB[i] ?? 0);
    if (diff !== 0) return diff;
  }
  if (preA && !preB) return -1;
  if (!preA && preB) return 1;
  return (preA ?? '').localeCompare(preB ?? '');
}

/**
 * Parses the whole changelog, newest release first. Lines outside a dated release
 * (the title, `## [Unreleased]`) and empty sections are ignored; a version that appears
 * twice keeps its first block.
 */
export function parseChangelog(markdown: string): ChangelogRelease[] {
  const releases: ChangelogRelease[] = [];
  const seen = new Set<string>();
  let current: ChangelogRelease | null = null;
  let kind: ChangeKind = 'changed';
  let section = '';

  for (const line of markdown.split(/\r?\n/)) {
    if (line.startsWith('## ')) {
      const heading = RELEASE_HEADING.exec(line);
      current = null;
      if (heading && !seen.has(heading[1])) {
        seen.add(heading[1]);
        current = { version: heading[1], date: heading[2], entries: [] };
        releases.push(current);
        kind = 'changed';
        section = '';
      }
      continue;
    }
    if (!current) continue;

    const sectionHeading = SECTION_HEADING.exec(line);
    if (sectionHeading) {
      section = sectionHeading[1];
      kind = SECTION_KINDS[section.toLowerCase()] ?? 'changed';
      continue;
    }

    const item = LIST_ITEM.exec(line);
    if (item && !isInternalChange(item[1])) current.entries.push(parseEntry(item[1], kind, section));
  }

  return releases.sort((a, b) => compareVersions(b.version, a.version));
}

/** Anchor id of a release on the changelog page ("v0-52-0"). */
export function releaseAnchor(version: string): string {
  return `v${version.replace(/[^0-9A-Za-z]+/g, '-')}`;
}

/** The release's entries grouped by kind, in `KIND_ORDER`, empty groups left out. */
export function entriesByKind(
  release: ChangelogRelease
): { kind: ChangeKind; entries: ChangelogEntry[] }[] {
  return KIND_ORDER.map((kind) => ({
    kind,
    entries: release.entries.filter((entry) => entry.kind === kind),
  })).filter((group) => group.entries.length > 0);
}

/** The kind that best describes a release: its first non-empty kind in `KIND_ORDER`. */
export function leadingKind(release: ChangelogRelease): ChangeKind {
  return entriesByKind(release)[0]?.kind ?? 'chores';
}

/** Number of entries of each kind over the given releases. */
export function countByKind(releases: ChangelogRelease[]): Record<ChangeKind, number> {
  const counts: Record<ChangeKind, number> = { added: 0, changed: 0, fixed: 0, chores: 0 };
  for (const release of releases) {
    for (const entry of release.entries) counts[entry.kind] += 1;
  }
  return counts;
}

/** The newest member-facing features ("added", security lines excluded), newest first. */
export function recentFeatures(
  releases: ChangelogRelease[],
  limit = 6
): { entry: ChangelogEntry; release: ChangelogRelease }[] {
  const features: { entry: ChangelogEntry; release: ChangelogRelease }[] = [];
  for (const release of releases) {
    for (const entry of release.entries) {
      if (entry.kind !== 'added' || entry.security) continue;
      features.push({ entry, release });
      if (features.length >= limit) return features;
    }
  }
  return features;
}

/** Releases grouped by calendar month (`YYYY-MM`), in the order given. */
export function groupByMonth(
  releases: ChangelogRelease[]
): { key: string; label: string; releases: ChangelogRelease[] }[] {
  const groups: { key: string; label: string; releases: ChangelogRelease[] }[] = [];
  for (const release of releases) {
    const key = release.date.slice(0, 7);
    let group = groups.find((g) => g.key === key);
    if (!group) {
      group = { key, label: formatMonth(release.date), releases: [] };
      groups.push(group);
    }
    group.releases.push(release);
  }
  return groups;
}

function capitalize(value: string): string {
  return value.charAt(0).toUpperCase() + value.slice(1);
}

/** "Novembre 2026" */
export function formatMonth(isoDate: string): string {
  const parsed = parseIsoDate(isoDate);
  if (!parsed) return isoDate.slice(0, 7);
  return capitalize(
    new Intl.DateTimeFormat('fr-BE', { month: 'long', year: 'numeric' }).format(parsed.date)
  );
}

/** "28 novembre 2026" (`long`) or "28 nov. 2026" (`short`). */
export function formatReleaseDate(isoDate: string, style: 'long' | 'short' = 'long'): string {
  const parsed = parseIsoDate(isoDate);
  if (!parsed) return isoDate;
  return new Intl.DateTimeFormat('fr-BE', {
    day: 'numeric',
    month: style === 'long' ? 'long' : 'short',
    year: 'numeric',
  }).format(parsed.date);
}

/** French count with its noun: 0 and 1 take the singular ("1 version", "84 versions"). */
export function countLabel(count: number, singular: string, plural: string): string {
  return `${count} ${count > 1 ? plural : singular}`;
}
