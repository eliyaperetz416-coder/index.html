// Routines: pure logic (no DOM, no storage). Tested in tests/routines.test.js.
//
// Data lives in store.ext('routines'):
// {
//   list: [Routine],
//   active: Run | null,     // the routine being worked through right now (survives a reload)
//   history: [RunSummary],  // newest first, capped at HISTORY_MAX
// }
// Routine = { id, name, habitId: string|null, steps: [Step], createdAt: 'YYYY-MM-DD' }
// Step    = { id, name, mode: 'timer'|'stopwatch'|'plain', seconds }   // seconds only used by 'timer'
// Run     = { routineId, day, startedAt, stepIndex, stepStartedAt, pausedAt: ms|null, pausedTotal, results: [Result] }
//   all times are epoch milliseconds; pausedTotal is paused ms inside the current step.
// Result  = { stepId, name, elapsed (seconds), skipped: bool }
// RunSummary = { routineId, name, day, startedAt, finishedAt, seconds, done, skipped, total, complete }

export const DEFAULTS = { list: [], active: null, history: [] };
export const HISTORY_MAX = 200;
export const MODES = ['timer', 'stopwatch', 'plain'];

const rid = (p) => p + Math.random().toString(36).slice(2, 10);

export function newStep(fields = {}) {
  return { id: rid('s_'), name: '', mode: 'timer', seconds: 60, ...fields };
}

export function newRoutine(fields = {}) {
  return { id: rid('r_'), name: '', habitId: null, steps: [], createdAt: null, ...fields };
}

/** Clean a routine before saving: trims names, drops empty steps, clamps timers to 1 s .. 10 h. */
export function sanitize(routine) {
  const steps = (routine.steps || [])
    .map((s) => ({
      ...s,
      name: String(s.name || '').trim().slice(0, 80),
      mode: MODES.includes(s.mode) ? s.mode : 'plain',
      seconds: Math.max(1, Math.min(36000, Math.round(Number(s.seconds) || 0))),
    }))
    .filter((s) => s.name);
  return { ...routine, name: String(routine.name || '').trim().slice(0, 60), steps };
}

export function routineForHabit(list, habitId) {
  return list.find((r) => r.habitId === habitId) || null;
}

/** Planned seconds: the sum of the timers (stopwatch and plain steps count 0). */
export function plannedSeconds(routine) {
  return routine.steps.reduce((t, s) => t + (s.mode === 'timer' ? s.seconds : 0), 0);
}

// ---- formatting

const pad = (n) => String(n).padStart(2, '0');

/** 75 -> '1:15', 3725 -> '1:02:05'. */
export function clock(seconds) {
  const s = Math.max(0, Math.floor(seconds));
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), r = s % 60;
  return h ? `${h}:${pad(m)}:${pad(r)}` : `${m}:${pad(r)}`;
}

/** The two flip cards. Under an hour: minutes | seconds. From an hour: hours | minutes. */
export function flipParts(seconds) {
  const s = Math.max(0, Math.floor(seconds));
  if (s >= 3600) return { big: [pad(Math.floor(s / 3600)), pad(Math.floor((s % 3600) / 60))], labels: ['hours', 'minutes'] };
  return { big: [pad(Math.floor(s / 60)), pad(s % 60)], labels: ['minutes', 'seconds'] };
}

/** '1 min set', '90 sec set', '1 h 30 min set'. */
export function setLabel(seconds) {
  const s = Math.round(seconds);
  if (s < 60 || s % 60) return s < 120 ? `${s} sec set` : `${Math.floor(s / 60)} min ${s % 60} sec set`;
  const m = s / 60;
  if (m < 60) return `${m} min set`;
  return `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ''} set`;
}

/** Short summary for cards: '3 steps · about 5 min'. */
export function summaryLine(routine) {
  const n = routine.steps.length;
  const mins = Math.round(plannedSeconds(routine) / 60);
  return `${n} ${n === 1 ? 'step' : 'steps'}${mins ? ` · about ${mins} min` : ''}`;
}

// ---- running

export function startRun(routine, now, day) {
  return { routineId: routine.id, day, startedAt: now, stepIndex: 0, stepStartedAt: now, pausedAt: null, pausedTotal: 0, results: [] };
}

/** Seconds spent on the current step, not counting pauses. */
export function stepElapsed(run, now) {
  const end = run.pausedAt ?? now;
  return Math.max(0, (end - run.stepStartedAt - run.pausedTotal) / 1000);
}

/** What the clock shows for the current step. */
export function stepClock(run, step, now) {
  const elapsed = stepElapsed(run, now);
  if (step.mode !== 'timer') return { mode: step.mode, shown: elapsed, elapsed, over: 0, finished: false };
  const left = step.seconds - elapsed;
  return { mode: 'timer', shown: Math.max(0, Math.ceil(left - 1e-9)), elapsed, over: left < 0 ? -left : 0, finished: left <= 0 };
}

/** Wall-clock seconds since the run began (the small counter at the top right). */
export function runElapsed(run, now) {
  const done = run.results.reduce((t, r) => t + r.elapsed, 0);
  return done + stepElapsed(run, now);
}

export function pause(run, now) {
  return run.pausedAt ? run : { ...run, pausedAt: now };
}

export function resume(run, now) {
  if (!run.pausedAt) return run;
  return { ...run, pausedTotal: run.pausedTotal + (now - run.pausedAt), pausedAt: null };
}

/** Finish (or skip) the current step and move to the next. Returns the new run; check isFinished(). */
export function advance(run, routine, now, skipped = false) {
  const step = routine.steps[run.stepIndex];
  if (!step) return run;
  const elapsed = Math.round(stepElapsed(run, now));
  const results = [...run.results, { stepId: step.id, name: step.name, elapsed, skipped }];
  return { ...run, results, stepIndex: run.stepIndex + 1, stepStartedAt: now, pausedAt: null, pausedTotal: 0 };
}

export const isFinished = (run, routine) => run.stepIndex >= routine.steps.length;

/** Build the record kept in history when a run ends (all steps done, or "finish" early). */
export function summarize(run, routine, now) {
  const done = run.results.filter((r) => !r.skipped).length;
  const skipped = run.results.filter((r) => r.skipped).length;
  return {
    routineId: routine.id, name: routine.name, day: run.day,
    startedAt: run.startedAt, finishedAt: now,
    seconds: Math.round(run.results.reduce((t, r) => t + r.elapsed, 0)),
    done, skipped, total: routine.steps.length,
    complete: run.results.length >= routine.steps.length,
  };
}

/**
 * What finishing a routine writes to its linked habit for that day (or null for no change).
 * Only a complete run with at least one step done counts.
 *  - check habit: 1
 *  - quantity habit in minutes: adds the minutes the routine took (at least 1)
 *  - any other quantity: adds 1 (e.g. '1 session')
 */
export function habitValueAfter(habit, currentValue, summary) {
  if (!habit || !summary.complete || summary.done < 1) return null;
  const cur = Number(currentValue) || 0;
  if (habit.goal?.type !== 'quantity') return cur >= 1 ? null : 1;
  if (/^min/i.test(String(habit.goal.unit || '').trim())) return cur + Math.max(1, Math.round(summary.seconds / 60));
  return cur + 1;
}

export function pushHistory(history, summary) {
  return [summary, ...history].slice(0, HISTORY_MAX);
}
