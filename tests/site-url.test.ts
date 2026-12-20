import { afterEach, describe, expect, it, vi } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { renderToStaticMarkup } from 'react-dom/server';
import { SITE_HOST, SITE_URL } from '@/app/constants/site';
import LocalClubJsonLd from '@/app/components/seo/LocalClubJsonLd';
import { SONDAGE_URL } from '@/app/lib/poll-share';
import { generateICalendarFeed } from '@/app/lib/calendar-ics';

/**
 * Every absolute link the site writes goes through SITE_URL (app/constants/site.ts). The club's
 * domains do not serve the site (2026-12-02: cc-blanmont.be does not exist, blanmont.be has no web
 * record), so a hard-coded link to them is a dead link in a share text, feed or search result.
 */

const root = path.resolve(__dirname, '..');

function sourceFiles(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) return sourceFiles(full);
    return /\.(tsx?|mjs|js)$/.test(entry.name) ? [full] : [];
  });
}

describe('site URL', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  it('defaults to the VPS production address until a custom domain serves the site', () => {
    expect(SITE_URL).toBe('https://blanmont.nicode.eu');
    expect(SITE_HOST).toBe('blanmont.nicode.eu');
  });

  it('honours NEXT_PUBLIC_SITE_URL and strips trailing slashes for Dokploy/custom domains', async () => {
    vi.resetModules();
    vi.stubEnv('NEXT_PUBLIC_SITE_URL', 'https://blanmont.nicode.eu/');
    const mod = await import('@/app/constants/site');
    expect(mod.SITE_URL).toBe('https://blanmont.nicode.eu');
    expect(mod.SITE_HOST).toBe('blanmont.nicode.eu');
  });

  it('no link or host under app/ points at a club domain that serves nothing', () => {
    const deadLink = /(?:https?|webcal):\/\/(?:www\.)?(?:cc-)?blanmont\.be|['"`](?:www\.)?(?:cc-)?blanmont\.be['"`]/;
    const offenders = sourceFiles(path.join(root, 'app')).flatMap((file) =>
      fs
        .readFileSync(file, 'utf8')
        .split('\n')
        .flatMap((line, i) => (deadLink.test(line) ? [`${path.relative(root, file)}:${i + 1}`] : [])),
    );
    expect(offenders).toEqual([]);
  });

  it('JSON-LD names the site and points at files that exist', () => {
    const html = renderToStaticMarkup(LocalClubJsonLd({ groups: 'GR1 & VTT' }));
    const json = JSON.parse(html.replace(/^<script[^>]*>/, '').replace(/<\/script>$/, ''));
    const club = json['@graph'][0];
    expect(club['@id']).toBe(`${SITE_URL}/#sportsclub`);
    expect(club.url).toBe(SITE_URL);
    expect(club.potentialAction.target).toBe(`${SITE_URL}/rejoindre`);
    for (const asset of [club.logo, club.image]) {
      expect(asset.startsWith(`${SITE_URL}/`)).toBe(true);
      expect(fs.existsSync(path.join(root, 'public', asset.slice(SITE_URL.length)))).toBe(true);
    }
  });

  it('share texts and the calendar feed link to the live site', () => {
    expect(SONDAGE_URL).toBe(`${SITE_URL}/sondage`);
    const feed = generateICalendarFeed([
      { id: 'evt-1', isoDate: '2026-12-05', title: 'Sortie', time: '09:00', location: 'Blanmont' } as never,
    ]);
    expect(feed).toContain(`URL:${SITE_URL}/calendrier`);
  });

  it('keeps the ICS event UIDs: a changed UID duplicates events in subscribed calendars', () => {
    const feed = generateICalendarFeed([
      { id: 'evt-1', isoDate: '2026-12-05', title: 'Sortie', time: '09:00', location: 'Blanmont' } as never,
    ]);
    expect(feed).toContain('UID:evt-1@blanmont.be');
  });
});
