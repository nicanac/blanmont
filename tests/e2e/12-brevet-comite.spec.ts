import AxeBuilder from '@axe-core/playwright';
import type { Page } from '@playwright/test';
import { cardsFor, PETAL_IDS } from '../../app/lib/comite/cards';
import { expect, test } from './fixtures';

/**
 * « Le Brevet du comité » (docs/brevet.md), ridden from Blanmont to the diploma with « Montrez-moi »: each step is done
 * in the real back office, on the invented club that the server holds in memory. A page that changed under a lesson
 * fails here.
 *
 * The back office needs a database: without one the site shows its sample data, never the invented club. The run is
 * skipped then; docs/brevet.md says how to start a local one. « Paramètres » is left out: it takes the site's owner.
 */
test.skip(!process.env.FIREBASE_DATABASE_EMULATOR_HOST, 'needs the local database: docs/brevet.md, « Tests »');
test.use({ allowedConsoleErrors: /weather|open-meteo|\/_next\/image/, permissions: ['clipboard-read', 'clipboard-write'] });

/** The real database, read past the site. The course writes only the officer's progress; every visit, the activity journal. */
async function realClub(): Promise<Record<string, unknown>> {
  const url = new URL(process.env.NEXT_PUBLIC_FIREBASE_DATABASE_URL ?? 'http://127.0.0.1:9000?ns=demo-blanmont');
  url.pathname = '/.json';
  const res = await fetch(url, { headers: { Authorization: 'Bearer owner' } });
  const { brevet: _progress, 'activity-logs': _journal, ...club } = (await res.json()) as Record<string, unknown>;
  return club;
}
let before: Record<string, unknown>;
test.beforeAll(async () => {
  before = await realClub();
});
test.afterAll(async () => {
  const after = await realClub();
  const touched = [...new Set([...Object.keys(before), ...Object.keys(after)])].filter((node) => JSON.stringify(before[node]) !== JSON.stringify(after[node]));
  expect(touched, 'nodes of the real club changed by the practice').toEqual([]);
});

const STAGES = cardsFor({ isAdmin: true, isOwner: false, sections: [] });

async function ready(page: Page): Promise<void> {
  page.on('dialog', (dialog) => void dialog.accept());
  await page.addInitScript(() => {
    localStorage.setItem('brevet:speed', '0.02');
    localStorage.setItem('ccb_cookie_consent', JSON.stringify({ essential: true, analytics: false, timestamp: Date.now(), version: 1 }));
  });
}

const panelOf = (page: Page) => page.locator('[data-brevet-panel]');

async function start(page: Page, course: string): Promise<void> {
  await page.goto(`/admin/brevet/${course}`);
  await page.locator('[data-brevet-start]').click();
  await expect(panelOf(page)).toBeVisible({ timeout: 15_000 });
}

async function ride(page: Page, id: string): Promise<void> {
  await start(page, id);
  const panel = panelOf(page);
  const question = page.locator('[data-answer]').first();
  await expect(async () => {
    if (await question.isVisible()) return;
    const step = await panel.getAttribute('data-step', { timeout: 500 });
    const look = panel.locator('[data-brevet-next]');
    if (await look.count()) await look.click({ timeout: 1000 });
    else await panel.getByRole('button', { name: 'Montrez-moi' }).click({ timeout: 1000 });
    await page.waitForFunction((s) => document.querySelector('[data-answer]') || document.querySelector<HTMLElement>('[data-brevet-panel]')?.dataset.step !== s, step, { timeout: 15_000 });
    expect(await question.isVisible(), `after ${id} ${step}`).toBe(true);
  }).toPass({ timeout: 80_000, intervals: [50] });

  const answer = page.locator('[data-answer="0"]');
  while (await answer.isVisible()) {
    const ask = await page.locator('h1:visible').last().innerText();
    await answer.click();
    await page.locator('[data-brevet-next]').last().click();
    await expect(page.locator('h1:visible').last()).not.toHaveText(ask);
  }
  await expect(page.getByRole('heading', { name: /tamponné$/ })).toBeVisible();
}

for (const petal of PETAL_IDS) {
  test(`rides the petal « ${petal} »`, async ({ adminPage: page }) => {
    test.setTimeout(240_000);
    await ready(page);
    for (const { id } of STAGES.filter((m) => m.petal === petal)) await ride(page, id);
  });
}

async function passExam(page: Page): Promise<void> {
  test.setTimeout(150_000);
  await ready(page);
  await start(page, 'epreuve');
  const missed = await page.evaluate(() => (window as unknown as { brevetExam: () => Promise<string[]> }).brevetExam());
  expect(missed).toEqual([]);
  await page.locator('[data-brevet-end]').click();
  await page.getByRole('link', { name: 'Voir mon diplôme' }).click();
  await expect(page).toHaveURL(/\/admin\/brevet\/certificat/);
  await expect(page.getByRole('button', { name: 'Imprimer' })).toBeVisible();
}
test('passes the week of the committee as an administrator', async ({ adminPage }) => passExam(adminPage));
test('passes the week of the committee as the treasurer', async ({ treasurerPage }) => passExam(treasurerPage));

test('opens to an officer the stages of their own pages', async ({ treasurerPage: page }) => {
  await ready(page);
  await page.goto('/admin/brevet');
  await expect(page.getByRole('heading', { level: 1, name: 'Le Brevet du comité' })).toBeVisible();
  await expect(page.locator('[data-stage-of="banque"]')).toBeVisible();
  await expect(page.locator('[data-stage-of="acces"]')).toHaveCount(0);
  await expect(page.getByText('Où en est le comité')).toHaveCount(0);
  await page.goto('/admin/brevet/acces');
  await expect(page.getByRole('link', { name: 'Mes étapes' })).toBeVisible();
  await expect(page.locator('[data-brevet-start]')).toHaveCount(0);
});

test('has no serious or critical WCAG 2.2 AA violation', async ({ adminPage: page }) => {
  test.setTimeout(90_000);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await ready(page);
  const check = async (part: string): Promise<void> => {
    const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa']).include(part).analyze();
    expect(violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => `${page.url()} ${v.id}: ${v.nodes.slice(0, 3).map((n) => `${n.target} ${n.html.slice(0, 140)}`).join(' | ')}`)).toEqual([]);
  };
  await page.goto('/admin/brevet');
  await expect(page.getByText('Où en est le comité')).toBeVisible();
  await check('main');
  for (const path of ['banque', 'certificat', 'revision']) {
    await page.goto(`/admin/brevet/${path}`);
    await expect(page.locator('h1').first()).toBeVisible();
    await check('main');
  }
  await start(page, 'banque');
  await check('[data-brevet-coach]');
});
