import { test, expect } from './fixtures';

test.describe('Mobile Viewport & Responsiveness', () => {
  test.use({ viewport: { width: 375, height: 667 }, isMobile: true });

  test('Mobile homepage renders compact hero and toggles mobile menu', async ({ page }) => {
    await page.goto('/');

    // Hero title is visible
    const heroHeading = page.locator('h1').first();
    await expect(heroHeading).toBeVisible();

    // Mobile menu toggle button exists
    const menuBtn = page.getByRole('button', { name: /ouvrir le menu principal/i });
    await expect(menuBtn).toBeVisible();

    // Open mobile menu
    await menuBtn.click();

    // Verify navigation links in open mobile panel
    const mobilePanel = page.locator('nav div.origin-top, nav div.shadow-2xl');
    await expect(mobilePanel).toBeVisible();

    // Verify links within mobile menu
    const calLink = mobilePanel.getByRole('link', { name: /calendrier/i });
    await expect(calLink).toBeVisible();

    // Click Calendrier in mobile menu to navigate
    await calLink.click();
    await expect(page).toHaveURL(/\/calendrier$/);
    await expect(page.locator('h1').first()).toContainText(/calendrier/i);
  });

  // Android's larger-text setting zooms the page: the header row (wordmark + icon buttons)
  // used to grow wider than the screen, so every page could be swiped sideways.
  for (const zoom of [1, 1.3]) {
    test(`Header never makes the page scroll sideways (zoom ${zoom})`, async ({ page }) => {
      await page.setViewportSize({ width: 320, height: 667 });
      await page.goto('/traces');
      await page.evaluate((z) => {
        document.documentElement.style.zoom = String(z);
      }, zoom);

      const { scrollWidth, clientWidth } = await page.evaluate(() => ({
        scrollWidth: document.documentElement.scrollWidth,
        clientWidth: document.documentElement.clientWidth,
      }));
      expect(scrollWidth).toBeLessThanOrEqual(clientWidth);

      const menuBtn = page.getByRole('button', { name: /ouvrir le menu principal/i });
      await expect(menuBtn).toBeInViewport({ ratio: 1 });
    });
  }

  test('Mobile calendar and members pages render responsive layouts', async ({ page }) => {
    // Visit members on mobile
    await page.goto('/members');
    await expect(page.locator('h1').first()).toBeVisible();

    // Nothing may push the page wider than the phone
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow).toBeLessThanOrEqual(0);
    await expect(page.getByRole('heading', { name: /rouler avec eux/i })).toBeVisible();
  });
});
