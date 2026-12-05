import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  newRoutine, newStep, sanitize, plannedSeconds, clock, flipParts, setLabel, summaryLine,
  startRun, stepClock, runElapsed, pause, resume, advance, isFinished, summarize, habitValueAfter,
  pushHistory, HISTORY_MAX, routineForHabit,
} from '../js/features/routines/logic.js';

const routine = () => newRoutine({
  name: 'morning', habitId: 'h1',
  steps: [
    newStep({ name: 'put the kettle on', mode: 'timer', seconds: 60 }),
    newStep({ name: 'stretch', mode: 'stopwatch' }),
    newStep({ name: 'write three lines', mode: 'plain' }),
  ],
});

test('sanitize drops empty steps and clamps timers', () => {
  const r = sanitize({ name: '  evening ', steps: [{ name: ' ', mode: 'timer', seconds: 5 }, { name: 'tea', mode: 'x', seconds: -3 }, { name: 'long', mode: 'timer', seconds: 1e9 }] });
  assert.equal(r.name, 'evening');
  assert.equal(r.steps.length, 2);
  assert.equal(r.steps[0].mode, 'plain');
  assert.equal(r.steps[0].seconds, 1);
  assert.equal(r.steps[1].seconds, 36000);
});

test('formatting', () => {
  assert.equal(clock(6), '0:06');
  assert.equal(clock(75), '1:15');
  assert.equal(clock(3725), '1:02:05');
  assert.deepEqual(flipParts(55).big, ['00', '55']);
  assert.deepEqual(flipParts(3725), { big: ['01', '02'], labels: ['hours', 'minutes'] });
  assert.equal(setLabel(60), '1 min set');
  assert.equal(setLabel(90), '90 sec set');
  assert.equal(setLabel(150), '2 min 30 sec set');
  assert.equal(setLabel(5400), '1 h 30 min set');
  assert.equal(plannedSeconds(routine()), 60);
  assert.equal(summaryLine(routine()), '3 steps · about 1 min');
});

test('timer counts down, stopwatch counts up, pauses are not counted', () => {
  const r = routine();
  let run = startRun(r, 0, '2026-12-05');
  let c = stepClock(run, r.steps[0], 5_000);
  assert.equal(c.shown, 55);
  assert.equal(c.finished, false);
  run = pause(run, 10_000);
  assert.equal(stepClock(run, r.steps[0], 40_000).shown, 50, 'paused clock stays put');
  run = resume(run, 40_000);
  assert.equal(stepClock(run, r.steps[0], 45_000).shown, 45);
  c = stepClock(run, r.steps[0], 100_000);
  assert.equal(c.shown, 0);
  assert.equal(c.finished, true);
  assert.equal(Math.round(c.over), 10);

  run = advance(run, r, 100_000);
  assert.equal(run.results[0].elapsed, 70);
  assert.equal(stepClock(run, r.steps[1], 112_000).shown, 12, 'stopwatch counts up');
  assert.equal(runElapsed(run, 112_000), 82);
});

test('advance, skip, finish and summary', () => {
  const r = routine();
  let run = startRun(r, 0, '2026-12-05');
  run = advance(run, r, 60_000);
  run = advance(run, r, 70_000, true);
  assert.equal(isFinished(run, r), false);
  run = advance(run, r, 100_000);
  assert.equal(isFinished(run, r), true);
  assert.equal(advance(run, r, 200_000), run, 'no step left: unchanged');
  const s = summarize(run, r, 100_000);
  assert.equal(s.done, 2);
  assert.equal(s.skipped, 1);
  assert.equal(s.complete, true);
  assert.equal(s.seconds, 100);
});

test('finishing early is not complete and does not mark the habit', () => {
  const r = routine();
  const run = advance(startRun(r, 0, 'd'), r, 30_000);
  const s = summarize(run, r, 30_000);
  assert.equal(s.complete, false);
  assert.equal(habitValueAfter({ goal: { type: 'check' } }, 0, s), null);
});

test('what a finished routine writes to its habit', () => {
  const s = { complete: true, done: 3, seconds: 330 };
  assert.equal(habitValueAfter({ goal: { type: 'check' } }, 0, s), 1);
  assert.equal(habitValueAfter({ goal: { type: 'check' } }, 1, s), null, 'already done');
  assert.equal(habitValueAfter({ goal: { type: 'quantity', target: 30, unit: 'minutes' } }, 10, s), 16);
  assert.equal(habitValueAfter({ goal: { type: 'quantity', target: 30, unit: 'min' } }, 0, { ...s, seconds: 5 }), 1);
  assert.equal(habitValueAfter({ goal: { type: 'quantity', target: 3, unit: 'sessions' } }, 1, s), 2);
  assert.equal(habitValueAfter({ goal: { type: 'check' } }, 0, { complete: true, done: 0, seconds: 9 }), null, 'all skipped');
  assert.equal(habitValueAfter(null, 0, s), null);
});

test('history is capped and newest first; lookup by habit', () => {
  let hist = [];
  for (let i = 0; i < HISTORY_MAX + 5; i++) hist = pushHistory(hist, { n: i });
  assert.equal(hist.length, HISTORY_MAX);
  assert.equal(hist[0].n, HISTORY_MAX + 4);
  const r = routine();
  assert.equal(routineForHabit([r], 'h1'), r);
  assert.equal(routineForHabit([r], 'nope'), null);
});
