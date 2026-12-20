import { test, expect } from '@playwright/test';

test.describe('Traces, Saturday Ride, and Activity Import', () => {
  test('Traces catalogue displays curated traces and filtering', async ({ page }) => {
    await page.goto('/traces');

    // Hero / Title
    const heading = page.locator('h1');
    await expect(heading).toBeVisible();
    await expect(heading).toContainText(/traces|parcours|circuits/i);

    // Filter controls or sort options exist
    const sortOrFilter = page.locator('button, select').filter({ hasText: /trier|filtres|plus récents|distance/i });
    await expect(sortOrFilter.first()).toBeVisible();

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

  test('Strava import page renders connection flow', async ({ page }) => {
    await page.goto('/import/strava');

    // Page title or card heading
    await expect(page.locator('h1, h3').first()).toContainText(/strava/i);

    // Either Strava connect button or import form
    const stravaAction = page.getByRole('link', { name: /strava/i }).or(
      page.getByRole('button', { name: /strava|importer/i })
    );
    await expect(stravaAction.first()).toBeVisible();
  });

  test('Trace import page redirects unauthenticated visitors to login', async ({ page }) => {
    await page.goto('/admin/traces/import');
    await expect(page).toHaveURL(/\/login/);
  });
});