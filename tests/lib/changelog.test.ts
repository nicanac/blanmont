import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import {
  parseChangelog,
  parseEntry,
  compareVersions,
  entriesByKind,
  leadingKind,
  countByKind,
  recentFeatures,
  groupByMonth,
  releaseAnchor,
  formatMonth,
  formatReleaseDate,
  countLabel,
  SECURITY_TEXT,
} from '@/app/lib/changelog';
import { getReleases, getCurrentVersion } from '@/app/lib/changelog-source';
import packageJson from '@/package.json';

// Shaped like the file the release script writes: blank lines under the title, newest first,
// both commit styles, PR numbers and the short hash at the end of each line.
const SAMPLE = `# Changelog

All notable changes to **blanmont** are documented in this file.



## [Unreleased]

### Added
- feat: not released yet (\`aaaaaaa\`)

## [0.52.0] - 2026-11-28

### Added
- feat: several GPX traces per ride and poll respondents pre-checked in Pointage Express (#356) (\`413df07\`)
- ✨ [feat] maillots: group orders, club stock and CODA bank reconciliation (#200) (\`0cb5fe7\`)
## [0.51.2] - 2026-11-28

### Fixed
- fix(auth): close account-takeover paths found in review (\`0b63b85\`)
- fix(logging): drop undefined values before writing activity logs (\`b9244fc\`)
- fix: visual review batch (#243, #246, #249) (#253) (\`006bab4\`)

### Chores
- chore(design): Impeccable 4.11.1 and full UI audit (#267) (\`7b3c145\`)

## [0.4.0] - 2025-12-23

### Changed
- Refactor: Feature-based architecture and strict typing (\`33d3ee3\`)
- bugfix(map-tiles): fix issue with google image caused by cors (\`45089be\`)

### Security
- Bump a dependency (\`1234567\`)
`;

describe('parseEntry', () => {
  it('strips the conventional prefix, the PR numbers and the hash, and maps the scope', () => {
    expect(
      parseEntry('feat(sondage): print the quick vote inside the map cartouche (#204) (`9c8206a`)', 'added')
    ).toEqual({
      kind: 'added',
      area: 'Sondage',
      text: 'Print the quick vote inside the map cartouche',
      security: false,
    });
  });

  it('reads the emoji + bracket style of the super-board commits', () => {
    const entry = parseEntry('✨ [feat] maillots: group orders and club stock (#200) (`0cb5fe7`)', 'added');
    expect(entry.area).toBe('Maillots');
    expect(entry.text).toBe('Group orders and club stock');
  });

  it('removes every trailing group of PR numbers', () => {
    const entry = parseEntry('fix: visual review batch (#243, #246, #249) (#253) (`006bab4`)', 'fixed');
    expect(entry).toMatchObject({ area: null, text: 'Visual review batch' });
  });

  it('keeps a line with no commit prefix, and a colon that is not a commit type', () => {
    expect(parseEntry('Update leaderboard and komoot files (`ba43fbc`)', 'changed').text).toBe(
      'Update leaderboard and komoot files'
    );
    expect(parseEntry('Note: keep this prefix', 'changed').text).toBe('Note: keep this prefix');
    expect(parseEntry('🧪 Add tests for logger (#82) (`56d5c87`)', 'added').text).toBe(
      'Add tests for logger'
    );
  });

  it('turns an unknown scope into a readable label and takes the first of a list', () => {
    expect(parseEntry('bugfix(map-tiles): fix google images', 'changed').area).toBe('Map tiles');
    expect(parseEntry('feat(calendar,admin): global search', 'added').area).toBe('Calendrier');
    expect(parseEntry('feat(trace-detail): detail page', 'added').area).toBe('Parcours');
  });

  it('prints a security fix as one generic line, without its details', () => {
    for (const line of [
      'fix(auth): close account-takeover paths found in review (`0b63b85`)',
      'feat(security): secure admin api routes and prevent blog xss (`0a6ae60`)',
      '✨ [feat] security: require cron and session secrets (#188) (`5c7e292`)',
      // No « security » word, but it names leaked credentials: never print it as is.
      'docs: remove exposed Cloudinary credentials from documentation (`d02374a`)',
    ]) {
      const entry = parseEntry(line, 'fixed');
      expect(entry).toMatchObject({ area: 'Sécurité', text: SECURITY_TEXT, security: true });
      expect(entry.text).not.toMatch(/takeover|xss|secret|credential|cloudinary/i);
    }
    expect(parseEntry('Bump a dependency', 'fixed', 'Security').security).toBe(true);
    // The safety charter page is not a security fix: its line stays readable.
    expect(parseEntry('feat(securite): « Voir la démo » under each peloton call (#532)', 'added')).toMatchObject({
      area: 'Charte de sécurité',
      text: '« Voir la démo » under each peloton call',
      security: false,
    });
    // An ordinary login fix stays readable.
    expect(parseEntry('fix(auth): send the first-login email from the server', 'fixed')).toMatchObject({
      area: 'Connexion',
      security: false,
    });
  });
});

