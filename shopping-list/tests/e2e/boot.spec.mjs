// Opening the app shows the logo until the first screen is ready, then fades to it
// (eliya, 2026-12-04): never the sign-in button or a half-drawn list for a moment.
import { test, expect, resetEmulators, createFirstList, addItem } from './fixtures.mjs';

test.beforeEach(async () => { await resetEmulators(); });

test('signed in: the logo covers everything until the list is there with its items', async ({ page }) => {
  await createFirstList(page, 'פתיחה');
  await addItem(page, 'חלב');
  await page.addInitScript(() => {
    // Whenever the logo goes, the items must already be on the list underneath.
    new MutationObserver(() => {
      if (!document.getElementById('splash')?.classList.contains('leaving')) return;
      window.__itemsWhenLeaving ??= document.querySelectorAll('.item-name').length;
    }).observe(document, { subtree: true, attributes: true, attributeFilter: ['class'] });
  });
  await page.reload();
  await expect(page.locator('#splash')).toHaveCount(0);
  await expect(page.locator('.item-name')).toHaveText(['חלב']);
  expect(await page.evaluate(() => window.__itemsWhenLeaving)).toBe(1);
});

test('signed out: the logo gives way to the sign-in screen', async ({ page }) => {
  await createFirstList(page, 'יציאה');
  await page.click('#listPickerBtn');
  await page.click('#signOutBtn');
  await expect(page.locator('#googleSignInBtn')).toBeVisible(); // signed out before reopening
  await page.reload();
  await expect(page.locator('#splash')).toHaveCount(0);
  await expect(page.locator('#googleSignInBtn')).toBeVisible();
});
