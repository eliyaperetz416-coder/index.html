import { test } from 'node:test';
import assert from 'node:assert/strict';
import { addDays, weekStart, weekday } from '../js/core/dates.js';
import {
  newHabit, emptyLog, currentStreak, bestStreak, totalDone, mendableDay,
  settleMends, fullWeek, daySummary, keptOn, goalLabel,
} from '../js/core/habits.js';
import { createStore, memoryStorage, migrate } from '../js/core/store.js';
import { setToday } from '../js/core/dates.js';

const MON = '2026-11-02'; // a Monday
const daily = (f = {}) => newHabit({ id: 'd', createdAt: '2026-10-01', ...f });
const fill = (log, from, to, v = 1) => { for (let d = from; d <= to; d = addDays(d, 1)) log.values[d] = v; return log; };

test('dates: weeks start on monday', () => {
  assert.equal(weekday(MON), 0);
  assert.equal(weekStart('2026-11-08'), MON);
  assert.equal(addDays('2026-12-31', 1), '2027-01-01');
});

test('daily streak counts kept days and today stays open', () => {
  const h = daily();
  const log = fill(emptyLog(), '2026-11-01', '2026-11-09');
  assert.deepEqual(currentStreak(h, log, '2026-11-10'), { count: 9, unit: 'days' }); // today not done yet
  log.values['2026-11-10'] = 1;
  assert.equal(currentStreak(h, log, '2026-11-10').count, 10);
});

test('a missed day breaks the streak, a mend keeps it', () => {
  const h = daily();
  const log = fill(emptyLog(), '2026-11-01', '2026-11-09');
  delete log.values['2026-11-05'];
  assert.equal(currentStreak(h, log, '2026-11-10').count, 4);
  log.mended['2026-11-05'] = true;
  assert.equal(currentStreak(h, log, '2026-11-10').count, 9);
});

test('days off the schedule do not break a daily streak', () => {
  const h = daily({ schedule: { type: 'daily', days: [0, 1, 2, 3, 4] } }); // weekdays
  const log = emptyLog();
  for (let d = '2026-11-02'; d <= '2026-11-13'; d = addDays(d, 1)) if (weekday(d) < 5) log.values[d] = 1;
  assert.equal(currentStreak(h, log, '2026-11-16').count, 10);
});

test('quantity goals only count when the target is reached', () => {
  const h = daily({ goal: { type: 'quantity', target: 20, unit: 'pages' } });
  const log = fill(emptyLog(), '2026-11-01', '2026-11-03', 20);
  log.values['2026-11-04'] = 12;
  assert.equal(totalDone(h, log), 3);
  assert.equal(currentStreak(h, log, '2026-11-05').count, 0);
  assert.equal(bestStreak(h, log, '2026-11-05'), 3);
  assert.equal(goalLabel(h), '20 pages');
});

test('weekly habits count weeks and are kept once the target is met', () => {
  const h = daily({ schedule: { type: 'weekly', times: 2 } });
  const log = emptyLog();
  ['2026-10-19', '2026-10-21', '2026-10-26', '2026-10-30', '2026-11-02', '2026-11-03'].forEach((d) => { log.values[d] = 1; });
  assert.deepEqual(currentStreak(h, log, '2026-11-04'), { count: 3, unit: 'weeks' });
  assert.equal(keptOn(h, log, '2026-11-04'), true); // target already met this week
  assert.equal(goalLabel(h), '2× a week');
});

test('mendableDay finds the most recent miss with a streak behind it', () => {
  const h = daily();
  const log = fill(emptyLog(), '2026-11-01', '2026-11-08');
  assert.equal(mendableDay(h, log, '2026-11-10'), '2026-11-09');
  log.values['2026-11-09'] = 1;
  assert.equal(mendableDay(h, log, '2026-11-10'), null);
  assert.equal(mendableDay(h, emptyLog(), '2026-11-10'), null); // nothing to save
});

test('mends: +1 per full week, never more than 3', () => {
  const h = daily({ createdAt: '2026-10-26' });
  const logs = { d: fill(emptyLog(), '2026-10-26', '2026-11-15') };
  assert.equal(fullWeek([h], logs, MON), true);
  let m = settleMends({ balance: 1, awardedThrough: '2026-10-26' }, [h], logs, '2026-11-18');
  assert.deepEqual(m, { balance: 3, awardedThrough: '2026-11-16' }); // 3 full weeks, capped at 3
  m = settleMends({ balance: 0, awardedThrough: '2026-10-26' }, [h], logs, '2026-11-04');
  assert.equal(m.balance, 1);
  delete logs.d.values['2026-11-03'];
  assert.equal(fullWeek([h], logs, MON), false);
});

test('first settle only sets the starting week', () => {
  const m = settleMends({ balance: 3, awardedThrough: null }, [], {}, '2026-11-04');
  assert.equal(m.awardedThrough, MON);
});

test('day summary', () => {
  const a = daily({ id: 'a' }), b = daily({ id: 'b', schedule: { type: 'daily', days: [5, 6] } });
  const logs = { a: fill(emptyLog(), MON, MON), b: emptyLog() };
  assert.deepEqual(daySummary([a, b], logs, MON), { total: 1, kept: 1, ratio: 1 });
});

test('store: add, log, mend, persist and reload', () => {
  setToday('2026-11-10');
  const storage = memoryStorage();
  const s = createStore(storage);
  const h = s.addHabit({ name: 'read' });
  s.setValue(h.id, '2026-11-10', 1);
  assert.equal(s.useMend(h.id, '2026-11-09'), true);
  assert.equal(s.state.mends.balance, 2);
  const again = createStore(storage);
  assert.equal(again.habit(h.id).name, 'read');
  assert.equal(again.log(h.id).values['2026-11-10'], 1);
  assert.equal(again.ext('plan', { view: 'day' }).view, 'day');
  setToday(null);
});

test('migrate tolerates junk', () => {
  const s = migrate({ habits: 'nope' });
  assert.equal(s.version, 1);
  assert.deepEqual(s.habits, []);
});

test('rest days neither break nor add to a streak', async () => {
  const h = daily();
  const log = fill(emptyLog(), '2026-11-01', '2026-11-09');
  delete log.values['2026-11-05'];
  log.rest['2026-11-05'] = true;
  assert.equal(currentStreak(h, log, '2026-11-10').count, 8);
});

import { weekProgress, weekProgressLabel } from '../js/core/habits.js';
test('weekly habits say how much of the week is left', () => {
  const h = { id: 'w', createdAt: '2026-01-01', schedule: { type: 'weekly', times: 3 }, goal: { type: 'check' }, kind: 'build' };
  const log = { values: { '2026-11-30': 1 }, mended: {}, rest: {} }; // monday
  const p = weekProgress(h, log, '2026-12-02'); // wednesday
  assert.deepEqual({ done: p.done, target: p.target, daysLeft: p.daysLeft, kept: p.kept }, { done: 1, target: 3, daysLeft: 5, kept: false });
  assert.equal(weekProgressLabel(p), '1 of 3 · 5 days left');
  assert.equal(weekProgressLabel(weekProgress(h, log, '2026-12-06')), '1 of 3 · the week is nearly out');
  log.values['2026-12-01'] = 1; log.values['2026-12-02'] = 1;
  assert.equal(weekProgressLabel(weekProgress(h, log, '2026-12-02')), 'kept this week · 3 of 3');
  assert.equal(weekProgress({ ...h, schedule: { type: 'daily', days: [0] } }, log, '2026-12-02'), null);
});
