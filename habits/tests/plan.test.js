import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseLine, layoutDay, monthGrid, addMonths, tasksForDay, fmtTime, fmtDuration, newTask, dayCounts } from '../js/features/plan/logic.js';

test('parseLine: plain title has no time', () => {
  assert.deepEqual(parseLine('buy milk'), { title: 'buy milk', start: null, duration: 30 });
});

test('parseLine: am/pm and 24h times', () => {
  assert.equal(parseLine('run 7am').start, 7 * 60);
  assert.equal(parseLine('dinner 7pm').start, 19 * 60);
  assert.equal(parseLine('call mom at 18:30').start, 18 * 60 + 30);
  assert.equal(parseLine('call mom at 18:30').title, 'call mom');
  assert.equal(parseLine('standup 9.15').start, 9 * 60 + 15);
  assert.equal(parseLine('lunch @12').start, 12 * 60);
  assert.equal(parseLine('midnight snack 12am').start, 0);
});

test('parseLine: bare numbers stay in the title', () => {
  const p = parseLine('read 20 pages');
  assert.equal(p.start, null);
  assert.equal(p.title, 'read 20 pages');
});

test('parseLine: durations', () => {
  assert.equal(parseLine('run 7am 45m').duration, 45);
  assert.equal(parseLine('deep work 9:00 for 2 hours').duration, 120);
  assert.equal(parseLine('study 1h30 at 16').duration, 90);
  assert.equal(parseLine('nap 1.5h').duration, 90);
  assert.equal(parseLine('run 7am 45m').title, 'run');
});

test('parseLine: ranges', () => {
  const a = parseLine('dentist 9-10:30');
  assert.deepEqual([a.title, a.start, a.duration], ['dentist', 540, 90]);
  const b = parseLine('party 7-11pm');
  assert.deepEqual([b.start, b.duration], [19 * 60, 240]);
  const c = parseLine('gym 17:00 to 18:15');
  assert.deepEqual([c.start, c.duration], [17 * 60, 75]);
});

test('tasksForDay sorts timed tasks and keeps untimed after', () => {
  const tasks = [
    newTask({ day: '2026-12-05', title: 'b', start: 600 }),
    newTask({ day: '2026-12-05', title: 'loose' }),
    newTask({ day: '2026-12-05', title: 'a', start: 480 }),
    newTask({ day: '2026-12-06', title: 'other', start: 100 }),
  ];
  const { timed, loose, all } = tasksForDay(tasks, '2026-12-05');
  assert.deepEqual(timed.map((t) => t.title), ['a', 'b']);
  assert.deepEqual(loose.map((t) => t.title), ['loose']);
  assert.equal(all.length, 3);
});

test('layoutDay puts overlapping tasks side by side', () => {
  const t = (start, duration) => newTask({ day: 'x', title: 'x', start, duration });
  const items = layoutDay([t(540, 60), t(570, 60), t(700, 30)]);
  assert.deepEqual(items.map((i) => [i.col, i.cols]), [[0, 2], [1, 2], [0, 1]]);
});

test('monthGrid covers the month in Monday weeks', () => {
  const g = monthGrid('2026-12-05'); // december 2026 starts on a tuesday
  assert.equal(g[0][0], '2026-11-30');
  assert.equal(g[0][1], '2026-12-01');
  assert.ok(g.at(-1).includes('2026-12-31'));
  assert.equal(g.length, 5);
});

test('addMonths clamps the day', () => {
  assert.equal(addMonths('2026-01-31', 1), '2026-02-28');
  assert.equal(addMonths('2026-12-05', 1), '2027-01-05');
  assert.equal(addMonths('2026-01-15', -1), '2025-12-15');
});

test('formatting and counts', () => {
  assert.equal(fmtTime(545), '09:05');
  assert.equal(fmtDuration(90), '1h 30m');
  assert.equal(fmtDuration(45), '45 min');
  const tasks = [newTask({ day: 'd', title: 'a', done: true }), newTask({ day: 'd', title: 'b' })];
  assert.deepEqual(dayCounts(tasks, 'd'), { total: 2, done: 1 });
});
