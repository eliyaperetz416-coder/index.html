// Routines: reading and writing this feature's data bag (store.ext('routines')).
// Every change goes through store.update(fn, 'routines').
import { DEFAULTS, sanitize, routineForHabit, startRun, summarize, habitValueAfter, pushHistory } from './logic.js';

export const KEY = 'routines';

export function bag(store) {
  const b = store.ext(KEY, DEFAULTS);
  // older or hand-edited backups: fill any missing field
  if (!Array.isArray(b.list) || !Array.isArray(b.history) || !('active' in b)) {
    store.update((s) => { s.ext[KEY] = { ...structuredClone(DEFAULTS), ...s.ext[KEY] }; }, KEY);
  }
  return store.state.ext[KEY];
}

const mut = (store, fn) => { bag(store); store.update((s) => fn(s.ext[KEY]), KEY); };

export const routines = (store) => bag(store).list;
export const getRoutine = (store, id) => routines(store).find((r) => r.id === id) || null;
export const activeRun = (store) => bag(store).active;
export const history = (store) => bag(store).history;

/** The routine linked to a habit, if the habit still exists. */
export function routineOf(store, habitId) {
  return routineForHabit(routines(store), habitId);
}

/** Is the routine's habit still around (not deleted)? */
export const linkedHabit = (store, routine) => (routine?.habitId ? store.habit(routine.habitId) || null : null);

export function saveRoutine(store, routine) {
  const clean = sanitize(routine);
  mut(store, (b) => {
    // one routine per habit: the newest link wins
    if (clean.habitId) b.list.forEach((r) => { if (r.id !== clean.id && r.habitId === clean.habitId) r.habitId = null; });
    const i = b.list.findIndex((r) => r.id === clean.id);
    if (i >= 0) b.list[i] = clean; else b.list.push(clean);
  });
  return clean;
}

export function deleteRoutine(store, id) {
  mut(store, (b) => {
    b.list = b.list.filter((r) => r.id !== id);
    if (b.active?.routineId === id) b.active = null;
  });
}

export function setActive(store, run) {
  mut(store, (b) => { b.active = run; });
}

export function begin(store, routine, now, day) {
  const run = startRun(routine, now, day);
  setActive(store, run);
  return run;
}

/**
 * End the active run (all steps done, or "finish" early): keep a summary in history and,
 * when the run was complete, mark the linked habit for the day the run began.
 * Returns { summary, markedHabit } or null.
 */
export function endRun(store, now) {
  const run = activeRun(store);
  const routine = run && getRoutine(store, run.routineId);
  if (!run || !routine) { setActive(store, null); return null; }
  const summary = summarize(run, routine, now);
  mut(store, (b) => { b.history = pushHistory(b.history, summary); b.active = null; });
  const habit = linkedHabit(store, routine);
  let markedHabit = null;
  if (habit) {
    const v = habitValueAfter(habit, store.log(habit.id).values[run.day], summary);
    if (v != null) { store.setValue(habit.id, run.day, v); markedHabit = habit; }
  }
  return { summary, markedHabit };
}
