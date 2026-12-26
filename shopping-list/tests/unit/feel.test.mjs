import { test } from 'node:test';
import assert from 'node:assert/strict';
import { categoryIcon, uiIcon, CATEGORY_ICON_KEYS } from '../../js/icons.js';
import { CATEGORY_COLORS } from '../../js/category.js';
import { isUrgent, finishedShopping, resolveTheme, THEMES, itemChanges, REMOVE } from '../../js/model.js';

test('every category has its own drawn icon, and unknown keys get the "other" one', () => {
  assert.deepEqual([...CATEGORY_ICON_KEYS].sort(), Object.keys(CATEGORY_COLORS).sort());
  for (const key of CATEGORY_ICON_KEYS) assert.match(categoryIcon(key), /^<svg class="cat-icon"[^>]*aria-hidden="true"/);
  assert.equal(categoryIcon('<img src=x onerror=alert(1)>'), categoryIcon('other'));
  assert.equal(categoryIcon('__proto__'), categoryIcon('other'));
});

test('interface icons are drawn in the text colour and an unknown name draws nothing', () => {
  assert.match(uiIcon('plus'), /stroke="currentColor"/);
  assert.doesNotMatch(uiIcon('nope'), /<path/);
});

test('"urgent" is one switch: only the top level of the old three counts', () => {
  assert.equal(isUrgent({ urgency: 'high' }), true);
  assert.equal(isUrgent({ urgency: 'medium' }), false);
  assert.equal(isUrgent({ urgency: 'low' }), false);
  assert.equal(isUrgent({}), false);
});

test('leaving the switch off keeps an old level; switching it off clears "urgent"', () => {
  const item = { name: 'x', catKey: 'other', urgency: 'medium' };
  assert.deepEqual(itemChanges(item, { name: 'x', catKey: 'other', urgency: undefined }), {});
  assert.deepEqual(itemChanges({ ...item, urgency: 'high' }, { name: 'x', catKey: 'other', urgency: 'none' }), { urgency: REMOVE });
  assert.deepEqual(itemChanges(item, { name: 'x', catKey: 'other', urgency: 'high' }), { urgency: 'high' });
});

test('the celebration is for the tick that empties the list, not for an empty or already done list', () => {
  assert.equal(finishedShopping(1, 0, 5), true);
  assert.equal(finishedShopping(2, 1, 5), false);
  assert.equal(finishedShopping(0, 0, 5), false);  // already all bought
  assert.equal(finishedShopping(1, 0, 0), false);  // the last item was deleted, not bought
});

test('the theme follows the phone by default; a saved choice wins; junk falls back to automatic', () => {
  assert.deepEqual(THEMES, ['auto', 'light', 'dark']);
  assert.equal(resolveTheme(null, true), 'dark');
  assert.equal(resolveTheme(null, false), 'light');
  assert.equal(resolveTheme('auto', true), 'dark');
  assert.equal(resolveTheme('light', true), 'light');
  assert.equal(resolveTheme('dark', false), 'dark');
  assert.equal(resolveTheme('purple', false), 'light');
});
