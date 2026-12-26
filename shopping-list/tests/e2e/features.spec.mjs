// Pasting a whole list, "added by", the invite button, and quick-add only on an empty list.
import { devices } from '@playwright/test';
import { test, expect, resetEmulators, routeFirebase, signInAs, answerFirstRun, createFirstList, addItem, readListDoc, serverItems, putItems, putHistory } from './fixtures.mjs';

const DAY = 86400000;
test.beforeEach(async () => { await resetEmulators(); });

async function paste(page, text) {
  await page.locator('#itemInput').evaluate((el, text) => {
    const data = new DataTransfer();
    data.setData('text/plain', text);
    el.dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true }));
  }, text);
}

test('pasting a list from WhatsApp adds one item per line, in its aisle, with one undo', async ({ page }) => {
  const id = await createFirstList(page, 'הדבקה');
  await expect(page.locator('.empty-tip')).toContainText('להדביק');
  await addItem(page, 'חלב');
  await paste(page, '- חלב\n• לחם\n1. עגבניות\n\n☐ לחם');
  await expect(page.locator('#toastText')).toHaveText('נוספו 2 פריטים');
  await expect(page.locator('#itemInput')).toHaveValue('');
  await expect(page.locator('.item-name')).toHaveText(['חלב', 'לחם', 'עגבניות']);
  await expect.poll(async () => (await serverItems(id)).map((i) => `${i.name}:${i.catKey}`).sort()).toEqual(['חלב:dairy', 'לחם:bakery', 'עגבניות:veg']);

  await page.click('#toastAction');
  await expect(page.locator('.item-name')).toHaveText(['חלב']);
});

test('pasting a single line just fills the box', async ({ page }) => {
  await createFirstList(page, 'שורה');
  await page.locator('#itemInput').focus();
  await paste(page, 'גבינה');
  await expect(page.locator('.item')).toHaveCount(0);
});

test('on a shared list, items show who added them; my own items do not', async ({ page, browser }) => {
  const id = await createFirstList(page, 'משותפת', 'u-a');
  await addItem(page, 'חלב');
  const { code } = await readListDoc(page, id);

  const ctx = await browser.newContext({ ...devices['Pixel 7'], baseURL: 'http://127.0.0.1:5173' });
  await routeFirebase(ctx);
  const guest = await ctx.newPage();
  await guest.goto('/');
  await signInAs(guest, 'u-b', 'b@example.com', { answerQuestions: false });
  await guest.evaluate(async () => {
    const { updateProfile } = window.__fb.auth;
    await updateProfile(window.FB.auth.currentUser, { displayName: 'דנה כהן' });
  });
  await guest.reload();
  await expect(guest.locator('#profileName')).toHaveValue('דנה כהן'); // filled in from Google
  await answerFirstRun(guest);
  await guest.fill('#welcomeJoinInput', code);
  await guest.click('#welcomeJoinBtn');
  await expect(guest.locator('.item-name')).toHaveText(['חלב']);
  await guest.fill('#itemInput', 'לחם');
  await guest.click('#addBtn');
  await guest.click('#editSaveBtn');

  await expect(page.locator('.item', { hasText: 'לחם' }).locator('.item-by')).toHaveText('נוסף ע״י דנה');
  await expect(page.locator('.item', { hasText: 'חלב' }).locator('.item-by')).toHaveCount(0);
  await expect(guest.locator('.item', { hasText: 'לחם' }).locator('.item-by')).toHaveCount(0);
  await ctx.close();
});

test('the invite button in the header opens the share sheet with the join link', async ({ page }) => {
  await page.addInitScript(() => { navigator.share = async (data) => { window.__shared = data; }; });
  const id = await createFirstList(page, 'הזמנה');
  const { code } = await readListDoc(page, id);
  await expect(page.locator('#inviteBtn')).toHaveAttribute('aria-label', 'הזמנה לרשימה');
  await page.click('#inviteBtn');
  await expect.poll(() => page.evaluate(() => window.__shared?.text)).toContain(`join=${code}`);
});

test('"quick add" suggestions show only while nothing is left to buy', async ({ page }) => {
  const id = await createFirstList(page, 'הצעות');
  const now = Date.now();
  await putHistory(id, [40, 30, 20, 10].map((d) => ({ name: 'חלב', catKey: 'dairy', timestamp: now - d * DAY })));
  await expect(page.locator('#suggestionsCard')).toBeVisible();
  await putItems(id, [{ id: 'x', name: 'לחם', catKey: 'bakery' }]);
  await expect(page.locator('.item')).toHaveCount(1);
  await expect(page.locator('#suggestionsCard')).toBeHidden();
  await page.locator('.item .checkbox').click();
  await expect(page.locator('#suggestionsCard')).toBeVisible();
});

test('the X on an item deletes it, and undo brings it back', async ({ page }) => {
  const id = await createFirstList(page, 'איקס');
  await addItem(page, 'ביצים');
  const x = page.locator('.item .delete-btn');
  await expect(x).toHaveAttribute('aria-label', 'מחיקה: ביצים');
  const box = await x.boundingBox();
  expect(box.width).toBeGreaterThanOrEqual(44);
  await x.click();
  await expect(page.locator('.item')).toHaveCount(0);
  await expect.poll(async () => (await serverItems(id)).length).toBe(0);
  await expect(page.locator('#toastText')).toHaveText('הפריט נמחק');
  await page.click('#toastAction');
  await expect(page.locator('.item-name')).toHaveText(['ביצים']);
});

test('a list I created can be deleted straight from the lists screen', async ({ page }) => {
  const first = await createFirstList(page, 'ראשונה');
  await page.click('#listPickerBtn');
  await page.fill('#newListNameInput', 'למחיקה');
  await page.click('#createListBtn');
  await expect(page.locator('.list-picker-item')).toHaveCount(2);
  const row = page.locator('.list-picker-item', { hasText: 'למחיקה' });
  await expect(row.locator('.list-picker-remove')).toHaveAttribute('aria-label', 'מחק את הרשימה: למחיקה');

  await row.locator('.list-picker-remove').click();
  await expect(page.locator('#confirmText')).toContainText('למחוק את "למחיקה"');
  await page.click('#confirmCancel');
  await expect(page.locator('.list-picker-item')).toHaveCount(2);

  await row.locator('.list-picker-remove').click();
  await page.click('#confirmOk');
  await expect(page.locator('.list-picker-item')).toHaveCount(1);
  await expect(page.locator('.list-picker-item .list-name')).toHaveText('ראשונה');
  await page.click('#closeListPickerBtn');
  await expect(page.locator('#headerTitle')).toContainText('ראשונה');
  expect(await readListDoc(page, first)).not.toBeNull();
});
