// Drills (eliya, 2026-12-04): the worst things that can happen while people shop, and an
// intruder inside a shared list. Run five times each:
//   npx playwright test -c tests/e2e/playwright.config.mjs drills --repeat-each=5
// Any error thrown inside the app fails the drill.
import { devices } from '@playwright/test';
import {
  test, expect, resetEmulators, signInAs, answerFirstRun, routeFirebase, createFirstList, addItem,
  readListDoc, serverItems, adminList,
} from './fixtures.mjs';

test.beforeEach(async () => { await resetEmulators(); });

function watchErrors(page) {
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  return errors;
}

async function member(browser, sub, name) {
  const ctx = await browser.newContext({ ...devices['Pixel 7'], baseURL: 'http://127.0.0.1:5173' });
  await routeFirebase(ctx);
  const page = await ctx.newPage();
  const errors = watchErrors(page);
  await page.goto('/');
  await signInAs(page, sub, `${sub}@example.com`, { answerQuestions: false });
  await answerFirstRun(page, name);
  return { ctx, page, errors };
}

async function join(page, code) {
  await page.fill('#welcomeJoinInput', code);
  await page.click('#welcomeJoinBtn');
  await expect(page.locator('#welcomeScreen')).toBeHidden();
}

async function sharedList(page, browser) {
  const id = await createFirstList(page, 'בית', 'u-owner');
  const { code } = await readListDoc(page, id);
  const other = await member(browser, 'u-guest', 'דני');
  await join(other.page, code);
  return { id, other };
}

// ---------- Drill 1: the worst that can happen ----------
test('worst case: the connection drops in the middle of shopping; nothing is lost or doubled', async ({ page, context }) => {
  const errors = watchErrors(page);
  const id = await createFirstList(page, 'בלי קליטה');
  await addItem(page, 'חלב');
  await addItem(page, 'לחם');
  await context.setOffline(true);
  for (const name of ['ביצים', 'גבינה', 'עגבניות']) await addItem(page, name);
  await page.locator('.item', { hasText: 'חלב' }).locator('.checkbox').click();
  await page.locator('.item', { hasText: 'לחם' }).locator('.delete-btn').click();
  await context.setOffline(false);
  await expect.poll(async () => (await serverItems(id)).map((i) => `${i.name}:${i.bought}`).sort())
    .toEqual(['ביצים:false', 'גבינה:false', 'חלב:true', 'עגבניות:false']);
  await page.reload();
  await expect(page.locator('.item-name')).toHaveCount(4);
  expect(errors).toEqual([]);
});

test('worst case: two phones change the same item at the same moment', async ({ page, browser }) => {
  const errors = watchErrors(page);
  const { id, other } = await sharedList(page, browser);
  await addItem(page, 'חלב');
  await expect(other.page.locator('.item-name')).toHaveText(['חלב']);
  // Both tick it, then one deletes it while the other opens it to edit.
  await Promise.all([
    page.locator('.item', { hasText: 'חלב' }).locator('.checkbox').click(),
    other.page.locator('.item', { hasText: 'חלב' }).locator('.checkbox').click(),
  ]);
  await other.page.locator('.item-main').first().click();
  await page.locator('.item').first().locator('.delete-btn').click();
  await expect.poll(async () => (await serverItems(id)).length).toBeLessThanOrEqual(1);
  await other.page.click('#editSaveBtn'); // saving an item that is gone must not break anything
  await expect(page.locator('#appRoot')).toBeVisible();
  await expect(other.page.locator('#appRoot')).toBeVisible();
  await addItem(other.page, 'לחם'); // and both keep working
  await expect(page.locator('.item-name', { hasText: 'לחם' })).toBeVisible();
  expect([...errors, ...other.errors]).toEqual([]);
  await other.ctx.close();
});

