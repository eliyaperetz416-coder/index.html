// The one-time re-sort of existing items, and "learns from you".
import { test } from 'node:test';
import assert from 'node:assert/strict';

const store = new Map();
globalThis.localStorage = {
  getItem: (k) => (store.has(k) ? store.get(k) : null),
  setItem: (k, v) => store.set(k, String(v)),
  removeItem: (k) => store.delete(k),
};
globalThis.window = globalThis.window || {};
await import('./_load-words.mjs');
const { state } = await import('../../js/state.js');
const { plannedChanges, recategorizeOnce } = await import('../../js/recategorize.js');
const { LEGACY_WORDS, ORIGINAL_WORDS } = await import('../../js/recategorize-legacy.js');
const { rememberCategory, rememberedCategory } = await import('../../js/learned.js');
const { guessCategoryKey } = await import('../../js/category.js');

state.lang = 'he';
const plan = (items) => plannedChanges(items, LEGACY_WORDS, ORIGINAL_WORDS);

test('items left where an old version put them move; hand-moved ones stay', () => {
  const pasta = guessCategoryKey('פסטה', 'he');
  assert.notEqual(pasta, 'other', 'the new words know pasta');
  const items = [
    { id: 'a', name: 'פסטה', catKey: 'other' },        // old version did not know it
    { id: 'b', name: 'פסטה', catKey: 'snacks' },       // someone moved it by hand: stays
    { id: 'c', name: 'חלב', catKey: 'dairy' },         // already right
    { id: 'd', name: 'מתנה לסבתא', catKey: 'other' },  // the new words do not know it either
  ];
  assert.deepEqual(plan(items), [{ id: 'a', catKey: pasta }]);
});

test('an item where the very first version put it ("includes" matching) also moves', () => {
  // The first version found "חלב" inside "חלבון" and put protein bars in dairy.
  const next = guessCategoryKey('חטיף חלבון', 'he');
  const changes = plan([{ id: 'p', name: 'חטיף חלבון', catKey: 'dairy' }]);
  if (next === 'dairy' || next === 'other') assert.deepEqual(changes, []);
  else assert.deepEqual(changes, [{ id: 'p', catKey: next }]);
});

test('nothing moves into "other", and broken entries are skipped', () => {
  assert.deepEqual(plan([{ id: 'x', name: 'זזזזז', catKey: 'dairy' }, { id: 'y', name: 42 }, null]), []);
});

test('runs once per list: a second call writes nothing', async () => {
  const writes = [];
  const write = async (listId, changes) => { writes.push([listId, changes]); };
  const items = [{ id: 'a', name: 'פסטה', catKey: 'other' }];
  await recategorizeOnce('L1', items, write);
  await recategorizeOnce('L1', items, write);
  assert.equal(writes.length, 1);
  await recategorizeOnce('L2', [], write); // an empty list is not marked as done
  assert.equal(store.get('recategorized:v1:L2'), undefined);
});

test('a failed save is tried again next time', async () => {
  let calls = 0;
  const failing = async () => { calls++; throw new Error('offline'); };
  await recategorizeOnce('L3', [{ id: 'a', name: 'פסטה', catKey: 'other' }], failing);
  assert.equal(store.get('recategorized:v1:L3'), undefined);
  await recategorizeOnce('L3', [{ id: 'a', name: 'פסטה', catKey: 'other' }], async () => { calls++; });
  assert.equal(calls, 2);
  assert.equal(store.get('recategorized:v1:L3'), '1');
});

test('a department chosen by hand is remembered by name and wins over the guess', () => {
  assert.equal(rememberedCategory('חומוס'), null);
  rememberCategory('  חומוס ', 'pantry');
  assert.equal(rememberedCategory('חומוס'), 'pantry');
  rememberCategory('חומוס', 'nonsense');
  assert.equal(rememberedCategory('חומוס'), 'other');
  rememberCategory('פסטה', 'snacks');
  assert.deepEqual(plan([{ id: 'a', name: 'פסטה', catKey: 'other' }]), [{ id: 'a', catKey: 'snacks' }]);
});
