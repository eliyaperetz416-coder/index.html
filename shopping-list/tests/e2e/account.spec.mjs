// Settings → "delete my account" and the legal pages.
import { devices } from '@playwright/test';
import { test, expect, resetEmulators, routeFirebase, createFirstList, addItem, readListDoc, adminGet, adminList, currentUid } from './fixtures.mjs';

test.beforeEach(async () => { await resetEmulators(); });

async function accounts() {
  const res = await fetch('http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/projects/demo-shopping-list/accounts:query', {
    method: 'POST', headers: { Authorization: 'Bearer owner', 'content-type': 'application/json' }, body: '{}',
  });
  return (await res.json()).userInfo || [];
}

test('deleting the account removes my own lists for everyone, leaves the others, and signs me out', async ({ page, browser }) => {
  // Someone else's list that I joined.
  const ctx = await browser.newContext({ ...devices['Pixel 7'], baseURL: 'http://127.0.0.1:5173' });
  await routeFirebase(ctx);
  const other = await ctx.newPage();
  const theirs = await createFirstList(other, 'של דנה', 'u-dana');
  const { code } = await readListDoc(other, theirs);

  const danaUid = await currentUid(other);
  const mine = await createFirstList(page, 'שלי', 'u-me');
  const myUid = await currentUid(page);
  await addItem(page, 'חלב');
  await page.click('#listPickerBtn');
  await page.fill('#joinCodeInput', code);
  await page.click('#joinListBtn');
  await expect.poll(async () => (await adminGet(`lists/${theirs}`)).members).toContain(myUid);
  await expect.poll(async () => (await accounts()).length).toBe(2);

  await page.goto('/');
  await page.click('#settingsBtn');
  await page.click('#deleteAccountBtn');
  await expect(page.locator('#confirmText')).toContainText('אי אפשר לבטל');
  await page.click('#confirmOk');

  await expect(page.locator('#loginScreen')).toBeVisible();
  await expect.poll(async () => adminGet(`lists/${mine}`)).toBeNull();
  await expect.poll(async () => (await adminList(`lists/${mine}/items`)).length).toBe(0);
  await expect.poll(async () => (await adminGet(`lists/${theirs}`)).members).toEqual([danaUid]);
  expect(await adminGet(`lists/${theirs}/joins/${myUid}`)).toBeNull();
  await expect.poll(async () => (await accounts()).map((a) => a.localId)).toEqual([danaUid]);
  await ctx.close();
});

test('cancelling keeps everything', async ({ page }) => {
  const mine = await createFirstList(page, 'שלי', 'u-me');
  await page.click('#settingsBtn');
  await page.click('#deleteAccountBtn');
  await page.click('#confirmCancel');
  await expect(page.locator('#appRoot')).toBeVisible();
  expect(await adminGet(`lists/${mine}`)).not.toBeNull();
});

test('settings show the version, the legal pages and the update check', async ({ page }) => {
  await createFirstList(page, 'הגדרות', 'u-me');
  await page.click('#settingsBtn');
  await expect(page.locator('#versionText')).toHaveText(/^גרסה \d{4}\.\d{2}\.\d{2}-\d+$/);
  await expect(page.locator('#privacyLink')).toHaveAttribute('href', 'privacy.html');
  await expect(page.locator('#a11yLink')).toHaveAttribute('href', 'accessibility.html');
  await page.click('#checkUpdateBtn'); // no offline copy in these tests: "you are up to date"
  await expect(page.locator('#toastText')).toHaveText('יש לך את הגרסה האחרונה');
  await page.click('#privacyLink');
  await expect(page.locator('h1')).toHaveText('מדיניות פרטיות');
});
