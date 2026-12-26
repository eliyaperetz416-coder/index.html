// Items already on a list: a bar offers once to sort them into the right departments,
// items someone moved by hand stay where they are, and a department you pick is remembered.
import { test, expect, resetEmulators, createFirstList, addItem, serverItems, putItems, openEditor, groupNameOf } from './fixtures.mjs';

test.beforeEach(async () => { await resetEmulators(); });

const byName = (items) => Object.fromEntries(items.map((i) => [i.name, i.catKey]));

async function freshStart(page) {
  // The items arrive one by one; start again as if they had been there all along.
  await page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith('recategorized:')).forEach((k) => localStorage.removeItem(k)));
  await page.reload();
}

const OLD_ITEMS = [
  { id: 'a', name: 'פסטה', catKey: 'other' },          // the old version did not know it
  { id: 'b', name: 'שמפו', catKey: 'clean' },          // the old version's guess
  { id: 'c', name: 'גזר קפוא', catKey: 'veg' },        // the old version's guess
  { id: 'd', name: 'חלב', catKey: 'snacks' },          // someone moved it by hand
];

test('a bar offers once to sort old items; hand-moved ones stay; undo puts them back', async ({ page }) => {
  const id = await createFirstList(page, 'סידור');
  await putItems(id, OLD_ITEMS);
  await freshStart(page);

  await expect(page.locator('#resortBar')).toBeVisible();
  await expect(page.locator('#resortText')).toHaveText('3 מוצרים ברשימה לא במחלקה הנכונה. לסדר אותם?');
  await page.click('#resortBtn');
  await expect(page.locator('#resortBar')).toBeHidden();
  await expect(page.locator('#toastText')).toHaveText('3 מוצרים סודרו');
  await expect.poll(async () => byName(await serverItems(id))).toEqual({
    'פסטה': 'pantry', 'שמפו': 'care', 'גזר קפוא': 'frozen', 'חלב': 'snacks',
  });
  await expect(groupNameOf(page, 'פסטה')).toHaveText('מזווה');

  await page.click('#toastAction');
  await expect.poll(async () => byName(await serverItems(id))).toEqual({
    'פסטה': 'other', 'שמפו': 'clean', 'גזר קפוא': 'veg', 'חלב': 'snacks',
  });

  // Asked only once: not again after a reload.
  await page.reload();
  await page.locator('.item-name', { hasText: 'פסטה' }).waitFor();
  await page.waitForTimeout(1000);
  await expect(page.locator('#resortBar')).toBeHidden();
});

test('"no thanks" leaves everything as it is and is not asked again', async ({ page }) => {
  const id = await createFirstList(page, 'בלי');
  await putItems(id, OLD_ITEMS);
  await freshStart(page);
  await page.click('#resortLaterBtn');
  await expect(page.locator('#resortBar')).toBeHidden();
  await page.reload();
  await page.locator('.item-name', { hasText: 'פסטה' }).waitFor();
  await page.waitForTimeout(1000);
  await expect(page.locator('#resortBar')).toBeHidden();
  expect(byName(await serverItems(id))['פסטה']).toBe('other');
});

test('a department picked by hand is remembered for the next time', async ({ page }) => {
  const id = await createFirstList(page, 'לומד');
  await addItem(page, 'במבה');
  await openEditor(page, 'במבה');
  await page.selectOption('#editCategory', 'other');
  await page.click('#editSaveBtn');
  await expect.poll(async () => (await serverItems(id))[0].catKey).toBe('other');

  await page.locator('.item', { hasText: 'במבה' }).locator('.delete-btn').click();
  await expect.poll(async () => (await serverItems(id)).length).toBe(0);
  await addItem(page, 'במבה');
  await expect.poll(async () => (await serverItems(id)).map((i) => i.catKey)).toEqual(['other']);
});
