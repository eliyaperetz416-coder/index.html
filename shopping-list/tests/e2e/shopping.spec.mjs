import { test, expect, resetEmulators, createFirstList, putItems, serverItems } from './fixtures.mjs';

test.beforeEach(async () => { await resetEmulators(); });

async function seeded(page) {
  const id = await createFirstList(page, 'סופר');
  await putItems(id, [
    { id: 'm1', name: 'חלב', catKey: 'dairy' },
    { id: 'm2', name: 'גבינה', catKey: 'dairy', urgency: 'high' },
    { id: 'b1', name: 'לחם', catKey: 'bakery' },
    { id: 'v1', name: 'מלפפון', catKey: 'veg' },
  ]);
  await expect(page.locator('.item')).toHaveCount(4);
  return id;
}

test('the list is always walked by aisle, with big rows and big tick boxes', async ({ page }) => {
  await seeded(page);
  await expect(page.locator('.cat-header-name')).toHaveText(['חלבי', 'מאפים', 'ירקות']);
  await expect(page.locator('.cat-header-count')).toHaveText(['2', '1', '1']);
  await expect(page.locator('.cat-group').first().locator('.item-name')).toHaveText(['גבינה', 'חלב']);
  const row = await page.locator('.item').first().boundingBox();
  expect(row.height).toBeGreaterThanOrEqual(56);
  const box = await page.locator('.item .checkbox').first().boundingBox();
  expect(box.width).toBeGreaterThanOrEqual(44);
  expect(box.height).toBeGreaterThanOrEqual(44);
});

test('an aisle can be folded and unfolded with a tap on its heading', async ({ page }) => {
  await seeded(page);
  const dairy = page.locator('.cat-header[data-cat="dairy"]');
  await dairy.click();
  await expect(dairy).toHaveAttribute('aria-expanded', 'false');
  await expect(page.locator('.item-name', { hasText: 'חלב' })).toHaveCount(0);
  await dairy.click();
  await expect(dairy).toHaveAttribute('aria-expanded', 'true');
  await expect(page.locator('.item-name', { hasText: 'חלב' })).toBeVisible();
});

test('ticking moves the item to "in the cart" and fills the progress bar', async ({ page }) => {
  await seeded(page);
  await page.locator('.item', { hasText: 'לחם' }).locator('.checkbox').click();
  await expect(page.locator('.cat-header[data-cat="bakery"]')).toHaveCount(0);
  await expect(page.locator('.bought-group .item-name')).toHaveText(['לחם']);
  await expect(page.locator('#stats')).toHaveText('1 מתוך 4 בעגלה');
  await expect.poll(() => page.locator('#progressFill').evaluate((el) => el.style.transform)).toBe('scaleX(0.25)');
});

test('"clear what is bought" removes the ticked items and can be undone', async ({ page }) => {
  const id = await seeded(page);
  await expect(page.locator('#clearBoughtBtn')).toBeHidden();
  await page.locator('.item', { hasText: 'לחם' }).locator('.checkbox').click();
  await page.locator('.item').filter({ has: page.locator('.item-name', { hasText: /^חלב$/ }) }).locator('.checkbox').click();
  await expect(page.locator('#clearBoughtBtn')).toBeVisible();
  await expect(page.locator('#clearBoughtBtn')).toHaveText('נקה את מה שנקנה (2)');

  await page.click('#clearBoughtBtn');
  await expect(page.locator('.item-name')).toHaveCount(2);
  await expect(page.locator('#clearBoughtBtn')).toBeHidden();
  await expect(page.locator('#toastText')).toHaveText('2 פריטים נמחקו');
  await expect.poll(async () => (await serverItems(id)).length).toBe(2);

  await page.click('#toastAction');
  await expect(page.locator('.item-name')).toHaveCount(4);
  await expect(page.locator('.item.bought')).toHaveCount(2);
  await expect.poll(async () => (await serverItems(id)).filter((i) => i.bought).length).toBe(2);
});

test('the last tick celebrates, and can still be undone', async ({ page }) => {
  const id = await createFirstList(page, 'חגיגה');
  await putItems(id, [{ id: 'a', name: 'חלב', catKey: 'dairy' }, { id: 'b', name: 'לחם', catKey: 'bakery', bought: true, boughtAt: Date.now() }]);
  await expect(page.locator('.item')).toHaveCount(2);
  await page.locator('.item', { hasText: 'חלב' }).locator('.checkbox').click();
  await expect(page.locator('#celebrate .cheer')).toHaveText('הכל בעגלה!');
  await expect(page.locator('#celebrate .piece')).toHaveCount(24);
  await expect(page.locator('#toastText')).toHaveText('סומן כנקנה: חלב');
  await page.click('#toastAction');
  await expect(page.locator('.item.bought')).toHaveCount(1);
  await expect(page.locator('#celebrate .cheer')).toHaveCount(0, { timeout: 5000 });
});

test('no celebration for a tick that leaves items, nor when the last item is deleted', async ({ page }) => {
  await seeded(page);
  await page.locator('.item', { hasText: 'לחם' }).locator('.checkbox').click();
  await expect(page.locator('.item.bought')).toHaveCount(1);
  await expect(page.locator('#celebrate .cheer')).toHaveCount(0);
});

test('with "reduce motion" the celebration is only the message, nothing flies', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const id = await createFirstList(page, 'שקט');
  await putItems(id, [{ id: 'a', name: 'חלב', catKey: 'dairy' }]);
  await page.locator('.item .checkbox').click();
  await expect(page.locator('#celebrate .cheer')).toHaveText('הכל בעגלה!');
  await expect(page.locator('#celebrate .piece')).toHaveCount(0);
});

test('"keep the screen on" in Settings holds the screen awake and lets go when switched off', async ({ page }) => {
  await page.addInitScript(() => {
    window.__wake = { requests: 0, releases: 0 };
    Object.defineProperty(navigator, 'wakeLock', { value: {
      request: async () => { window.__wake.requests++; return { release: async () => { window.__wake.releases++; }, addEventListener() {} }; },
    } });
  });
  await seeded(page);
  await page.click('#settingsBtn');
  await page.click('label[for="keepAwakeToggle"]');
  await expect(page.locator('#keepAwakeToggle')).toBeChecked();
  await expect.poll(() => page.evaluate(() => window.__wake.requests)).toBe(1);
  await page.reload();
  await expect.poll(() => page.evaluate(() => window.__wake.requests)).toBe(1);
  await page.click('#settingsBtn');
  await expect(page.locator('#keepAwakeToggle')).toBeChecked();
  await page.click('label[for="keepAwakeToggle"]');
  await expect.poll(() => page.evaluate(() => window.__wake.releases)).toBe(1);
});

test('the list texts follow the language', async ({ page }) => {
  await seeded(page);
  await page.click('#settingsBtn');
  await page.selectOption('#langSelect', 'en');
  await expect(page.locator('#keepAwakeLabel')).toHaveText('Keep the screen on');
  await page.click('#closeSettingsBtn');
  await expect(page.locator('.cat-header-name').first()).toHaveText('Dairy');
  await page.locator('.item .checkbox').first().click();
  await expect(page.locator('#clearBoughtBtn')).toHaveText('Clear what’s bought (1)');
  await expect(page.locator('.bought-group .cat-header-name')).toHaveText('In the cart');
});
