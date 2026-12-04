// Opening the app when signed in shows only the logo until the list is ready, never the
// sign-in button for a moment (eliya, 2026-12-04, from the home screen on the iPhone).
import { test, expect, resetEmulators, createFirstList } from './fixtures.mjs';

test.beforeEach(async () => { await resetEmulators(); });

test('signed in last time: the sign-in button stays hidden while opening, then the list shows', async ({ page }) => {
  await createFirstList(page, 'פתיחה');
  await page.addInitScript(() => {
    document.addEventListener('DOMContentLoaded', () => {
      const btn = document.getElementById('googleSignInBtn');
      window.__btnAtStart = getComputedStyle(btn).visibility;
    });
  });
  await page.reload();
  await expect(page.locator('#headerTitle')).toContainText('פתיחה');
  expect(await page.evaluate(() => window.__btnAtStart)).toBe('hidden');

  // After signing out the next opening shows the sign-in button as usual.
  await page.click('#listPickerBtn');
  await page.click('#signOutBtn');
  await expect(page.locator('#googleSignInBtn')).toBeVisible();
  await page.reload();
  await expect(page.locator('#googleSignInBtn')).toBeVisible();
  expect(await page.evaluate(() => window.__btnAtStart)).toBe('visible');
});