describe('parseChangelog', () => {
  const releases = parseChangelog(SAMPLE);

  it('reads the dated releases, newest first, and skips Unreleased', () => {
    expect(releases.map((r) => [r.version, r.date])).toEqual([
      ['0.52.0', '2026-11-28'],
      ['0.51.2', '2026-11-28'],
      ['0.4.0', '2025-12-23'],
    ]);
    expect(releases.flatMap((r) => r.entries).some((e) => e.text.includes('not released'))).toBe(false);
  });

  it('files each line under the kind of its section', () => {
    const [, patch, old] = releases;
    expect(patch.entries.map((e) => e.kind)).toEqual(['fixed', 'fixed', 'fixed', 'chores']);
    expect(old.entries.map((e) => e.kind)).toEqual(['changed', 'changed', 'fixed']);
    expect(old.entries[0].text).toBe('Feature-based architecture and strict typing');
  });

  it('sorts by version even when the file is out of order, and keeps a duplicate once', () => {
    const shuffled = parseChangelog(
      '## [0.9.0] - 2026-01-02\n- a\n## [0.10.0] - 2026-02-01\n- b\n## [0.9.0] - 2026-01-03\n- c\n'
    );
    expect(shuffled.map((r) => r.version)).toEqual(['0.10.0', '0.9.0']);
    expect(shuffled[1].entries.map((e) => e.text)).toEqual(['A']);
  });

  it('returns nothing for a file without dated releases', () => {
    expect(parseChangelog('# Changelog\n\n## [Unreleased]\n- x\n')).toEqual([]);
  });
});

describe('release helpers', () => {
  const releases = parseChangelog(SAMPLE);

  it('compares versions numerically, pre-releases first', () => {
    expect(compareVersions('0.10.0', '0.9.9')).toBeGreaterThan(0);
    expect(compareVersions('1.0.0-rc.1', '1.0.0')).toBeLessThan(0);
    expect(compareVersions('0.52.0', '0.52.0')).toBe(0);
  });

  it('groups entries by kind in display order and names the leading kind', () => {
    expect(entriesByKind(releases[1]).map((g) => g.kind)).toEqual(['fixed', 'chores']);
    expect(leadingKind(releases[0])).toBe('added');
    expect(leadingKind(releases[1])).toBe('fixed');
    expect(leadingKind({ version: '1.0.0', date: '2026-01-01', entries: [] })).toBe('chores');
  });

  it('counts the entries of each kind', () => {
    expect(countByKind(releases)).toEqual({ added: 2, changed: 2, fixed: 4, chores: 1 });
  });

  it('lists the newest features, without security lines', () => {
    const security = parseChangelog('## [1.1.0] - 2026-03-01\n### Added\n- feat(security): rotate secrets\n- feat: b\n');
    expect(recentFeatures(security).map((f) => f.entry.text)).toEqual(['B']);
    expect(recentFeatures(releases, 1)).toHaveLength(1);
    expect(recentFeatures(releases)[1].release.version).toBe('0.52.0');
  });

  it('groups releases by month with a French label', () => {
    expect(groupByMonth(releases).map((g) => [g.key, g.label, g.releases.length])).toEqual([
      ['2026-11', 'Novembre 2026', 2],
      ['2025-12', 'Décembre 2025', 1],
    ]);
  });

  it('formats dates, anchors and counts in French', () => {
    expect(formatMonth('2026-08-03')).toBe('Août 2026');
    expect(formatReleaseDate('2026-11-28')).toBe('28 novembre 2026');
    expect(formatReleaseDate('2026-11-28', 'short')).toBe('28 nov. 2026');
    expect(releaseAnchor('0.52.0')).toBe('v0-52-0');
    expect(countLabel(1, 'version', 'versions')).toBe('1 version');
    expect(countLabel(0, 'version', 'versions')).toBe('0 version');
    expect(countLabel(84, 'version', 'versions')).toBe('84 versions');
  });
});

describe('CHANGELOG.md of the repository', () => {
  const file = fs.readFileSync(path.resolve(__dirname, '../../CHANGELOG.md'), 'utf8');

  it('is bundled as text and parses into releases', () => {
    expect(getReleases()).toEqual(parseChangelog(file));
    expect(getReleases().length).toBeGreaterThan(10);
  });

  it('starts with the version of package.json, so the footer badge shows the deployed version', () => {
    expect(getCurrentVersion()).toEqual({
      version: packageJson.version,
      date: getReleases()[0].date,
    });
  });

  it('prints no commit prefix, PR number or hash in any entry', () => {
    for (const entry of getReleases().flatMap((r) => r.entries)) {
      expect(entry.text).not.toMatch(/^(feat|fix|chore|docs|refactor|perf|style|test)\b[(:]/i);
      expect(entry.text).not.toMatch(/\(#\d+\)\s*$|`[0-9a-f]{7}`/);
    }
  });
});

describe('internal changes are hidden from members', () => {
  it('drops CI, deploy, docs and tooling lines but keeps member-facing ones', () => {
    const md = [
      '## [1.0.0] - 2026-12-01',
      '',
      '### Changed',
      '- feat(admin): Animate UI collapsible (#1) (`abcdef1`)',
      '- chore(deploy): add standalone Dockerfile for Dokploy VPS (#2) (`abcdef2`)',
      '- docs(workflow): an issue is closed once nicode-ci/deploy is green (#3) (`abcdef3`)',
      '- ci: speed up the pipeline (`abcdef4`)',
      '- fix(sondage): le vote est enregistré (#4) (`abcdef5`)',
    ].join('\n');
    const [release] = parseChangelog(md);
    expect(release.entries.map((e) => e.text)).toEqual([
      'Animate UI collapsible',
      'Le vote est enregistré',
    ]);
  });
});
