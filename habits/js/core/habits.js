// Pure habit logic: no DOM, no storage. Safe to import from tests and any feature.
//
// A habit:
// {
//   id, name, icon, note,
//   kind: 'build' | 'quit',
//   schedule: { type: 'daily', days: [0..6] }      // which weekdays (0 = Monday)
//           | { type: 'weekly', times: 1..7 },       // N days per week, any days
//   goal: { type: 'check' } | { type: 'quantity', target: number, unit: string },
//   createdAt: 'YYYY-MM-DD', archivedAt: null | key, order: number,
// }
// A habit's log: { values: { [dayKey]: number }, mended: { [dayKey]: true }, rest: { [dayKey]: true } }
// Day marks: done, rest (a planned day off: skipped, doesn't break or add), mended, missed.

import { addDays, weekday, weekStart, weekDays, daysBetween } from './dates.js';

export const ALL_DAYS = [0, 1, 2, 3, 4, 5, 6];

export function newHabit(fields = {}) {
  return {
    id: fields.id || 'h_' + Math.random().toString(36).slice(2, 10),
    name: '',
    icon: 'pen',
    note: '',
    kind: 'build',
    schedule: { type: 'daily', days: [...ALL_DAYS] },
    goal: { type: 'check' },
    createdAt: fields.createdAt,
    archivedAt: null,
    order: 0,
    ...fields,
  };
}

export const emptyLog = () => ({ values: {}, mended: {}, rest: {} });

export function valueOn(log, key) {
  return (log && log.values[key]) || 0;
}

export function isDoneValue(habit, value) {
  if (habit.goal.type === 'quantity') return value >= (habit.goal.target || 1);
  return value >= 1;
}

export function isDone(habit, log, key) {
  return isDoneValue(habit, valueOn(log, key));
}

export function isMended(log, key) {
  return !!(log && log.mended && log.mended[key]);
}

export function isRest(log, key) {
  return !!(log && log.rest && log.rest[key]);
}

/** Does this day ask something of the habit? (scheduled and not a rest day) */
function counts(habit, log, key) {
  return isScheduled(habit, key) && !isRest(log, key);
}

/** Is this weekday one the habit asks for? Weekly habits accept any day. */
export function isScheduled(habit, key) {
  if (key < habit.createdAt) return false;
  if (habit.archivedAt && key >= habit.archivedAt) return false;
  if (habit.schedule.type === 'weekly') return true;
  return habit.schedule.days.includes(weekday(key));
}

export function doneCountInWeek(habit, log, key) {
  return weekDays(key).filter((d) => isDone(habit, log, d)).length;
}

export function weeklyTarget(habit) {
  return habit.schedule.type === 'weekly' ? habit.schedule.times : null;
}

/**
 * Where a weekly habit stands this week: marks so far, the target, and the days left
 * in the week counting the given day. null for daily habits.
 */
export function weekProgress(habit, log, key) {
  if (habit.schedule.type !== 'weekly') return null;
  const done = doneCountInWeek(habit, log, key);
  const target = habit.schedule.times;
  const daysLeft = 7 - weekday(key);
  return { done, target, daysLeft, kept: done >= target || isMended(log, weekStart(key)) };
}

export function weekProgressLabel(p) {
  if (!p) return '';
  if (p.kept) return `kept this week · ${p.done} of ${p.target}`;
  const need = p.target - p.done;
  if (need > p.daysLeft) return `${p.done} of ${p.target} · the week is nearly out`;
  return `${p.done} of ${p.target} · ${p.daysLeft} ${p.daysLeft === 1 ? 'day' : 'days'} left`;
}

/** Week counts as kept for a weekly habit when it hit its target or was mended. */
export function weekKept(habit, log, anyDayInWeek) {
  const start = weekStart(anyDayInWeek);
  if (isMended(log, start)) return true;
  return doneCountInWeek(habit, log, start) >= habit.schedule.times;
}

/**
 * Is the habit "kept" for this day, from the today list's point of view?
 * Daily: done that day. Weekly: done that day, or the week's target is already met.
 */
export function keptOn(habit, log, key) {
  if (isDone(habit, log, key)) return true;
  if (habit.schedule.type === 'weekly') return weekKept(habit, log, key);
  return false;
}

/**
 * Current streak.
 * Daily habits: counted in days. Today doesn't break the streak while still open.
 * Weekly habits: counted in weeks. The current week doesn't break it while still open.
 */
export function currentStreak(habit, log, todayKey) {
  if (habit.schedule.type === 'weekly') {
    let count = 0;
    let week = weekStart(todayKey);
    if (weekKept(habit, log, week)) count++;
    week = addDays(week, -7);
    while (addDays(week, 6) >= habit.createdAt) {
      if (!weekKept(habit, log, week)) break;
      count++;
      week = addDays(week, -7);
    }
    return { count, unit: 'weeks' };
  }
  let count = 0;
  let key = todayKey;
  if (counts(habit, log, key) && isDone(habit, log, key)) count++;
  key = addDays(key, -1);
  while (key >= habit.createdAt) {
    if (counts(habit, log, key)) {
      if (isDone(habit, log, key) || isMended(log, key)) count++;
      else break;
    }
    key = addDays(key, -1);
  }
  return { count, unit: 'days' };
}

