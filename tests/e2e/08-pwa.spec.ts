import { test, expect, type Page } from '@playwright/test';

/**
 * PWA proof of concept (docs/pwa.md) on a production build (`next build && next start`).
 * The served manifest tells which build is running: `display: standalone` = PWA flag on
 * (Vercel previews), `display: browser` = flag off (production today). Each mode asserts its
 * own contract, so the spec runs green against either build.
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

test.describe('PWA flag off (production)', () => {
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

test.describe('PWA flag on (previews)', () => {
  test.beforeEach(async ({ page }) => {
    test.skip(!(await pwaOn(page)), 'this build has the PWA flag off');
  });

  test('installable manifest and head', async ({ page }) => {
    const manifest = await (await page.request.get('/manifest.webmanifest')).json();
    expect(manifest).toMatchObject({ id: '/', scope: '/', start_url: '/', display: 'standalone' });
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
    expect(cached.keys).toEqual(['blanmont-offline-v1']);
    expect(cached.entries).toEqual(['/offline.html']);
  });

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
