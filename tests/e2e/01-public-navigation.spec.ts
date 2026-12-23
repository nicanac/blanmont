import { test, expect } from './fixtures';

test.describe('Navigation and Public Pages', () => {
  test('Homepage loads with branding, hero, and navigation', async ({ page }) => {
    await page.goto('/');

    // Verify title and main logo
    await expect(page).toHaveTitle(/blanmont/i);
    await expect(page.getByRole('link', { name: /blanmont/i }).first()).toBeVisible();

    // Verify Cover Hero title
    const heroHeading = page.locator('h1');
    await expect(heroHeading).toBeVisible();
    await expect(heroHeading).toContainText(/prochain départ/i);

    // Main nav links: on a sheet-width screen they are in the header; on a phone behind the menu button,
    // where each entry also carries its one-line description (hence a prefix match on the name)
    if ((page.viewportSize()?.width ?? 1280) < 1024) {
      // A click before React has hydrated the button does nothing: wait for the page to settle first.
      await page.waitForLoadState('networkidle');
      await page.getByRole('button', { name: /ouvrir le menu principal/i }).click();
    }
    const nav = page.locator('nav');
    await expect(nav).toBeVisible();
    await expect(nav.getByRole('link', { name: /^Calendrier/ }).first()).toBeVisible();
    await expect(nav.getByRole('link', { name: /^Membres/ }).first()).toBeVisible();
    await expect(nav.getByRole('link', { name: /^Actualités/ }).first()).toBeVisible();
    await expect(nav.getByRole('link', { name: /^Sondage du week-end/ }).first()).toBeVisible();

    // Verify footer exists
    const footer = page.locator('footer');
    await expect(footer).toBeVisible();
  });

  test('Calendrier page loads agenda and controls', async ({ page }) => {
    await page.goto('/calendrier');

    // Check heading
    // By role: while the page streams in, React keeps a hidden second copy of the heading.
    const heading = page.getByRole('heading', { level: 1 });
    await expect(heading).toBeVisible();
    await expect(heading).toContainText(/calendrier/i);

    // Check that calendar container or sorties list is rendered
    await expect(page.locator('main').first()).toBeVisible();

    // Check subscription / export button
    const subscribeBtn = page.getByRole('button', { name: /s'abonner|synchroniser|calendrier/i }).or(
      page.getByRole('link', { name: /s'abonner|synchroniser|calendrier/i })
    );
    await expect(subscribeBtn.first()).toBeVisible();
  });

  test('Le Club page presents the club history and groups', async ({ page }) => {
    await page.goto('/le-club');

    // Heading "L'Esprit du Peloton"
    const heading = page.locator('h1');
    await expect(heading).toBeVisible();
    await expect(heading).toContainText(/peloton|club/i);

    // Presentation text and sections
    await expect(page.locator('main').first()).toContainText(/brabant wallon|club cyclo/i);

    // Groups section with captains
    const groupsSection = page.locator('section, div').filter({ hasText: /groupes de niveau|capitaines/i });
    await expect(groupsSection.first()).toBeVisible();

    // Link to calendar or contact
    const actionLink = page.getByRole('link', { name: /calendrier|contacter/i }).first();
    await expect(actionLink).toBeVisible();
  });

  test('Equipement page loads the boutique catalog and opens an item page', async ({ page }) => {
    await page.goto('/le-club/equipement');

    // Heading
    const heading = page.locator('h1');
    await expect(heading).toBeVisible();
    await expect(heading).toContainText(/équipement|boutique|collection/i);

    // Search, and the category pills (a « Filtres » drawer button on a phone)
    await expect(page.getByRole('searchbox', { name: /rechercher un article/i })).toBeVisible();
    await expect(page.getByRole('button', { name: /^(Tous|Filtres)/ }).first()).toBeVisible();

    // Equipment items exist
    const itemCards = page.locator('article').filter({ hasText: /maillot|veste|short|collant/i });
    await expect(itemCards.first()).toBeVisible();

    // A card opens the item's own page, with its order action
    await itemCards.first().click();
    await expect(page).toHaveURL(/\/le-club\/equipement\/[^/]+$/);
    await expect(page.locator('h1')).toBeVisible();
    await expect(page.getByRole('button', { name: /guide des tailles/i })).toBeVisible();
  });

  test('Members page presents the committee and the way to join', async ({ page }) => {
    await page.goto('/members');

    // Title / heading
    await expect(page.locator('h1')).toContainText(/peloton|comité/i);

    // The static closing section is always there, whoever sits on the committee this season
    await expect(page.getByRole('heading', { name: /rouler avec eux/i })).toBeVisible();
  });

  test('Leaderboard page loads ranking challenges', async ({ page }) => {
    await page.goto('/leaderboard');

    // Title or heading
    const heading = page.locator('h1');
    await expect(heading).toBeVisible();
    await expect(heading).toContainText(/carré vert|classement|leaderboard/i);

    // Check main container
    await expect(page.locator('main').first()).toBeVisible();
  });

  test('Sondage weekend page loads poll view', async ({ page }) => {
    await page.goto('/sondage');

    // Title or heading
    const heading = page.locator('h1, h2').first();
    await expect(heading).toBeVisible();
    await expect(heading).toContainText(/week-?end|sondage|peloton/i);
  });
});