/** Longest streak ever, same units as currentStreak. */
export function bestStreak(habit, log, todayKey) {
  let best = 0;
  let run = 0;
  if (habit.schedule.type === 'weekly') {
    for (let w = weekStart(habit.createdAt); w <= todayKey; w = addDays(w, 7)) {
      if (weekKept(habit, log, w)) { run++; best = Math.max(best, run); }
      else if (w !== weekStart(todayKey)) run = 0;
    }
    return best;
  }
  for (let d = habit.createdAt; d <= todayKey; d = addDays(d, 1)) {
    if (!counts(habit, log, d)) continue;
    if (isDone(habit, log, d) || isMended(log, d)) { run++; best = Math.max(best, run); }
    else if (d !== todayKey) run = 0;
  }
  return best;
}

/** Number of days the habit was done (for the tally). */
export function totalDone(habit, log) {
  return Object.keys(log.values).filter((k) => isDoneValue(habit, log.values[k])).length;
}

/**
 * The day a mend could save, if any: the most recent missed scheduled day before today
 * (within the last 7 days) that has a kept streak behind it or a kept day after it.
 * Weekly habits: the most recent full past week that missed its target.
 */
export function mendableDay(habit, log, todayKey) {
  if (habit.schedule.type === 'weekly') {
    const last = addDays(weekStart(todayKey), -7);
    if (last < weekStart(habit.createdAt) || weekKept(habit, log, last)) return null;
    // only worth it if the week before was kept (there is a streak to save)
    const before = addDays(last, -7);
    if (before < weekStart(habit.createdAt) || !weekKept(habit, log, before)) return null;
    return last;
  }
  for (let i = 1; i <= 7; i++) {
    const d = addDays(todayKey, -i);
    if (d < habit.createdAt) return null;
    if (!counts(habit, log, d)) continue;
    if (isDone(habit, log, d) || isMended(log, d)) return null; // streak intact up to here
    // found the most recent miss; only worth mending if something kept sits behind it
    let p = addDays(d, -1);
    while (p >= habit.createdAt && daysBetween(p, d) <= 7) {
      if (counts(habit, log, p)) return (isDone(habit, log, p) || isMended(log, p)) ? d : null;
      p = addDays(p, -1);
    }
    return null;
  }
  return null;
}

// ---- Mends economy ---------------------------------------------------------
// Start with 3. Earn 1 for every full week (Mon-Sun) where every habit was kept.
// Never hold more than 3.

export const MENDS_START = 3;
export const MENDS_MAX = 3;

/** Was every active habit kept for the whole week starting on `start`? */
export function fullWeek(habits, logs, start) {
  const days = weekDays(start);
  const active = habits.filter((h) => days.some((d) => isScheduled(h, d)));
  if (!active.length) return false;
  return active.every((h) => {
    const log = logs[h.id] || emptyLog();
    if (h.schedule.type === 'weekly') return weekKept(h, log, start);
    return days.every((d) => !counts(h, log, d) || isDone(h, log, d) || isMended(log, d));
  });
}

/**
 * Award mends for weeks that ended since `mends.awardedThrough`.
 * Returns a new mends object; doesn't mutate.
 */
export function settleMends(mends, habits, logs, todayKey) {
  const thisWeek = weekStart(todayKey);
  let { balance, awardedThrough } = mends;
  if (!awardedThrough) return { ...mends, awardedThrough: thisWeek };
  let week = awardedThrough;
  while (week < thisWeek) {
    if (fullWeek(habits, logs, week)) balance = Math.min(MENDS_MAX, balance + 1);
    week = addDays(week, 7);
  }
  return { ...mends, balance, awardedThrough: thisWeek };
}

// ---- Day summary ------------------------------------------------------------

/** Habits that belong on the list for `key`, in display order. */
export function habitsForDay(habits, key) {
  return habits
    .filter((h) => !h.archivedAt && h.createdAt <= key)
    .filter((h) => isScheduled(h, key))
    .sort((a, b) => a.order - b.order);
}

export function daySummary(habits, logs, key) {
  const list = habitsForDay(habits, key);
  const kept = list.filter((h) => keptOn(h, logs[h.id] || emptyLog(), key)).length;
  return { total: list.length, kept, ratio: list.length ? kept / list.length : 0 };
}

/** Distinct days where at least one habit was done. */
export function daysShowingUp(habits, logs) {
  const days = new Set();
  for (const h of habits) {
    const log = logs[h.id];
    if (!log) continue;
    for (const [k, v] of Object.entries(log.values)) if (isDoneValue(h, v)) days.add(k);
  }
  return days.size;
}

export function goalLabel(habit) {
  if (habit.kind === 'quit') return 'quitting';
  const parts = [];
  if (habit.goal.type === 'quantity') parts.push(`${habit.goal.target} ${habit.goal.unit || ''}`.trim());
  if (habit.schedule.type === 'weekly') parts.push(`${habit.schedule.times}× a week`);
  else if (habit.schedule.days.length < 7) parts.push(scheduleDaysLabel(habit.schedule.days));
  return parts.join(' · ') || 'every day';
}

function scheduleDaysLabel(days) {
  const s = [...days].sort().join(',');
  if (s === '0,1,2,3,4') return 'weekdays';
  if (s === '5,6') return 'weekends';
  const names = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];
  return [...days].sort().map((d) => names[d]).join(' ');
}
