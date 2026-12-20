import type { Metadata, Viewport } from 'next';

/**
 * PWA switch (docs/pwa.md).
 *
 * `NEXT_PUBLIC_PWA_ENABLED` is inlined at build time. The Dockerfile sets it to '1' for VPS
 * builds and it defaults to '0' for local builds, unless the variable is set explicitly.
 * Rollback: NEXT_PUBLIC_PWA_ENABLED=0 and redeploy; with the flag off the site has no worker,
 * `display: browser` and no install button, and PwaRegistrar removes a worker left on a phone.
 *
 * Read through this function (not a module constant) so tests can flip it with vi.stubEnv.
 */
export function isPwaEnabled(): boolean {
  return process.env.NEXT_PUBLIC_PWA_ENABLED === '1';
}

/** Paper and night grounds of the Carte IGN sheet (app/globals.css), for the browser chrome. */
export const PWA_THEME = { light: '#fbfbf8', dark: '#0d1013' } as const;

/**
 * Viewport additions for the installed app: the status bar takes the sheet's ground, and
 * `viewportFit: 'cover'` activates safe-area insets on notched devices.
 * Empty when the PWA is off, so the rendered <head> stays exactly as it is today.
 */
export function pwaViewport(): Viewport {
  if (!isPwaEnabled()) return {};
  return {
    viewportFit: 'cover',
    themeColor: [
      { media: '(prefers-color-scheme: light)', color: PWA_THEME.light },
      { media: '(prefers-color-scheme: dark)', color: PWA_THEME.dark },
    ],
  };
}

/** iOS home-screen metadata (title under the icon, status bar). Empty when the PWA is off. */
export function pwaMetadata(): Pick<Metadata, 'appleWebApp'> {
  if (!isPwaEnabled()) return {};
  return { appleWebApp: { capable: true, title: 'Blanmont', statusBarStyle: 'default' } };
}