test('worst case: the owner deletes the list while someone is looking at it', async ({ page, browser }) => {
  const errors = watchErrors(page);
  const { other } = await sharedList(page, browser);
  await addItem(page, 'חלב');
  await expect(other.page.locator('.item-name')).toHaveText(['חלב']);
  await page.click('#listPickerBtn');
  await page.click('#manageListBtn');
  await page.click('#deleteListBtn');
  await page.click('#confirmOk');
  await expect(other.page.locator('#welcomeScreen')).toBeVisible();
  await expect(page.locator('#welcomeScreen')).toBeVisible();
  expect([...errors, ...other.errors]).toEqual([]);
  await other.ctx.close();
});

test('worst case: very long, odd and mixed text, and a huge pasted list', async ({ page }) => {
  const errors = watchErrors(page);
  const id = await createFirstList(page, 'קיצון');
  const odd = ['א'.repeat(200), '🥛🍞🧀 חלב milk حليب 牛奶', '<b>לא מודגש</b> & "גרשיים" \' ', '   רווחים   '];
  for (const name of odd) await addItem(page, name);
  await expect(page.locator('.item-name')).toHaveCount(4);
  await expect(page.locator('.item-name', { hasText: '<b>לא מודגש</b>' })).toBeVisible();
  // 150 lines pasted at once.
  const lines = Array.from({ length: 150 }, (_, i) => `מוצר ${i + 1}`).join('\n');
  await page.locator('#itemInput').evaluate((el, text) => {
    const data = new DataTransfer();
    data.setData('text/plain', text);
    el.dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true }));
  }, lines);
  await expect.poll(async () => (await serverItems(id)).length, { timeout: 20000 }).toBeGreaterThan(100);
  await expect(page.locator('#appRoot')).toBeVisible();
  expect(errors).toEqual([]);
});

test('worst case: the server refuses every save; the user is told and nothing breaks', async ({ page }) => {
  const errors = watchErrors(page);
  await createFirstList(page, 'שרת');
  await page.evaluate(() => {
    const no = () => Promise.reject({ code: 'unavailable' });
    window.FB.setDoc = no; window.FB.updateDoc = no; window.FB.deleteDoc = no;
  });
  await page.fill('#itemInput', 'חלב');
  await page.click('#addBtn');
  await page.click('#editSaveBtn');
  await expect(page.locator('#toast')).toContainText('השינוי לא נשמר');
  await expect(page.locator('#appRoot')).toBeVisible();
  expect(errors).toEqual([]);
});

// ---------- Drill 3 in the app: an intruder inside a shared list ----------
test('intruder: the owner removes them; their phone loses the list and the old code stops working', async ({ page, browser }) => {
  const errors = watchErrors(page);
  const { id, other } = await sharedList(page, browser);
  const oldCode = (await readListDoc(page, id)).code;
  await addItem(other.page, 'משהו חשוד');

  await page.click('#listPickerBtn');
  await page.click('#manageListBtn');
  await expect(page.locator('.member-remove')).toHaveCount(1); // the owner is not removable
  await page.click('.member-remove');
  await expect(page.locator('#confirmText')).toContainText('דני');
  await page.click('#confirmOk');
  await expect(page.locator('#toastText')).toContainText('דני');

  // Their phone drops the list at once.
  await expect(other.page.locator('#welcomeScreen')).toBeVisible();
  await expect.poll(async () => (await readListDoc(page, id)).members.length).toBe(1);
  const list = await readListDoc(page, id);
  expect(list.code).not.toBe(oldCode);
  expect(list.memberNames?.['u-guest']).toBeUndefined();
  // The old code no longer gets them back in.
  await other.page.fill('#welcomeJoinInput', oldCode);
  await other.page.click('#welcomeJoinBtn');
  await expect(other.page.locator('#welcomeJoinError')).not.toHaveText('');
  expect((await adminList('joinCodes')).map((c) => c.id)).not.toContain(oldCode);
  expect([...errors, ...other.errors]).toEqual([]);
  await other.ctx.close();
});

test('intruder: a member sees no remove buttons and cannot remove anyone', async ({ page, browser }) => {
  const { other } = await sharedList(page, browser);
  await other.page.click('#listPickerBtn');
  await other.page.click('#manageListBtn');
  await expect(other.page.locator('#memberList li')).toHaveCount(2);
  await expect(other.page.locator('.member-remove')).toHaveCount(0);
  await other.ctx.close();
});
