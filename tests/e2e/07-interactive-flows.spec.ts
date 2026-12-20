import { test, expect } from './fixtures';

test.describe('Interactive User Flows', () => {
  test('Rejoindre page displays trial ride form and checks required validation', async ({ page }) => {
    await page.goto('/rejoindre');

    // Verify title / heading
    await expect(page.locator('h1')).toContainText(/rejoindre le peloton/i);

    // Form inputs exist
    const nameInput = page.getByLabel(/^nom/i);
    const emailInput = page.getByLabel(/e-?mail/i);
    const phoneInput = page.getByLabel(/téléphone|gsm/i);
    const submitBtn = page.getByRole('button', { name: /confirmer ma demande/i });

    await expect(nameInput).toBeVisible();
    await expect(emailInput).toBeVisible();
    await expect(phoneInput).toBeVisible();
    await expect(submitBtn).toBeVisible();

    // Submitting empty form must stay on /rejoindre (required fields block submit)
    await submitBtn.click();
    await expect(page).toHaveURL(/\/rejoindre/);

    // Check FAQ accordion or details exist on the page
    const faqSection = page.locator('section').filter({ hasText: /questions fréquentes|faq/i });
    await expect(faqSection.first()).toBeVisible();
  });

  test('Traces page opens and interacts with filter drawer', async ({ page }) => {
    // The drawer is the phone layout: from 1024px the filters are a column beside the results.
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto('/traces');

    // Find filter drawer open button (fail loudly if missing)
    const filterBtn = page.getByRole('button', { name: /filtres/i });
    await expect(filterBtn.first()).toBeVisible();
    await filterBtn.first().click();

    // Check distance filters or surface options appear
    // (the dialog root has no box of its own: look at its title and the filters inside)
    const drawer = page.getByRole('dialog');
    await expect(drawer.getByRole('heading', { name: 'Filtres' })).toBeVisible();
    await expect(drawer).toContainText(/km|dénivelé|revêtement/i);

    // Close filter drawer via escape
    await page.keyboard.press('Escape');
    await expect(drawer).toHaveCount(0);
  });

  test('Equipement size guide modal toggles between Men and Women charts', async ({ page }) => {
    await page.goto('/le-club/equipement');

    // Click on the first product card to open its dedicated detail page
    const itemCards = page.locator('article, div.cursor-pointer').filter({
      hasText: /maillot|veste|cuissard|coupe-vent|gants/i,
    });
    await expect(itemCards.first()).toBeVisible();
    await itemCards.first().click();

    // On product page, find Size Guide button
    const sizeGuideBtn = page.getByRole('button', { name: /guide des tailles/i });
    await expect(sizeGuideBtn).toBeVisible();
    await sizeGuideBtn.click();

    // Verify Guide modal is visible
    const guideModal = page.locator('[role="dialog"]').filter({
      hasText: /guide des tailles et mensurations/i,
    });
    await expect(guideModal.first()).toBeVisible();

    // Toggle Women Fit
    const womenBtn = guideModal.getByRole('button', { name: /coupe femme/i });
    await womenBtn.click();
    await expect(guideModal).toContainText(/78\s*[–-]\s*82/);

    // Toggle Men Fit
    const menBtn = guideModal.getByRole('button', { name: /coupe homme/i });
    await menBtn.click();
    await expect(guideModal).toContainText(/88\s*[–-]\s*92/);

    // Close modal
    await page.keyboard.press('Escape');
  });
});
