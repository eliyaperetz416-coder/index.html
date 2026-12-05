import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newHabit } from '../js/core/habits.js';
import { slipsOf, daysClean, longestClean, slipCounts, addSlip, removeSlip, timeClean, slippedOn } from '../js/features/quit/logic.js';

const quit = newHabit({ id: 'q', kind: 'quit', createdAt: '2026-11-01' });
const T = '2026-12-05';

test('quit: no slips counts days since the start', () => {
  assert.equal(daysClean(quit, [], T), 34);
  assert.equal(longestClean(quit, [], T), 34);
});

test('quit: days clean restart from the last slip; longest keeps the best run', () => {
  let d = { slips: {} };
  d = addSlip(d, 'q', { day: '2026-11-20', at: '2026-11-20T21:00:00.000Z' });
  d = addSlip(d, 'q', { day: '2026-11-03', at: '2026-11-03T10:00:00.000Z' });
  const s = slipsOf(d, 'q');
  assert.deepEqual(s.map((x) => x.day), ['2026-11-03', '2026-11-20']); // sorted
  assert.equal(daysClean(quit, s, T), 15);
  assert.equal(longestClean(quit, s, T), 17); // 3 -> 20 nov
  assert.ok(slippedOn(s, '2026-11-20'));
  const c = slipCounts(s, T);
  assert.equal(c.total, 2);
  assert.equal(c.month, 1); // last 30 days: from 6 nov
  assert.equal(c.week, 0);
  const after = removeSlip(d, 'q', '2026-11-20T21:00:00.000Z');
  assert.equal(slipsOf(after, 'q').length, 1);
  assert.equal(slipsOf(d, 'q').length, 2, 'removeSlip does not mutate');
});

test('quit: slip today means zero days clean, time clean counts hours', () => {
  const s = [{ day: T, at: '2026-12-05T08:00:00.000Z' }];
  assert.equal(daysClean(quit, s, T), 0);
  assert.deepEqual(timeClean(quit, s, new Date('2026-12-06T11:30:00.000Z')), { days: 1, hours: 3 });
});
