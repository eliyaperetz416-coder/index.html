// Characterisation tests: they pin down what the app does today so that the
// code can be restructured (step 2) without changing behaviour.
import { test, expect, resetEmulators, signInAs, readListDoc, createFirstList, addItem, serverItems, putItems, putHistory, openStats, closeStats, openEditor, groupNameOf } from './fixtures.mjs';

const DAY = 24 * 60 * 60 * 1000;
test.beforeEach(async () => { await resetEmulators(); });

test('signed-out visitors see only the login screen', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('#loginScreen')).toBeVisible();
  await expect(page.locator('#appRoot')).toBeHidden();
  await expect(page.locator('#loginTitle')).toHaveText('הרשימה שלי');
});

test('items are grouped by aisle under a drawn heading; bought ones gather "in the cart"', async ({ page }) => {
  await createFirstList(page, 'סדר');
  for (const name of ['לחם', 'תפוח', 'חלב']) await addItem(page, name);
  await expect(page.locator('#list .item .item-name')).toHaveText(['חלב', 'לחם', 'תפוח']);
  await expect(page.locator('.cat-header-name')).toHaveText(['חלבי', 'מאפים', 'פירות']);
  await expect(page.locator('.cat-header svg.cat-icon')).toHaveCount(3);
  await expect(page.locator('#stats')).toHaveText('0 מתוך 3 בעגלה');

  await page.locator('.item', { hasText: 'לחם' }).locator('.checkbox').click();
  await expect(page.locator('#list .item .item-name')).toHaveText(['חלב', 'תפוח', 'לחם']);
  await expect(page.locator('.bought-group .cat-header-name')).toHaveText('בעגלה');
  await expect(page.locator('.item.bought')).toHaveCount(1);
  await expect(page.locator('.item.bought .checkbox')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('#stats')).toHaveText('1 מתוך 3 בעגלה');
  await expect(groupNameOf(page, 'חלב')).toHaveText('חלבי');
});

test('an empty list invites the first item; deleting removes the item from the list and the document', async ({ page }) => {
  const id = await createFirstList(page, 'מחיקה');
  await expect(page.locator('.empty-state h2')).toHaveText('הרשימה ריקה');
  await expect(page.locator('#progressBox')).toBeHidden();
  await page.click('#emptyAddBtn');
  await expect(page.locator('#itemInput')).toBeFocused();
  await addItem(page, 'ביצים');
  await expect(page.locator('.empty-state')).toHaveCount(0);
  await openEditor(page, 'ביצים');
  await page.click('#editDeleteBtn');
  await expect(page.locator('.item')).toHaveCount(0);
  await expect(page.locator('.empty-state')).toBeVisible();
  await expect.poll(async () => (await serverItems(id)).length).toBe(0);
});

test('"urgent" is one switch in the edit sheet: tagged in words and first in its aisle', async ({ page }) => {
  const id = await createFirstList(page, 'דחיפות');
  await addItem(page, 'חלב');
  await addItem(page, 'גבינה');
  await expect(page.locator('.urgent-tag')).toHaveCount(0);

  await openEditor(page, 'גבינה');
  await expect(page.locator('#editUrgent')).not.toBeChecked();
  await page.click('label[for="editUrgent"]');
  await expect(page.locator('#editUrgent')).toBeChecked();
  await page.click('#editSaveBtn');
  await expect(page.locator('.item', { hasText: 'גבינה' }).locator('.urgent-tag')).toHaveText('דחוף');
  await expect(page.locator('.cat-group').first().locator('.item-name')).toHaveText(['גבינה', 'חלב']);
  await expect.poll(async () => (await serverItems(id)).find((i) => i.name === 'גבינה').urgency).toBe('high');
});

test('an old "almost out" level is kept when the switch is left off', async ({ page }) => {
  const id = await createFirstList(page, 'ישן');
  await putItems(id, [{ id: 'm', name: 'קמח', catKey: 'baking', urgency: 'medium' }]);
  await openEditor(page, 'קמח');
  await expect(page.locator('#editUrgent')).not.toBeChecked();
  await page.fill('#editNote', 'מלא');
  await page.click('#editSaveBtn');
  await expect.poll(async () => (await serverItems(id))[0]).toMatchObject({ note: 'מלא', urgency: 'medium' });
  await expect(page.locator('.urgent-tag')).toHaveCount(0);
});

test('pressing Enter adds an item and blank names are ignored', async ({ page }) => {
  await createFirstList(page, 'אנטר');
  await page.fill('#itemInput', '   ');
  await page.press('#itemInput', 'Enter');
  await expect(page.locator('.item')).toHaveCount(0);
  await page.fill('#itemInput', 'מלפפון');
  await page.press('#itemInput', 'Enter');
  // The new-item sheet opens without a keyboard (no field focused); a second Enter adds it as it is.
  await expect(page.locator('#itemEditPanel')).toBeFocused();
  await page.press('#itemEditPanel', 'Enter');
  await expect(page.locator('.item-name')).toHaveText(['מלפפון']);
  await expect(page.locator('#itemInput')).toHaveValue('');
});

test('"what we bought" sheet: weekly total, top category, comparison and bars', async ({ page }) => {
  const id = await createFirstList(page, 'סטטיסטיקה');
  const now = Date.now();
  const p = (name, catKey, ago) => ({ itemId: name + ago, name, catKey, timestamp: now - ago });
  await putHistory(id, [
    p('חלב', 'dairy', 1 * DAY), p('גבינה', 'dairy', 2 * DAY), p('לחם', 'bakery', 3 * DAY),
    p('חלב', 'dairy', 9 * DAY),
  ]);
  await openStats(page);
  await expect(page.locator('#statsTitle')).toHaveText('מה קנינו');
  await expect(page.locator('#statsWeekTotalValue')).toHaveText('3');
  await expect(page.locator('#statsTopCategoryValue')).toHaveText('חלבי');
  await expect(page.locator('#statsCompareBox')).toContainText('2 יותר מהשבוע שעבר');
  await expect(page.locator('.stats-bar-row')).toHaveCount(2);
  await expect(page.locator('.stats-bar-count').first()).toHaveText('2');
  await closeStats(page);
  await expect(page.locator('#itemInput')).toBeVisible();
});

