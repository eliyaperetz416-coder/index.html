// Items already on a list are re-sorted into the new departments once, items someone
// moved by hand stay where they are, and a department you pick is remembered.
import { test, expect, resetEmulators, createFirstList, addItem, serverItems, putItems, openEditor, groupNameOf } from './fixtures.mjs';

test.beforeEach(async () => { await resetEmulators(); });

const byName = (items) => Object.fromEntries(items.map((i) => [i.name, i.catKey]));

test('old items move to the right department once, hand-moved ones stay', async ({ page }) => {
  const id = await createFirstList(page, 'סידור');
  await putItems(id, [
    { id: 'a', name: 'פסטה', catKey: 'other' },          // the old version did not know it
    { id: 'b', name: 'שמפו', catKey: 'clean' },          // the old version's guess
    { id: 'c', name: 'גזר קפוא', catKey: 'veg' },     // the old version's guess
    { id: 'd', name: 'חלב', catKey: 'snacks' },          // someone moved it by hand
  ]);
  // The items above arrive one by one; start again as if they had been there all along.
  await page.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith('recategorized:')).forEach((k) => localStorage.removeItem(k)));
  await page.reload();
  await expect.poll(async () => byName(await serverItems(id))).toEqual({
    'פסטה': 'pantry', 'שמפו': 'care', 'גזר קפוא': 'frozen', 'חלב': 'snacks',
  });
  await expect(groupNameOf(page, 'פסטה')).toHaveText('מזווה');

  // Only once per list: an item put back by hand is not moved again.
  await putItems(id, [{ id: 'a', name: 'פסטה', catKey: 'other', createdAt: 0 }]);
  await page.reload();
  await page.locator('.item-name', { hasText: 'פסטה' }).waitFor();
  await page.waitForTimeout(1000);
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
