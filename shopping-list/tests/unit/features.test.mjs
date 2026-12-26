import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parsePastedList, addedByName, MAX_PASTED_ITEMS } from '../../js/model.js';

test('a pasted list becomes one name per line, without bullets, numbers or tick boxes', () => {
  const text = 'רשימה:\n- חלב\n• לחם\n1. ביצים\n2) עגבניות\n☐ קפה\n✅ סוכר\n[ ] אורז\n\n   \n* גבינה';
  assert.deepEqual(parsePastedList(text), ['רשימה:', 'חלב', 'לחם', 'ביצים', 'עגבניות', 'קפה', 'סוכר', 'אורז', 'גבינה']);
});

test('one line is an ordinary paste; repeats and what is already waiting are skipped', () => {
  assert.equal(parsePastedList('חלב'), null);
  assert.equal(parsePastedList('חלב\n\n'), null);
  assert.equal(parsePastedList(undefined), null);
  assert.deepEqual(parsePastedList('Milk\nmilk\nBread\nEggs', ['eggs']), ['Milk', 'Bread']);
});

test('names keep their numbers inside, are cut at 100 characters and at most 100 items come in', () => {
  assert.deepEqual(parsePastedList('חלב 3%\n2 קרטוני ביצים'), ['חלב 3%', '2 קרטוני ביצים']);
  assert.deepEqual(parsePastedList('[x] Xylitol\nxanthan'), ['Xylitol', 'xanthan']);
  assert.equal(parsePastedList(`${'א'.repeat(150)}\nב`)[0].length, 100);
  const many = Array.from({ length: 150 }, (_, i) => `פריט ${i}`).join('\n');
  assert.equal(parsePastedList(many).length, MAX_PASTED_ITEMS);
});

test('"added by" shows another member\'s first name, never mine or an unknown one', () => {
  const names = { me: 'Eliya P', dana: 'דנה כהן', bad: 42 };
  assert.equal(addedByName({ createdBy: 'dana' }, 'me', names), 'דנה');
  assert.equal(addedByName({ createdBy: 'me' }, 'me', names), '');
  assert.equal(addedByName({ createdBy: 'ghost' }, 'me', names), '');
  assert.equal(addedByName({ createdBy: 'bad' }, 'me', names), '');
  assert.equal(addedByName({ createdBy: '__proto__' }, 'me', names), '');
  assert.equal(addedByName({}, 'me', names), '');
});
