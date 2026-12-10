import { test, expect } from '@playwright/test';

test.use({ viewport: { width: 1440, height: 900 } });

test('slides route content while leaving navigation outside the transition', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error') errors.push(message.text());
  });
  await page.goto('/nouveautes');
  const content = page.locator('[data-slot="page-transition"]');
  await expect(content).toBeVisible();
  await page.evaluate(() => {
    const original = Element.prototype.animate;
    Element.prototype.animate = function (frames, options) {
      if (typeof options === 'object' && options.pseudoElement && Number(options.duration) > 0) {
        document.body.dataset.pageAnimation = JSON.stringify({ frames, options });
      }
      return original.call(this, frames, options);
    };
  });
  await page.locator('a[href="/calendrier"]').first().click();
  await expect(page).toHaveURL(/\/calendrier$/);
  await expect
    .poll(() => page.locator('body').getAttribute('data-page-animation'))
    .toContain('translateX(60px)');
  await expect(content.locator('nav')).toHaveCount(0);
  await expect.poll(() => page.locator('html').getAttribute('data-page-transition')).toBeNull();
  expect(errors).toEqual([]);
});

test('lets every page animation run to its end instead of cutting it short', async ({ page }) => {
  await page.goto('/nouveautes');
  await expect(page.locator('[data-slot="page-transition"]')).toBeVisible();
  await page.evaluate(() => {
    const original = Element.prototype.animate;
    const runs: { name: string; finished: boolean }[] = [];
    (window as unknown as { __runs: typeof runs }).__runs = runs;
    Element.prototype.animate = function (frames, options) {
      const animation = original.call(this, frames, options);
      if (
        typeof options === 'object' &&
        options.pseudoElement?.includes('page-') &&
        Number(options.duration) > 0
      ) {
        const run = { name: options.pseudoElement, finished: false };
        runs.push(run);
        animation.addEventListener('finish', () => (run.finished = true));
      }
      return animation;
    };
  });
  await page.locator('a[href="/calendrier"]').first().click();
  await expect(page).toHaveURL(/\/calendrier$/);
  await expect.poll(() => page.locator('html').getAttribute('data-page-transition')).toBeNull();
  const runs = await page.evaluate(
    () => (window as unknown as { __runs: { name: string; finished: boolean }[] }).__runs
  );
  expect(runs.length).toBeGreaterThan(0);
  expect(runs.filter((run) => !run.finished)).toEqual([]);
});

test('keeps navigation usable without view transitions and with reduced motion', async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.addInitScript(() => {
    Object.defineProperty(document, 'startViewTransition', {
      value: undefined,
      configurable: true,
    });
  });
  await page.goto('/nouveautes');
  await page.locator('a[href="/calendrier"]').first().click();
  await expect(page).toHaveURL(/\/calendrier$/);
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await expect(page.locator('html')).not.toHaveAttribute('data-page-transition');
});

test('disables spatial page animation when reduced motion is requested', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/nouveautes');
  await page.evaluate(() => {
    const original = Element.prototype.animate;
    Element.prototype.animate = function (frames, options) {
      if (typeof options === 'object' && options.pseudoElement && Number(options.duration) > 0) {
        document.body.dataset.spatialAnimation = JSON.stringify(frames);
      }
      return original.call(this, frames, options);
    };
  });
  await page.locator('a[href="/calendrier"]').first().click();
  await expect(page).toHaveURL(/\/calendrier$/);
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  await expect.poll(() => page.locator('html').getAttribute('data-page-transition')).toBeNull();
  expect(await page.locator('body').getAttribute('data-spatial-animation')).toBeNull();
});
