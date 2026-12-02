import { afterEach, describe, expect, it, vi } from 'vitest';
import manifest from '@/app/manifest';
import { isPwaEnabled, pwaMetadata, pwaViewport, PWA_THEME } from '@/app/lib/pwa/config';

/**
 * PWA (docs/pwa.md): with the flag off (local builds, or NEXT_PUBLIC_PWA_ENABLED=0 as a rollback)
 * the manifest, the viewport and the metadata must be exactly what the site served before the PWA.
 */

/** The manifest production served before the PWA proof of concept (v0.77.2). */
const MANIFEST_BEFORE_PWA = {
  name: 'CC Saint-Martin Blanmont',
  short_name: 'Blanmont',
  description: 'Club cycliste sur route et VTT à Blanmont (Chastre, Brabant wallon).',
  lang: 'fr-BE',
  start_url: '/',
  display: 'browser',
  background_color: '#fbfbf8',
  theme_color: '#fbfbf8',
  icons: [
    { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
    { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
    { src: '/icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
  ],
};

afterEach(() => {
  vi.unstubAllEnvs();
});

describe('PWA flag off (local builds, or the rollback)', () => {
  it.each([undefined, '', '0', 'true', 'yes'])('treats NEXT_PUBLIC_PWA_ENABLED=%s as off', (value) => {
    vi.stubEnv('NEXT_PUBLIC_PWA_ENABLED', value);
    expect(isPwaEnabled()).toBe(false);
  });

  it('serves the manifest unchanged', () => {
    vi.stubEnv('NEXT_PUBLIC_PWA_ENABLED', '0');
    expect(manifest()).toStrictEqual(MANIFEST_BEFORE_PWA);
  });

  it('adds no viewport and no metadata', () => {
    vi.stubEnv('NEXT_PUBLIC_PWA_ENABLED', '0');
    expect(pwaViewport()).toStrictEqual({});
    expect(pwaMetadata()).toStrictEqual({});
  });
});

describe('PWA flag on', () => {
  it('makes the app installable in its own window, with a stable id', () => {
    vi.stubEnv('NEXT_PUBLIC_PWA_ENABLED', '1');
    expect(isPwaEnabled()).toBe(true);
    expect(manifest()).toStrictEqual({
      ...MANIFEST_BEFORE_PWA,
      id: '/',
      // The app opens on the member's own dashboard (« Mon tableau »).
      start_url: '/mon-tableau',
      scope: '/',
      display: 'standalone',
      // Lets Chromium's getInstalledRelatedApps() report the installed app (install button hidden).
      related_applications: [{ platform: 'webapp', url: 'https://blanmont.vercel.app/manifest.webmanifest' }],
    });
    expect(manifest().prefer_related_applications).toBeUndefined();
  });

  it('colours the status bar with the paper and night grounds', () => {
    vi.stubEnv('NEXT_PUBLIC_PWA_ENABLED', '1');
    expect(pwaViewport().themeColor).toStrictEqual([
      { media: '(prefers-color-scheme: light)', color: PWA_THEME.light },
      { media: '(prefers-color-scheme: dark)', color: PWA_THEME.dark },
    ]);
    expect(PWA_THEME).toStrictEqual({ light: '#fbfbf8', dark: '#0d1013' });
  });

  it('names the iOS home-screen icon', () => {
    vi.stubEnv('NEXT_PUBLIC_PWA_ENABLED', '1');
    expect(pwaMetadata()).toStrictEqual({
      appleWebApp: { capable: true, title: 'Blanmont', statusBarStyle: 'default' },
    });
  });
});
