import { test, expect, resetEmulators, createFirstList, putItems } from './fixtures.mjs';
const OUT = process.env.SHOTS;
test.skip(!OUT, 'screenshots only on request');
for (const [w, h] of [[390, 844], [768, 1024], [1440, 900]]) {
  for (const scheme of ['light', 'dark']) {
    test(`shot ${w} ${scheme}`, async ({ page }) => {
      await resetEmulators();
      await page.setViewportSize({ width: w, height: h });
      await page.emulateMedia({ colorScheme: scheme });
      const id = await createFirstList(page, 'הבית');
      await putItems(id, [
        { id: '1', name: 'חלב 3%', catKey: 'dairy', quantity: '2 קרטונים' },
        { id: '2', name: 'גבינה צהובה', catKey: 'dairy', urgency: 'high' },
        { id: '3', name: 'לחם מחמצת', catKey: 'bakery' },
        { id: '4', name: 'עגבניות', catKey: 'veg', note: 'לסלט' },
        { id: '5', name: 'מלפפונים', catKey: 'veg' },
        { id: '6', name: 'בננות', catKey: 'fruit' },
        { id: '7', name: 'אקונומיקה', catKey: 'clean' },
        { id: '8', name: 'קפה', catKey: 'drinks', bought: true, boughtAt: Date.now() },
      ]);
      await expect(page.locator('.item')).toHaveCount(8);
      await page.waitForTimeout(400);
      await page.screenshot({ path: `${OUT}/list-${w}-${scheme}.png` });
      if (w === 390) {
        await page.click('#settingsBtn'); await page.waitForTimeout(400);
        await page.screenshot({ path: `${OUT}/settings-${scheme}.png` });
        await page.click('#closeSettingsBtn');
        await page.locator('.item', { hasText: 'גבינה' }).locator('.item-main').click(); await page.waitForTimeout(400);
        await page.screenshot({ path: `${OUT}/edit-${scheme}.png` });
      }
    });
  }
}
