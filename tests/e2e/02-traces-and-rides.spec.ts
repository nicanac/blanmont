import { test, expect } from './fixtures';

test.describe('Traces, Saturday Ride, and Activity Import', () => {
  test('Traces catalogue displays curated traces and filtering', async ({ page }) => {
    await page.goto('/traces');

    // Hero / Title
    const heading = page.locator('h1');
    await expect(heading).toBeVisible();
    await expect(heading).toContainText(/traces|parcours|circuits/i);

    // Sort and, on a desktop sheet, the filter column printed beside the results
    await expect(page.getByLabel(/trier par/i)).toBeVisible();
    await expect(page.getByRole('complementary', { name: /filtres/i })).toBeVisible();

    // Trace cards are rendered
    const traceCards = page.locator('article, div').filter({ hasText: /km|d\+|départ/i });
    await expect(traceCards.first()).toBeVisible();
  });

  test('Trace detail page loads route stats and download action', async ({ page }) => {
    await page.goto('/traces');
    const firstTraceLink = page.locator('a[href^="/traces/"]').first();
    await expect(firstTraceLink).toBeVisible();
    await firstTraceLink.click();

    await expect(page).toHaveURL(/\/traces\/[^/]+$/);

    // Check title / heading is present
    const heading = page.locator('h1');
    await expect(heading).toBeVisible();

    // Check distance / elevation badges exist
    await expect(page.locator('main').first()).toContainText(/km/i);

    // Check GPX download button or map action
    const actionBtn = page.getByRole('button', { name: /télécharger le gpx|gpx/i }).or(
      page.getByRole('link', { name: /gpx|carte interactive|voir/i })
    );
    await expect(actionBtn.first()).toBeVisible();
  });

  test('Saturday Ride page displays ride information and route options', async ({ page }) => {
    await page.goto('/saturday-ride');

    // Hero title
    const heading = page.locator('h1');
    await expect(heading).toBeVisible();
    await expect(heading).toContainText(/saturday|samedi|ride/i);

    // Check main container renders
    await expect(page.locator('main').first()).toBeVisible();
  });

  test('the old Strava, Garmin and trace-import addresses all lead to the one add-trace flow', async ({ page }) => {
    // « Ajouter une trace » is a back-office page: a visitor signs in first and comes back to it.
    // /import/* redirect straight to it; /admin/traces/import is guarded first, then redirects once signed in
    // (the signed-in half is covered in 10-authenticated.spec.ts).
    for (const address of ['/import/strava', '/import/garmin']) {
      await page.goto(address);
      await expect(page, address).toHaveURL(/\/login\?redirect=%2Fadmin%2Fadd-trace/);
    }
    await page.goto('/admin/traces/import');
    await expect(page).toHaveURL(/\/login\?redirect=%2Fadmin%2Ftraces%2Fimport/);
  });
});