import { afterEach, describe, expect, it, vi } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

/**
 * public/offline.html is stored by public/sw.js and shown with no network (docs/pwa.md). The page
 * it replaces is controlled by the worker, which leaves subresources to the network, so the
 * offline page must fetch nothing at all. Plus the next.config.ts side of the PWA.
 */

const root = path.resolve(__dirname, '../..');
const offlineHtml = fs.readFileSync(path.join(root, 'public/offline.html'), 'utf8');
const sw = fs.readFileSync(path.join(root, 'public/sw.js'), 'utf8');

afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetModules();
});

describe('offline page', () => {
  it('is French, not indexed, and has a retry button', () => {
    expect(offlineHtml).toContain('<html lang="fr">');
    expect(offlineHtml).toContain('<meta name="robots" content="noindex" />');
    expect(offlineHtml).toContain('Réessayer');
  });

  it('loads nothing: no image, stylesheet, script file, font or link to fetch', () => {
    expect(offlineHtml).not.toMatch(/\b(?:src|href|srcset|poster)=/);
    expect(offlineHtml).not.toMatch(/url\(|@import/);
    expect(offlineHtml).not.toMatch(/https?:\/\//);
  });

  it('is the one file the worker stores, and exists', () => {
    expect(sw).toContain("const OFFLINE_URL = '/offline.html';");
    expect(sw).toContain('const PRECACHE = [OFFLINE_URL];');
    expect(fs.existsSync(path.join(root, 'public/offline.html'))).toBe(true);
  });
});

describe('next.config.ts PWA settings', () => {
  async function config(env: Record<string, string | undefined>) {
    for (const [key, value] of Object.entries(env)) vi.stubEnv(key, value);
    vi.resetModules();
    return (await import('@/next.config')).default;
  }

  it.each([
    [{ VERCEL_ENV: 'production', NEXT_PUBLIC_PWA_ENABLED: undefined }, '1'],
    [{ VERCEL_ENV: 'preview', NEXT_PUBLIC_PWA_ENABLED: undefined }, '1'],
    [{ VERCEL_ENV: undefined, NEXT_PUBLIC_PWA_ENABLED: undefined }, '0'],
    [{ VERCEL_ENV: 'production', NEXT_PUBLIC_PWA_ENABLED: '0' }, '0'],
    [{ VERCEL_ENV: 'preview', NEXT_PUBLIC_PWA_ENABLED: '0' }, '0'],
    [{ VERCEL_ENV: undefined, NEXT_PUBLIC_PWA_ENABLED: '1' }, '1'],
  ])('with %o the build flag is %s', async (env, expected) => {
    expect((await config(env)).env?.NEXT_PUBLIC_PWA_ENABLED).toBe(expected);
  });

  it('serves sw.js uncached with its own CSP, and leaves the site-wide CSP of other paths alone', async () => {
    const rules = await (await config({})).headers!();
    const last = rules[rules.length - 1];
    expect(last.source).toBe('/sw.js');
    expect(last.headers).toEqual(
      expect.arrayContaining([
        { key: 'Cache-Control', value: 'no-cache, no-store, must-revalidate' },
        { key: 'Content-Security-Policy', value: "default-src 'self'; script-src 'self'" },
      ]),
    );
    const siteWide = rules.find((rule) => rule.source === '/:path*')!;
    expect(siteWide.headers[0].value).toContain("frame-src 'self' https://www.komoot.com");
  });
});
