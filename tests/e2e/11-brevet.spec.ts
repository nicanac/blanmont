import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import { CATALOGUE } from '../../app/lib/brevet/catalogue';
import { expect, test } from './fixtures';

/**
 * « Le Brevet » (docs/brevet.md), ridden from the first control to the diploma with « Montrez-moi »: each step is
 * done in the real screens, so a screen that changed under a lesson fails here. The console guard of the fixtures also
 * fails the run when the practice had to stop a request.
 *
 * Without a network the weather of the calendar is missing: that error is not the course's.
 */
test.use({ allowedConsoleErrors: /weather|open-meteo|\/_next\/image/ });

async function ready(page: Page): Promise<void> {
  await page.addInitScript(() => {
    localStorage.setItem('brevet:speed', '0.02');
    localStorage.setItem('ccb_cookie_consent', JSON.stringify({ essential: true, analytics: false, timestamp: Date.now(), version: 1 }));
  });
}

async function ride(page: Page, id: string): Promise<void> {
  await page.goto(`/brevet/${id}`);
  await page.locator('[data-brevet-start]').click();
  const panel = page.locator('[data-brevet-panel]');
  const question = page.locator('[data-answer]').first();
  await expect(async () => {
    if (await question.isVisible()) return;
    const step = await panel.getAttribute('data-step', { timeout: 500 });
    const look = panel.locator('[data-brevet-next]');
    if (await look.count()) await look.click({ timeout: 1000 });
    else await panel.getByRole('button', { name: 'Montrez-moi' }).click({ timeout: 1000 });
    await page.waitForFunction(
      (s) => document.querySelector<HTMLElement>('[data-brevet-panel]')?.dataset.step !== s,
      step,
      { timeout: 12_000 }
    );
    expect(await question.isVisible(), `after ${id} ${step}`).toBe(true);
  }).toPass({ timeout: 80_000, intervals: [50] });

  const right = page.locator('[data-answer="0"]');
  while (await right.isVisible()) {
    const ask = await page.locator('h1').last().innerText();
    await right.click();
    await page.locator('[data-brevet-next]').last().click();
    await expect(page.locator('h1').last()).not.toHaveText(ask);
  }
  await expect(page.getByRole('heading', { name: /tamponné$/ })).toBeVisible();
}

for (const act of [1, 2, 3] as const) {
  test(`rides the controls of act ${act}`, async ({ page }) => {
    test.setTimeout(240_000);
    await ready(page);
    for (const { id } of CATALOGUE.filter((m) => m.act === act)) await ride(page, id);
  });
}

test('passes the exam, and prints the diploma', async ({ page }) => {
  test.setTimeout(150_000);
  await ready(page);
  await page.goto('/brevet/epreuve');
  await page.locator('[data-brevet-start]').click();
  const missed = await page.evaluate(() => (window as unknown as { brevetExam: () => Promise<string[]> }).brevetExam());
  expect(missed).toEqual([]);
  await page.locator('[data-brevet-end]').click();
  await page.getByRole('link', { name: 'Voir mon diplôme' }).click();
  await page.getByLabel('Nom à écrire sur le diplôme').fill('Camille Lambert');
  await expect(page.getByText('Camille Lambert')).toBeVisible();
});

test('leads a visitor from the hub to the first control', async ({ page }) => {
  await page.goto('/brevet');
  await expect(page.getByRole('heading', { level: 1, name: 'Le Brevet' })).toBeVisible();
  await page.getByRole('searchbox').fill('maillot');
  await expect(page.getByText('Commander un maillot')).toBeVisible();
  await page.locator('[data-brevet-continue]').click();
  await expect(page).toHaveURL(/\/brevet\/se-reperer/);
});

test('the coach has no serious or critical WCAG 2.2 AA violation', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await ready(page);
  const check = async (): Promise<void> => {
    const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa']).include('[data-brevet-coach]').analyze();
    expect(violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => `${v.id}: ${v.nodes[0]?.target}`)).toEqual([]);
  };
  await page.goto('/brevet/pass');
  await expect(page.locator('[data-brevet-start]')).toBeVisible();
  await check();
  await page.locator('[data-brevet-start]').click();
  await expect(page.locator('[data-brevet-panel]')).toBeVisible();
  await check();
});
