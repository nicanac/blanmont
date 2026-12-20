import AxeBuilder from '@axe-core/playwright';
import { test, expect } from './fixtures';

/**
 * Signed-in smoke: the member and the admin each reach their own pages (the session cookie is signed by
 * the fixture, see fixtures.ts). The server has no Firebase behind it, so pages read their sample data:
 * this checks that they render, that the gates answer as they should and that nothing logs an error.
 */
test.describe('member', () => {
  test.describe('profile', () => {
    // The profile loads its data through a server action: with no database behind this run it answers 500,
    // and React reports it. Whether that lands before the next navigation is a race, so both are allowed here.
    test.use({ allowedConsoleErrors: /status of 500.*\/profile|Minified React error #441/ });

    test('sees their profile and reaches their member pass', async ({ memberPage: page }) => {
      await page.goto('/profile');
      await expect(page).toHaveURL(/\/profile$/);
      await expect(page.getByRole('heading', { level: 1, name: 'Mon profil membre' })).toBeVisible();

      // Not sent back to /login. The pass itself needs the database (covered in tests/pass), so here
      // the page can only tell that it has none.
      await page.goto('/profile/pass');
      await expect(page).toHaveURL(/\/profile\/pass/);
      await expect(page.locator('h1').first()).toBeVisible();
    });
  });

  test('opens the inbox and the contact picker of the private messages', async ({ memberPage: page }) => {
    await page.goto('/messages');
    await expect(page).toHaveURL(/\/messages$/);
    await expect(page.locator('h1').first()).toBeVisible();

    await page.goto('/messages/nouveau');
    await expect(page.getByRole('heading', { level: 1, name: 'Nouveau message' })).toBeVisible();
    await expect(page.getByRole('searchbox', { name: 'Rechercher un membre' })).toBeVisible();
  });

  test('is kept out of the back office', async ({ memberPage: page }) => {
    await page.goto('/admin');
    // Not an admin and no delegated section: back to the home page, never a dashboard.
    await expect(page).not.toHaveURL(/\/admin(\/|$)/);
  });
});

test.describe('admin', () => {
  test('reaches the dashboard', async ({ adminPage: page }) => {
    await page.goto('/admin');
    await expect(page).toHaveURL(/\/admin$/);
    await expect(page.locator('h1').first()).toBeVisible();
  });

  test.describe('trace entry', () => {
    // This run has no database behind it: the form's catalogue lookup (duplicate check) answers 500, on purpose
    // left visible to the console guard everywhere else.
    test.use({ allowedConsoleErrors: /status of 500.*\/api\/admin\/events\/trace-links|Error loading catalog traces/ });

    test('adds a trace from one flow, and the old import address lands on it', async ({ adminPage: page }) => {
      await page.goto('/admin/traces');
      await expect(page.getByRole('link', { name: /Ajouter une trace/i })).toHaveAttribute('href', '/admin/add-trace');
      await expect(page.getByRole('link', { name: /Importer un parcours/i })).toHaveCount(0);

      await page.goto('/admin/traces/import');
      await expect(page).toHaveURL(/\/admin\/add-trace$/);
      await expect(page.getByRole('heading', { level: 1, name: 'Ajouter un parcours' })).toBeVisible();
    });
  });

  test('opens the route planner with its map and the club start', async ({ adminPage: page }) => {
    await page.goto('/admin/traces/planificateur');
    await expect(page.getByRole('heading', { level: 1, name: 'Planificateur de parcours' })).toBeVisible();
    await expect(page.getByRole('button', { name: /Départ Place de la Féchère/ })).toBeVisible();
    await expect(page.locator('.leaflet-container').first()).toBeVisible();
  });

  test('lists the members', async ({ adminPage: page }) => {
    await page.goto('/admin/members');
    await expect(page).toHaveURL(/\/admin\/members/);
    await expect(page.locator('h1').first()).toBeVisible();
  });

  test('the dashboard has no serious accessibility violation', async ({ adminPage: page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.goto('/admin');
    await expect(page.locator('h1').first()).toBeVisible();
    const { violations } = await new AxeBuilder({ page })
      .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
      .analyze();
    const blocking = violations
      .filter((v) => v.impact === 'serious' || v.impact === 'critical')
      .map((v) => `${v.id}: ${v.nodes.slice(0, 3).map((n) => `${n.target.join(' ')} <= ${n.html.slice(0, 160)}`).join(' | ')}`);
    expect(blocking).toEqual([]);
  });
});
