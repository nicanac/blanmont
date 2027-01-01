import { readFileSync } from 'node:fs';
import { devices, type Page } from '@playwright/test';
import { test, expect } from './fixtures';

/**
 * PWA (docs/pwa.md) on a production build (`next build && next start`).
 * The served manifest tells which build is running: `display: standalone` = PWA flag on
 * (VPS deployments, or NEXT_PUBLIC_PWA_ENABLED=1), `display: browser` = flag off (local builds,
 * or the rollback). Each mode asserts its own contract, so the spec runs green against either build.
 */

async function pwaOn(page: Page): Promise<boolean> {
  const response = await page.request.get('/manifest.webmanifest');
  expect(response.ok()).toBe(true);
  return (await response.json()).display === 'standalone';
}

/** Waits until /sw.js is the active worker of the page's origin. */
async function activeWorker(page: Page): Promise<string> {
  return page.evaluate(async () => {
    const registration = await navigator.serviceWorker.ready;
    return registration.active?.scriptURL ?? '';
  });
}

test.describe('PWA flag off (local build or rollback)', () => {
  test.beforeEach(async ({ page }) => {
    test.skip(await pwaOn(page), 'this build has the PWA flag on');
  });

  test('keeps today\'s manifest, head and behaviour: no worker, no install button', async ({ page }) => {
    const swRequests: string[] = [];
    page.on('request', (request) => {
      if (new URL(request.url()).pathname === '/sw.js') swRequests.push(request.url());
    });
    await page.goto('/');
    await page.waitForLoadState('load');
    await expect(page.locator('meta[name="theme-color"]')).toHaveCount(0);
    await expect(page.locator('meta[name="mobile-web-app-capable"]')).toHaveCount(0);
    await expect(page.getByRole('button', { name: /installer l’app/i })).toHaveCount(0);
    const registrations = await page.evaluate(async () => (await navigator.serviceWorker.getRegistrations()).length);
    expect(registrations).toBe(0);
    expect(swRequests).toEqual([]);
  });

  test('kill switch: a worker left by an enabled build is removed on the next visit', async ({ page }) => {
    await page.goto('/');
    // The page removes workers once, after load: register only after that, or it removes this one too.
    await page.waitForLoadState('networkidle');
    await page.evaluate(() => navigator.serviceWorker.register('/sw.js', { scope: '/' }));
    expect(await activeWorker(page)).toMatch(/\/sw\.js$/);
    await page.reload();
    await page.waitForLoadState('load');
    await expect
      .poll(() => page.evaluate(async () => (await navigator.serviceWorker.getRegistrations()).length))
      .toBe(0);
    await expect
      .poll(() => page.evaluate(async () => (await caches.keys()).filter((key) => key.startsWith('blanmont-'))))
      .toEqual([]);
  });
});

test.describe('PWA flag on (VPS deployments)', () => {
  test.beforeEach(async ({ page }) => {
    test.skip(!(await pwaOn(page)), 'this build has the PWA flag off');
  });

  test('installable manifest and head', async ({ page }) => {
    const manifest = await (await page.request.get('/manifest.webmanifest')).json();
    expect(manifest).toMatchObject({ id: '/', scope: '/', start_url: '/mon-tableau', display: 'standalone' });
    await page.goto('/');
    await expect(page.locator('meta[name="theme-color"]')).toHaveCount(2);
    await expect(page.locator('meta[name="apple-mobile-web-app-title"]')).toHaveAttribute('content', 'Blanmont');
  });

  test('sw.js is served uncached', async ({ page }) => {
    const response = await page.request.get('/sw.js');
    expect(response.headers()['cache-control']).toBe('no-cache, no-store, must-revalidate');
    expect(response.headers()['content-type']).toContain('javascript');
  });

  test('registers the worker, which stores only the offline page', async ({ page }) => {
    await page.goto('/');
    expect(await activeWorker(page)).toMatch(/\/sw\.js$/);
    const cached = await page.evaluate(async () => {
      const keys = await caches.keys();
      const entries = await Promise.all(
        keys.map(async (key) => (await (await caches.open(key)).keys()).map((r) => new URL(r.url).pathname)),
      );
      return { keys, entries: entries.flat() };
    });
    // Read from the worker itself: the version changes each time the offline page does.
    const version = /VERSION = '([^']+)'/.exec(readFileSync('public/sw.js', 'utf8'))?.[1];
    expect(cached.keys).toEqual([`blanmont-offline-${version}`]);
    expect(cached.entries).toEqual(['/offline.html']);
  });

  // A request cut by the test itself is logged by the browser as an error.
  test.use({ allowedConsoleErrors: /ERR_INTERNET_DISCONNECTED|ERR_FAILED|Failed to fetch/ });

  test('online pages come from the network; offline shows the offline page, then recovers', async ({ page, context }) => {
    await page.goto('/');
    await activeWorker(page);

    await page.goto('/calendrier');
    await expect(page.locator('h1').first()).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Pas de réseau' })).toHaveCount(0);

    await context.setOffline(true);
    await page.goto('/le-club');
    const offline = page.getByRole('heading', { name: 'Pas de réseau' });
    await expect(offline).toBeVisible();
    await expect(page).toHaveURL(/\/le-club$/);

    // « Réessayer » while still offline: the worker answers the offline page again, and that page
    // is self-contained: loading it makes no request that fails.
    const failed: string[] = [];
    page.on('requestfailed', (request) => failed.push(request.url()));
    await Promise.all([page.waitForEvent('load'), page.getByRole('button', { name: 'Réessayer' }).click()]);
    await expect(offline).toBeVisible();
    expect(failed).toEqual([]);

    // Back online: the page's `online` listener reloads the real page by itself.
    await context.setOffline(false);
    await expect(offline).toHaveCount(0);
    await expect(page).toHaveURL(/\/le-club$/);
    await expect(page.locator('h1').first()).toBeVisible();
  });

  test('an API URL opened offline is not dressed up as the offline page', async ({ page, context }) => {
    await page.goto('/');
    await activeWorker(page);
    await context.setOffline(true);
    await expect(page.goto('/api/calendar/ics')).rejects.toThrow();
    await context.setOffline(false);
  });
});