test('smart suggestions offer a regularly bought item above the list and adding it marks the chip', async ({ page }) => {
  const id = await createFirstList(page, 'הצעות');
  const now = Date.now();
  await putHistory(id, [40, 30, 20, 10].map((d) => ({ name: 'חלב', catKey: 'dairy', timestamp: now - d * DAY })));
  await expect(page.locator('#suggestionsCard')).toBeVisible();
  const chip = page.locator('.suggestion-chip', { hasText: 'חלב' });
  await expect(chip).toBeVisible();
  await chip.click();
  await expect(page.locator('.item-name')).toHaveText(['חלב']);
});

test('bought items from an earlier day are cleared when the list is loaded', async ({ page }) => {
  const id = await createFirstList(page, 'ניקוי');
  const now = Date.now();
  await putItems(id, [
    { id: 'old', name: 'ישן', bought: true, boughtAt: now - 2 * DAY },
    { id: 'today', name: 'היום', bought: true, boughtAt: now },
    { id: 'open', name: 'פתוח', bought: false },
  ]);
  await expect(page.locator('.item-name')).toHaveText(['פתוח', 'היום']);
  await expect.poll(async () => (await serverItems(id)).map((i) => i.id).sort()).toEqual(['open', 'today']);
});

test('theme: automatic follows the phone; a chosen look is remembered across reloads', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' });
  await createFirstList(page, 'ערכת נושא');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await page.emulateMedia({ colorScheme: 'light' });
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');

  await page.click('#settingsBtn');
  await expect(page.locator('#themeChoice [data-theme-choice="auto"]')).toHaveAttribute('aria-checked', 'true');
  await page.click('#themeChoice [data-theme-choice="dark"]');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await expect(page.locator('#themeChoice [data-theme-choice="dark"]')).toHaveAttribute('aria-checked', 'true');
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await page.click('#settingsBtn');
  await page.click('#themeChoice [data-theme-choice="auto"]');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
});

test('languages: direction, texts, remembered across reloads', async ({ page }) => {
  await createFirstList(page, 'שפות');
  await page.click('#settingsBtn');
  const expected = { en: ['ltr', 'Settings'], ar: ['rtl', 'الإعدادات'], es: ['ltr', 'Ajustes'], fr: ['ltr', 'Paramètres'], de: ['ltr', 'Einstellungen'], ru: ['ltr', 'Настройки'], pt: ['ltr', 'Configurações'], zh: ['ltr', '设置'], hi: ['ltr', 'सेटिंग्स'], he: ['rtl', 'הגדרות'] };
  for (const [lang, [dir, title]] of Object.entries(expected)) {
    await page.selectOption('#langSelect', lang);
    await expect(page.locator('html')).toHaveAttribute('dir', dir);
    await expect(page.locator('html')).toHaveAttribute('lang', lang);
    await expect(page.locator('#settingsTitle')).toHaveText(title);
  }
  await page.selectOption('#langSelect', 'de');
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('lang', 'de');
  await expect(page.locator('html')).toHaveAttribute('dir', 'ltr');
  await expect(page.locator('#itemInput')).toHaveAttribute('placeholder', /.+/);
  expect(await page.title()).toBe('Meine Liste');
});

test('categories are guessed in the interface language', async ({ page }) => {
  await createFirstList(page, 'קטגוריה');
  await page.click('#settingsBtn');
  await page.selectOption('#langSelect', 'en');
  await page.click('#closeSettingsBtn');
  await addItem(page, 'ice cream');
  await expect(groupNameOf(page, 'ice cream')).toHaveText('Frozen');
});

test('list picker: create a second list, switch back and forth, see codes, sign out', async ({ page }) => {
  const idA = await createFirstList(page, 'רשימה א');
  await addItem(page, 'חלב');
  await page.click('#listPickerBtn');
  await expect(page.locator('.list-picker-item.active .list-name')).toHaveText('רשימה א');
  await expect(page.locator('#signedInEmail')).toHaveText('u-x@example.com');
  const { code } = await readListDoc(page, idA);
  await expect(page.locator('.list-picker-item.active .list-code')).toContainText(code);

  await page.fill('#newListNameInput', 'רשימה ב');
  await page.click('#createListBtn');
  await expect(page.locator('#headerTitle')).toContainText('רשימה ב');
  await expect(page.locator('.list-picker-item')).toHaveCount(2);
  await page.locator('.list-picker-item', { hasText: 'רשימה א' }).click();
  await expect(page.locator('#listPickerOverlay')).not.toHaveClass(/show/);
  await expect(page.locator('#headerTitle')).toContainText('רשימה א');
  await expect(page.locator('.item-name')).toHaveText(['חלב']);

  await page.click('#listPickerBtn');
  await page.click('#signOutBtn');
  await expect(page.locator('#loginScreen')).toBeVisible();
  await expect(page.locator('#appRoot')).toBeHidden();
});

test('a change made on another device shows up live', async ({ page }) => {
  const id = await createFirstList(page, 'חי');
  await putItems(id, [{ id: 'r1', name: 'נוסף מרחוק' }]);
  await expect(page.locator('.item-name')).toHaveText(['נוסף מרחוק']);
});
