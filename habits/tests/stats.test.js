import { test } from 'node:test';
import assert from 'node:assert/strict';
import { addDays } from '../js/core/dates.js';
import { newHabit, emptyLog } from '../js/core/habits.js';
import {
  dayMarks, rangeMarks, weekStats, deltaLabel, consistencySeries, yearDots, habitRows,
  weekInWords, lifetime, shareText, yearsSpan,
} from '../js/features/stats/logic.js';

const MON = '2026-11-02'; // a Monday
const fill = (log, from, to, v = 1) => { for (let d = from; d <= to; d = addDays(d, 1)) log.values[d] = v; return log; };
const daily = (id = 'd', f = {}) => newHabit({ id, createdAt: '2026-10-01', ...f });

test('today is not counted as missed while it is open', () => {
  const h = daily();
  const logs = { d: emptyLog() };
  assert.deepEqual(dayMarks([h], logs, '2026-11-10', '2026-11-10'), { total: 0, kept: 0, mended: 0, strokes: 0 });
  assert.equal(dayMarks([h], logs, '2026-11-09', '2026-11-10').total, 1);
  logs.d.values['2026-11-10'] = 1;
  assert.deepEqual(dayMarks([h], logs, '2026-11-10', '2026-11-10'), { total: 1, kept: 1, mended: 0, strokes: 1 });
});

test('rest days and unscheduled days ask nothing; mends count as kept', () => {
  const h = daily('d', { schedule: { type: 'daily', days: [0, 1, 2, 3, 4] } }); // weekdays
  const log = emptyLog();
  log.rest[MON] = true;
  log.mended[addDays(MON, 1)] = true;
  const logs = { d: log };
  assert.equal(dayMarks([h], logs, MON, '2026-11-20').total, 0);
  assert.deepEqual(dayMarks([h], logs, addDays(MON, 1), '2026-11-20'), { total: 1, kept: 1, mended: 1, strokes: 0 });
  assert.equal(dayMarks([h], logs, addDays(MON, 5), '2026-11-20').total, 0); // saturday
});

test('weekly habit: done days kept, shortfall settled on sunday of a finished week', () => {
  const h = daily('w', { schedule: { type: 'weekly', times: 3 } });
  const log = emptyLog();
  log.values[MON] = 1; // only one of three
  const logs = { w: log };
  const sun = addDays(MON, 6);
  const week = rangeMarks([h], logs, MON, sun, '2026-11-20');
  assert.equal(week.kept, 1);
  assert.equal(week.total, 3);
  // current week: no shortfall yet
  const open = rangeMarks([h], logs, MON, addDays(MON, 3), addDays(MON, 3));
  assert.deepEqual([open.kept, open.total], [1, 1]);
  // a mended week counts whole
  log.mended[MON] = true;
  assert.equal(rangeMarks([h], logs, MON, sun, '2026-11-20').kept, 3);
});

test('week stats compare this week with last week', () => {
  const h = daily();
  const log = fill(emptyLog(), '2026-10-26', '2026-10-29'); // last week: 4 of 7
  fill(log, MON, addDays(MON, 2)); // this week mon-wed all kept
  const w = weekStats([h], { d: log }, addDays(MON, 2));
  assert.equal(w.now, 100);
  assert.equal(w.before, 57);
  assert.equal(w.delta, 43);
  assert.equal(w.bars.length, 7);
  assert.equal(w.bars[3].future, true);
  assert.equal(deltaLabel(0), 'same as last week');
  assert.equal(deltaLabel(-5), 'down 5 from last week');
});

test('consistency series has one point per day, rolling over a week', () => {
  const h = daily();
  const log = fill(emptyLog(), '2026-10-01', '2026-11-30');
  const s = consistencySeries([h], { d: log }, '2026-11-30', 30);
  assert.equal(s.points.length, 30);
  assert.equal(consistencySeries([daily('y', { createdAt: '2026-11-20' })], {}, '2026-11-30', 30).points.length, 11); // starts at the first habit
  assert.equal(s.points.at(-1).key, '2026-11-30');
  assert.equal(s.pct, 100);
  assert.ok(s.points.every((p) => p.value === 1));
  delete log.values['2026-11-29'];
  const s2 = consistencySeries([h], { d: log }, '2026-11-30', 30);
  assert.ok(Math.abs(s2.points.at(-1).value - 6 / 7) < 1e-9);
});

test('year dots: one per day, states and counts', () => {
  const h = daily('d', { createdAt: '2026-01-01' });
  const log = fill(emptyLog(), '2026-01-01', '2026-01-10');
  log.mended['2026-01-11'] = true;
  const y = yearDots([h], { d: log }, 2026, '2026-01-13');
  assert.equal(y.dots.length, 365);
  assert.equal(y.dots[0].state, 'kept');
  assert.equal(y.dots[10].state, 'mended');
  assert.equal(y.dots[11].state, 'missed');
  assert.equal(y.dots[12].state, 'open'); // today, nothing yet
  assert.equal(y.dots[13].state, 'future');
  assert.equal(y.strokes, 10);
  assert.equal(y.showing, 10);
  assert.equal(y.ahead, 365 - 13);
  assert.equal(yearDots([], {}, 2028, '2028-12-31').dots.length, 366); // leap year
});

test('two habits make a partial day', () => {
  const a = daily('a'), b = daily('b');
  const logs = { a: fill(emptyLog(), MON, MON), b: emptyLog() };
  const y = yearDots([a, b], logs, 2026, '2026-11-20');
  const mon = y.dots.find((d) => d.key === MON);
  assert.equal(mon.state, 'part');
  assert.equal(mon.ratio, 0.5);
});

test('habit rows, lifetime, words and share text', () => {
  const a = daily('a', { name: 'read' }), b = daily('b', { name: 'run' });
  const logs = { a: fill(emptyLog(), '2026-10-01', '2026-11-04'), b: fill(emptyLog(), MON, MON) };
  const rows = habitRows([a, b], logs, '2026-11-04');
  assert.equal(rows[0].pct, 100);
  assert.equal(rows[0].streak.count, 35);
  assert.equal(rows[1].total, 1);
  const life = lifetime([a, b], logs, '2026-11-04');
  assert.equal(life.strokes, 36);
  assert.equal(life.days, 35);
  const words = weekInWords([a, b], logs, '2026-11-04');
  assert.match(words.lines.join(' '), /strongest: read/);
  assert.match(words.lines.join(' '), /needs a little ink: run/);
  assert.match(shareText('quire', [a, b], logs, '2026-11-04'), /^quire · /);
  assert.equal(weekInWords([], {}, '2026-11-04').headline, 'a blank page, waiting.');
  assert.deepEqual(yearsSpan([a], '2027-03-01'), { first: 2026, last: 2027 });
});

import { cardOrder, moveCard, CARD_IDS } from '../js/features/stats/logic.js';
test('stats cards keep your order, new cards join at the end', () => {
  assert.deepEqual(cardOrder(null), CARD_IDS);
  assert.deepEqual(cardOrder(['year', 'bogus', 'year', 'week']).slice(0, 3), ['year', 'week', 'consistency']);
  assert.equal(cardOrder(['year']).length, CARD_IDS.length);
  assert.deepEqual(moveCard(['a', 'b', 'c'], 'c', -1), ['a', 'c', 'b']);
  assert.deepEqual(moveCard(['a', 'b', 'c'], 'a', -1), ['a', 'b', 'c']);
});
