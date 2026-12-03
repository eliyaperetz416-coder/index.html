// Project rule 12: whoever has not updated must see the new version with a way to
// install it. Here the offline copy (service worker) is on, unlike the other tests.
import { test, expect } from './fixtures.mjs';

test.use({ serviceWorkers: 'allow' });

const release = (on) => fetch(`http://127.0.0.1:5173/__test/release?on=${on ? 1 : 0}`);
test.beforeEach(async () => { await release(false); });
test.afterEach(async () => { await release(false); });

async function installedApp(page) {
  await page.goto('/');
  await page.waitForFunction(async () => (await navigator.serviceWorker.ready).active?.state === 'activated');
  await page.reload(); // now the page runs from the offline copy
  await page.waitForFunction(() => !!navigator.serviceWorker.controller);
  await expect(page.locator('#loginTitle')).toBeVisible();
}

test('the app keeps a copy for offline use, and the first install does not show "new version"', async ({ page }) => {
  await installedApp(page);
  await expect(page.locator('#updateBar')).toBeHidden();
  const cached = await page.evaluate(async () => (await (await caches.open((await caches.keys())[0])).keys()).length);
  expect(cached).toBeGreaterThan(40);
});

test('a new release shows "a new version is ready"; tapping install loads it', async ({ page }) => {
  await installedApp(page);
  const before = await page.evaluate(async () => (await import('./js/pwa.js')).APP_VERSION);

  await release(true);
  // Coming back to the app looks for a new version (as does the hourly check).
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await expect(page.locator('#updateBar')).toBeVisible({ timeout: 20_000 });
  await expect(page.locator('#updateText')).toHaveText('יש גרסה חדשה של האפליקציה');

  await Promise.all([page.waitForEvent('load'), page.click('#updateBtn')]);
  await expect(page.locator('#updateBar')).toBeHidden();
  const after = await page.evaluate(async () => (await import('./js/pwa.js')).APP_VERSION);
  expect(after).toBe(`${before}-next`);
});

test('"check for updates" in Settings finds a waiting version too', async ({ page }) => {
  await installedApp(page);
  await release(true);
  await page.evaluate(async () => (await navigator.serviceWorker.getRegistration()).update());
  await page.waitForFunction(async () => !!(await navigator.serviceWorker.getRegistration()).waiting);
  // Hide the bar as if it had not been noticed, then ask from Settings.
  await page.evaluate(() => { document.getElementById('updateBar').hidden = true; });
  await page.evaluate(() => document.getElementById('checkUpdateBtn').click());
  await expect(page.locator('#updateBar')).toBeVisible();
});

test('the privacy and accessibility pages open and also work offline', async ({ page, context }) => {
  await installedApp(page);
  await page.click('#loginPrivacyLink');
  await expect(page.locator('h1')).toHaveText('מדיניות פרטיות');
  await page.click('.back');
  await expect(page.locator('#loginTitle')).toBeVisible();
  await context.setOffline(true);
  await page.goto('/accessibility.html');
  await expect(page.locator('h1')).toHaveText('הצהרת נגישות');
  await context.setOffline(false);
});