// A phone's viewport, touch and user agent; defaultBrowserType cannot change inside a describe.
const { defaultBrowserType: _browser, ...pixel7 } = devices['Pixel 7'];

test.describe('PWA flag on: « Installer l’app » in the header', () => {
  test.use(pixel7);

  test.beforeEach(async ({ page }) => {
    test.skip(!(await pwaOn(page)), 'this build has the PWA flag off');
  });

  test('phone: the header shows the install button; the installed app does not', async ({ page, context }) => {
    // Chromium 158+ has navigator.install(); stubbed so the test never opens a real install dialog.
    await context.addInitScript(() => {
      Object.defineProperty(Navigator.prototype, 'install', { configurable: true, value: async () => {} });
    });
    await page.goto('/');
    const button = page.locator('nav').getByRole('button', { name: 'Installer l’app' });
    await expect(button).toBeVisible();
    await button.click();
    await expect(page.getByText('L’app Blanmont est installée sur cet appareil.')).toBeVisible();
    await expect(button).toHaveCount(0);
  });

  test('iPhone: the header button opens the « Sur l’écran d’accueil » how-to', async ({ browser }) => {
    const context = await browser.newContext({ ...devices['iPhone 15'] });
    // Safari has no install API: remove Chromium's so this browser behaves like one.
    await context.addInitScript(() => {
      delete (Navigator.prototype as { install?: unknown }).install;
    });
    const page = await context.newPage();
    await page.goto('/');
    await page.locator('nav').getByRole('button', { name: 'Installer l’app' }).click();
    const sheet = page.getByRole('dialog', { name: 'Installer l’app Blanmont' });
    await expect(sheet).toBeVisible();
    await expect(sheet).toContainText('Sur l’écran d’accueil');
    await page.getByRole('button', { name: 'Compris' }).click();
    await expect(sheet).toBeHidden();
    await context.close();
  });
});

test.describe('PWA flag on: « Mon tableau », the app home', () => {
  test.use(pixel7);

  test.beforeEach(async ({ page }) => {
    test.skip(!(await pwaOn(page)), 'this build has the PWA flag off');
  });

  test('the installed app opens on « Mon tableau »', async ({ page }) => {
    const manifest = await (await page.request.get('/manifest.webmanifest')).json();
    expect(manifest).toMatchObject({ id: '/', start_url: '/mon-tableau' });
  });

  test('in the app: one h1, the guest blocks, « Se connecter » in the header and the logo leading back to it', async ({ page, context }) => {
    // The app window: display-mode standalone.
    await context.addInitScript(() => {
      const native = window.matchMedia.bind(window);
      window.matchMedia = (q: string) =>
        q.includes('display-mode: standalone')
          ? ({ matches: true, media: q, addEventListener() {}, removeEventListener() {} } as unknown as MediaQueryList)
          : native(q);
    });
    await page.goto('/mon-tableau');
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(/Mon tableau/i);
    await expect(page.getByRole('heading', { level: 1 })).toHaveCount(1);
    // A guest gets « Se connecter » in the bar, back to the dashboard afterwards; the tool icon is for members.
    await expect(page.getByRole('navigation').getByRole('link', { name: 'Se connecter' }).filter({ visible: true })).toHaveAttribute('href', '/login?redirect=%2Fmon-tableau');
    await expect(page.getByRole('link', { name: 'Personnaliser mon tableau' })).toHaveCount(0);
    // Members-only blocks are never sent to a guest.
    await expect(page.getByRole('heading', { name: 'Mon pass' })).toHaveCount(0);
    await expect(page.getByRole('link', { name: /^Blanmont\b.*mon tableau$/ })).toHaveAttribute('href', '/mon-tableau');
    await page.waitForTimeout(500);
    await expect(page).toHaveURL(/\/mon-tableau$/);
  });

  test('in a browser tab the page is not shown: the visitor lands on the home page', async ({ page }) => {
    await page.goto('/mon-tableau');
    await expect(page).toHaveURL(/\/$/);
    // Header and footer marks both lead home in a browser tab.
    for (const logo of await page.getByRole('link', { name: /^Blanmont\b.*accueil$/ }).all()) {
      await expect(logo).toHaveAttribute('href', '/');
    }
  });
});
