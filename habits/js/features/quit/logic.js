// Pure logic for quit habits: slips, days clean, longest clean run. No DOM, no storage.
//
// Data (store.ext('quit')): { slips: { [habitId]: [{ day: 'YYYY-MM-DD', at: ISO time, note: '' }] } }
// A quit habit is "kept" on a day when it is marked clean (the core check). A slip is
// logged separately so the counter can say "days since the last slip".

import { addDays, daysBetween, weekStart } from '../../core/dates.js';

export const QUIT_DEFAULTS = { slips: {} };

/** Slips for one habit, oldest first. */
export function slipsOf(data, habitId) {
  return [...((data && data.slips && data.slips[habitId]) || [])].sort((a, b) => (a.at || a.day).localeCompare(b.at || b.day));
}

export function lastSlip(slips) {
  return slips.length ? slips[slips.length - 1] : null;
}

/** Whole days clean as of todayKey: since the last slip, or since the habit started. */
export function daysClean(habit, slips, todayKey) {
  const last = lastSlip(slips);
  const from = last ? last.day : habit.createdAt;
  return Math.max(0, daysBetween(from, todayKey));
}

/** Time clean as { days, hours } from the exact moment of the last slip (or start of the first day). */
export function timeClean(habit, slips, now = new Date()) {
  const last = lastSlip(slips);
  const fromMs = last && last.at ? Date.parse(last.at) : Date.parse(`${last ? last.day : habit.createdAt}T00:00:00`);
  const ms = Math.max(0, now.getTime() - fromMs);
  const hours = Math.floor(ms / 3_600_000);
  return { days: Math.floor(hours / 24), hours: hours % 24 };
}

/** Longest run of days without a slip, including the current one. */
export function longestClean(habit, slips, todayKey) {
  let best = 0;
  let from = habit.createdAt;
  for (const s of slips) {
    best = Math.max(best, daysBetween(from, s.day));
    from = s.day;
  }
  return Math.max(best, daysBetween(from, todayKey));
}

/** Slip counts: today, this week (Mon-Sun), last 30 days, all time. */
export function slipCounts(slips, todayKey) {
  const wk = weekStart(todayKey);
  const d30 = addDays(todayKey, -29);
  return {
    today: slips.filter((s) => s.day === todayKey).length,
    week: slips.filter((s) => s.day >= wk && s.day <= todayKey).length,
    month: slips.filter((s) => s.day >= d30 && s.day <= todayKey).length,
    total: slips.length,
  };
}

export function slippedOn(slips, key) {
  return slips.some((s) => s.day === key);
}

/** Returns a new data object with a slip added. */
export function addSlip(data, habitId, slip) {
  const list = [...((data.slips && data.slips[habitId]) || []), { note: '', ...slip }];
  return { ...data, slips: { ...data.slips, [habitId]: list } };
}

/** Returns a new data object without the slip at the given `at` stamp. */
export function removeSlip(data, habitId, at) {
  const list = ((data.slips && data.slips[habitId]) || []).filter((s) => s.at !== at);
  return { ...data, slips: { ...data.slips, [habitId]: list } };
}

/** Small words for a count of days. */
export function daysWord(n) { return n === 1 ? 'day' : 'days'; }
