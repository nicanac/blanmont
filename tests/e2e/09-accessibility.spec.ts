import AxeBuilder from '@axe-core/playwright';
import { test, expect } from './fixtures';

/**
 * WCAG 2.2 AA with axe-core on the public pages. Runs on the desktop, on a 375 × 812 phone and on the
 * night sheet (see playwright.config.ts): contrast and target size are the rules that differ.
 *
 * A violation that is a known gap is listed in KNOWN with the reason, so a new one fails the suite
 * while the old ones stay visible; fix one and delete its line.
 */
const ROUTES = [
  '/',
  '/calendrier',
  '/traces',
  '/le-club',
  '/le-club/equipement',
  '/blog',
  '/rejoindre',
  '/contact',
  '/login',
  '/login/forgot-password',
  '/leaderboard',
  '/saturday-ride',
  '/nouveautes',
  '/brevet',
  '/brevet/revision',
  '/brevet/certificat',
];

/** `route → rule ids` that are known and tracked. Empty on purpose when the suite is clean. */
const KNOWN: Record<string, string[]> = {};

const TAGS = ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'];

for (const route of ROUTES) {
  test(`${route} has no serious or critical WCAG 2.2 AA violation`, async ({ page }) => {
    // The site honours reduced motion: no scroll-driven fade in the middle of a contrast reading.
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto(route);
    await expect(page.locator('main, h1').first()).toBeVisible();
    // Fonts and lazy images settle before the page is read.
    await page.waitForLoadState('load');

    const { violations } = await new AxeBuilder({ page }).withTags(TAGS).analyze();
    const known = KNOWN[route] ?? [];
    const blocking = violations
      .filter((v) => v.impact === 'serious' || v.impact === 'critical')
      .filter((v) => !known.includes(v.id))
      .map((v) => ({
        rule: v.id,
        impact: v.impact,
        help: v.help,
        nodes: v.nodes.slice(0, 5).map((n) => `${n.target.join(' ')} :: ${n.failureSummary?.split('\n')[1]?.trim() ?? ''}`),
      }));

    expect(blocking, `${blocking.length} blocking violation(s) on ${route}`).toEqual([]);
  });
}
