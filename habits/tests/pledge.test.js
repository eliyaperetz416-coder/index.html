import { test } from 'node:test';
import assert from 'node:assert/strict';
import { strokesToPath, safePath, suggestText, pledgeOf } from '../js/features/pledge/logic.js';

test('strokes become a compact path, clamped to the box', () => {
  const d = strokesToPath([[{ x: 10.4, y: 20 }, { x: 10.6, y: 20.2 }, { x: 40, y: 60 }, { x: 400, y: -5 }]]);
  assert.equal(d, 'M10 20L40 60L300 0');
});
test('a tap becomes a dot', () => {
  assert.equal(strokesToPath([[{ x: 5, y: 5 }]]), 'M5 5L6 5');
});
test('safePath rejects anything that is not our own path', () => {
  assert.equal(safePath('M1 2L3 4'), 'M1 2L3 4');
  assert.equal(safePath('M1 2"/><script>'), '');
  assert.equal(safePath(null), '');
});
test('suggested commitment uses the habit fields', () => {
  assert.equal(suggestText({ name: 'read a little', goal: { type: 'quantity', target: 20, unit: 'pages' }, schedule: { type: 'daily' } }, 'after dinner'),
    'i will read a little (20 pages) after dinner.');
  assert.equal(suggestText({ name: 'call home', goal: { type: 'check' }, schedule: { type: 'weekly', times: 2 } }), 'i will call home, 2 days a week.');
  assert.equal(suggestText({ name: 'less scrolling', kind: 'quit', goal: { type: 'check' }, schedule: { type: 'daily' } }), 'i will keep away from scrolling, one day at a time.');
});
test('pledgeOf is null when empty', () => {
  assert.equal(pledgeOf({ ext: { pledge: { text: '', sig: '' } } }), null);
  assert.ok(pledgeOf({ ext: { pledge: { text: 'x' } } }));
});
