import type { Page } from '@playwright/test';
import { test, expect } from './fixtures';

test.use({ viewport: { width: 1440, height: 900 } });

/** Records the CSS animation names that run on view-transition pseudo-elements. */
async function recordTransitionAnimations(page: Page): Promise<void> {
  await page.evaluate(() => {
    const runs: string[] = [];
    (window as unknown as { __runs: string[] }).__runs = runs;
    const original = document.startViewTransition?.bind(document);
    if (!original) return;
    document.startViewTransition = ((arg: Parameters<typeof original>[0]) => {
      const transition = original(arg);
      transition.ready
        .then(() => {
          for (const animation of document.getAnimations()) {
            const effect = animation.effect as KeyframeEffect | null;
            if (effect?.pseudoElement?.startsWith('::view-transition')) {
              runs.push(`${effect.pseudoElement} ${(animation as CSSAnimation).animationName ?? ''}`);
            }
          }
        })
        .catch(() => undefined);
      return transition;
    }) as typeof document.startViewTransition;
  });
}

const runs = (page: Page): Promise<string[]> =>
  page.evaluate(() => (window as unknown as { __runs: string[] }).__runs);

test('turns the sheet on a route change and keeps the header still', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto('/nouveautes');
  await expect(page.locator('[data-slot="sheet-transition"]')).toBeVisible();
  await recordTransitionAnimations(page);

  await page.locator('a[href="/calendrier"]').first().click();
  await expect(page).toHaveURL(/\/calendrier$/);

  await expect.poll(async () => (await runs(page)).join('\n')).toContain('sheet-lay');
  expect((await runs(page)).join('\n')).toContain('sheet-lift');
  // The header carries its own name and is never animated.
  expect((await runs(page)).filter((run) => run.includes('site-header'))).toEqual([]);
  expect(errors).toEqual([]);
});

test('keeps navigation usable without view transitions', async ({ page }) => {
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
});

test('moves nothing when reduced motion is requested', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/nouveautes');
  await recordTransitionAnimations(page);
  await page.locator('a[href="/calendrier"]').first().click();
  await expect(page).toHaveURL(/\/calendrier$/);
  await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
  expect((await runs(page)).filter((run) => /sheet-(lay|lift)/.test(run))).toEqual([]);
});
