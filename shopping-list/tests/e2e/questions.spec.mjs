// The first-run questions (name, agreement, how you heard, e-mail updates) and the
// new-item sheet with quick quantities.
import { test, expect, resetEmulators, signInAs, createFirstList, addItem, serverItems, currentUid } from './fixtures.mjs';

test.beforeEach(async () => { await resetEmulators(); });

async function readProfile(page) {
  return page.evaluate(async () => {
    const { doc, getDoc } = window.__fb.firestore;
    const snap = await getDoc(doc(window.FB.db, 'users', window.FB.auth.currentUser.uid));
    return snap.exists() ? snap.data() : null;
  });
}

test('the first sign-in asks once: agreement required, name, how you heard, updates', async ({ page }) => {
  await page.goto('/');
  await signInAs(page, 'u-q', 'q@example.com', { answerQuestions: false });
  await expect(page.locator('#profileOverlay')).toHaveClass(/show/);
  await expect(page.locator('#profileTitle')).toHaveText('ברוכים הבאים');
  await page.fill('#profileName', 'יוסי');
  await expect(page.locator('#profileSaveBtn')).toBeDisabled();     // not without the agreement
  await page.check('#profileConsent');
  await page.fill('#profileName', '   ');
  await expect(page.locator('#profileSaveBtn')).toBeDisabled();     // not without a name
  await page.fill('#profileName', 'יוסי');
  await page.selectOption('#profileHeard', 'friend');
  await page.check('#profileMarketing');
  await page.click('#profileSaveBtn');
  await expect(page.locator('#profileOverlay')).not.toHaveClass(/show/);

  const saved = await readProfile(page);
  expect(saved).toMatchObject({ name: 'יוסי', heardFrom: 'friend', marketing: true });
  expect(saved.consentAt).toBeTruthy();
  expect(saved.marketingAt).toBeTruthy();

  await page.reload();
  await page.locator('#welcomeNewListInput').waitFor();
  await page.waitForTimeout(800);
  await expect(page.locator('#profileOverlay')).not.toHaveClass(/show/);
});

test('the chosen name is what other members see, and can be changed from the list menu', async ({ page }) => {
  const id = await createFirstList(page, 'שם', 'u-n');
  const uid = await currentUid(page);
  const memberName = () => page.evaluate(async ({ id, uid }) => {
    const { doc, getDoc } = window.__fb.firestore;
    return (await getDoc(doc(window.FB.db, 'lists', id))).data().memberNames?.[uid];
  }, { id, uid });
  await expect.poll(memberName).toBe('בודק');

  await page.click('#listPickerBtn');
  await page.click('#editProfileBtn');
  await expect(page.locator('#profileConsent')).toBeChecked();
  await page.fill('#profileName', 'אבא');
  await page.click('#profileSaveBtn');
  await expect.poll(memberName).toBe('אבא');
});

test('adding opens a sheet with quick quantities and a note; cancel puts the name back', async ({ page }) => {
  const id = await createFirstList(page, 'כמות');
  await page.fill('#itemInput', 'עגבניות');
  await page.click('#addBtn');
  await expect(page.locator('#itemEditTitle')).toHaveText('מוצר חדש');
  await expect(page.locator('#editDeleteBtn')).toBeHidden();
  await page.click('#qtyChips button:has-text("קילו") >> nth=-1');
  await expect(page.locator('#editQuantity')).toHaveValue('קילו');
  await page.fill('#editNote', 'בשלות');
  await page.click('#editSaveBtn');
  await expect.poll(async () => (await serverItems(id))[0]).toMatchObject({ name: 'עגבניות', quantity: 'קילו', note: 'בשלות', catKey: 'veg' });

  await page.fill('#itemInput', 'חלב');
  await page.click('#addBtn');
  await page.click('#editCancelBtn');
  await expect(page.locator('#itemInput')).toHaveValue('חלב');
  expect((await serverItems(id)).length).toBe(1);
});

test('a pasted list does not ask for each item', async ({ page }) => {
  await createFirstList(page, 'הדבקה');
  await page.locator('#itemInput').evaluate((el) => {
    const data = new DataTransfer();
    data.setData('text/plain', 'חלב\nלחם');
    el.dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true }));
  });
  await expect(page.locator('.item')).toHaveCount(2);
  await expect(page.locator('#itemEditOverlay')).not.toHaveClass(/show/);
});

test('quantity without a keyboard: plus and minus for units, a 50 gram wheel for weight', async ({ page }) => {
  const id = await createFirstList(page, 'גלגלת');
  await page.fill('#itemInput', 'גבינה');
  await page.click('#addBtn');
  await expect(page.locator('#itemEditPanel')).toBeFocused();
  expect(await page.evaluate(() => document.activeElement.tagName)).not.toBe('INPUT');

  await page.click('#qtyPlus');
  await page.click('#qtyPlus');
  await page.click('#qtyPlus');
  await page.click('#qtyMinus');
  await expect(page.locator('#qtyCount')).toHaveText('2');
  await expect(page.locator('#editQuantity')).toHaveValue('2');

  await page.click('#qtyModeWeight');
  await expect(page.locator('#qtyStepper')).toBeHidden();
  await expect(page.locator('#editQuantity')).toHaveValue('');
  await page.selectOption('#qtyWeight', '250');
  await expect(page.locator('#editQuantity')).toHaveValue('250 גרם');
  await page.selectOption('#qtyWeight', '1500');
  await expect(page.locator('#editQuantity')).toHaveValue('1.5 ק״ג');
  await page.click('#editSaveBtn');
  await expect.poll(async () => (await serverItems(id))[0]).toMatchObject({ name: 'גבינה', quantity: '1.5 ק״ג' });

  // Editing it later opens on the wheel with the same weight.
  await page.locator('.item-main').first().click();
  await expect(page.locator('#qtyWeight')).toBeVisible();
  await expect(page.locator('#qtyWeight')).toHaveValue('1500');
});
