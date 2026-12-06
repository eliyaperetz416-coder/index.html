// Pure stats logic for the stats tab and the year view. No DOM, no storage: safe for node --test.
//
// How a day is scored ("marks"):
// - Daily habits: a scheduled day (not a rest day) asks for one mark. Done or mended = kept.
//   Today is never counted as missed while it is still open: an unkept habit today is simply left out.
// - Weekly habits (N times a week): each done day is a kept mark. When a finished week fell short of N
//   (and wasn't mended), the shortfall is counted as missed marks on that week's Sunday.
//   A mended week counts as N kept marks on its Sunday (minus what was done).
// - Strokes = every done day of every habit (the ink actually put on the page).

import { isDone, isMended, isRest, isScheduled, doneCountInWeek, emptyLog,
  currentStreak, bestStreak, totalDone } from '../../core/habits.js';
import { addDays, weekStart, weekday, weekDays, parseKey, daysBetween, MONTH_NAMES } from '../../core/dates.js';

const logOf = (logs, id) => logs[id] || emptyLog();

/** Marks for one day across `habits`. Returns { total, kept, mended, strokes }. */
export function dayMarks(habits, logs, key, todayKey) {
  const out = { total: 0, kept: 0, mended: 0, strokes: 0 };
  if (key > todayKey) return out;
  for (const h of habits) {
    const log = logOf(logs, h.id);
    const done = isDone(h, log, key);
    if (done) out.strokes++;
    if (!isScheduled(h, key)) continue;
    if (h.schedule.type === 'weekly') {
      if (done) { out.total++; out.kept++; }
      if (weekday(key) === 6 && key < todayKey && weekStart(key) >= h.createdAt) {
        // the week just closed: settle its shortfall
        const n = Math.min(doneCountInWeek(h, log, key), h.schedule.times);
        const short = h.schedule.times - n;
        if (short > 0) {
          out.total += short;
          if (isMended(log, weekStart(key))) { out.kept += short; out.mended += short; }
        }
      }
      continue;
    }
    if (isRest(log, key)) continue;
    if (done) { out.total++; out.kept++; }
    else if (isMended(log, key)) { out.total++; out.kept++; out.mended++; }
    else if (key !== todayKey) out.total++;
  }
  return out;
}

/** Sum of dayMarks over [from, to] inclusive. */
export function rangeMarks(habits, logs, from, to, todayKey) {
  const sum = { total: 0, kept: 0, mended: 0, strokes: 0, days: 0 };
  for (let d = from; d <= to; d = addDays(d, 1)) {
    const m = dayMarks(habits, logs, d, todayKey);
    sum.total += m.total; sum.kept += m.kept; sum.mended += m.mended; sum.strokes += m.strokes;
    if (m.strokes) sum.days++;
  }
  return sum;
}

export const pct = (m) => (m.total ? Math.round((m.kept / m.total) * 100) : null);

/** This week (Mon..today) vs the whole of last week, plus one bar per weekday. */
export function weekStats(habits, logs, todayKey) {
  const start = weekStart(todayKey);
  const thisWeek = rangeMarks(habits, logs, start, todayKey, todayKey);
  const lastWeek = rangeMarks(habits, logs, addDays(start, -7), addDays(start, -1), todayKey);
  const bars = weekDays(todayKey).map((k) => {
    if (k > todayKey) return { key: k, ratio: null, future: true };
    const m = dayMarks(habits, logs, k, todayKey);
    return { key: k, ratio: m.total ? m.kept / m.total : null, today: k === todayKey, ...m };
  });
  const now = pct(thisWeek);
  const before = pct(lastWeek);
  return { now, before, delta: now != null && before != null ? now - before : null, thisWeek, lastWeek, bars };
}

/** "same as last week" / "up 12 from last week" / "down 5 from last week" / '' */
export function deltaLabel(delta) {
  if (delta == null) return '';
  if (delta === 0) return 'same as last week';
  return `${delta > 0 ? 'up' : 'down'} ${Math.abs(delta)} from last week`;
}

/**
 * Consistency line: one point per day for the last `days` days, each the share of marks kept over the
 * 7 days ending that day (a rolling week smooths the line). `value` is null before there was anything to keep.
 */
export function consistencySeries(habits, logs, todayKey, days = 30) {
  // start no earlier than the first habit, so a young journal doesn't draw a long empty line
  const since = habits.reduce((m, h) => (h.createdAt && h.createdAt < m ? h.createdAt : m), todayKey);
  let from = addDays(todayKey, -(days - 1));
  if (from < since) from = since;
  const daily = [];
  const n = daysBetween(from, todayKey) + 1;
  for (let i = -6; i < n; i++) {
    const k = addDays(from, i);
    daily.push({ key: k, ...dayMarks(habits, logs, k, todayKey) });
  }
  const points = [];
  for (let i = 6; i < daily.length; i++) {
    let kept = 0, total = 0;
    for (let j = i - 6; j <= i; j++) { kept += daily[j].kept; total += daily[j].total; }
    points.push({ key: daily[i].key, value: total ? kept / total : null, kept: daily[i].kept, total: daily[i].total });
  }
  const range = rangeMarks(habits, logs, from, todayKey, todayKey);
  return { points, pct: pct(range), from, to: todayKey };
}

/**
 * Every day of `year` as a dot.
 * state: 'future' | 'none' (nothing asked, nothing done) | 'kept' (all marks kept) | 'mended' (all kept, a mend helped)
 *      | 'part' (some kept) | 'missed' (marks asked, none kept) | 'open' (today, nothing kept yet)
 */
export function yearDots(habits, logs, year, todayKey) {
  const first = `${year}-01-01`;
  const dots = [];
  let strokes = 0, showing = 0, kept = 0, total = 0, ahead = 0, keptDays = 0;
  for (let k = first; k.startsWith(String(year)); k = addDays(k, 1)) {
    if (k > todayKey) { dots.push({ key: k, state: 'future', ratio: 0 }); ahead++; continue; }
    const m = dayMarks(habits, logs, k, todayKey);
    strokes += m.strokes; kept += m.kept; total += m.total;
    if (m.strokes) showing++;
    let state;
    if (!m.total) state = m.strokes ? 'kept' : (k === todayKey ? 'open' : 'none');
    else if (m.kept === m.total) state = m.mended ? 'mended' : 'kept';
    else if (m.kept) state = 'part';
    else state = 'missed';
    if (state === 'kept' || state === 'mended') keptDays++;
    dots.push({ key: k, state, ratio: m.total ? m.kept / m.total : (m.strokes ? 1 : 0), ...m });
  }
  return { year, dots, strokes, showing, keptDays, ahead, pct: total ? Math.round((kept / total) * 100) : null };
}

/** Years worth showing in the year view: from the first habit's year to this year. */
export function yearsSpan(habits, todayKey) {
  const now = Number(todayKey.slice(0, 4));
  const first = habits.reduce((m, h) => Math.min(m, Number((h.createdAt || todayKey).slice(0, 4))), now);
  return { first, last: now };
}

/** One row per habit for the "by habit" card. */
export function habitRows(habits, logs, todayKey, days = 30) {
  const from = addDays(todayKey, -(days - 1));
  return habits.map((h) => {
    const log = logOf(logs, h.id);
    const m = rangeMarks([h], logs, from < h.createdAt ? h.createdAt : from, todayKey, todayKey);
    return {
      habit: h,
      pct: pct(m),
      streak: currentStreak(h, log, todayKey),
      best: bestStreak(h, log, todayKey),
      total: totalDone(h, log),
    };
  });
}

/** All-time totals for the header numbers. */
export function lifetime(habits, logs, todayKey) {
  if (!habits.length) return { strokes: 0, days: 0, pct: null, since: null };
  const since = habits.reduce((m, h) => (h.createdAt < m ? h.createdAt : m), todayKey);
  const m = rangeMarks(habits, logs, since, todayKey, todayKey);
  return { strokes: m.strokes, days: m.days, pct: pct(m), since };
}

/** "Your week, in words": a headline and two or three short lines. */
export function weekInWords(habits, logs, todayKey) {
  const w = weekStats(habits, logs, todayKey);
  const p = w.now;
  let headline;
  if (p == null) headline = 'a blank page, waiting.';
  else if (p === 100) headline = 'a clean page.';
  else if (p >= 80) headline = 'the page held steady.';
  else if (p >= 60) headline = 'more ink than gaps.';
  else if (p >= 35) headline = 'a page half written.';
  else if (p > 0) headline = 'a few marks, still marks.';
  else headline = 'the ink ran dry this week.';

  const lines = [];
  if (p != null) lines.push(`you kept ${w.thisWeek.kept} of ${w.thisWeek.total} marks so far this week.`);
  if (w.delta != null) {
    if (w.delta > 4) lines.push(`that is ${w.delta} points better than last week.`);
    else if (w.delta < -4) lines.push(`last week was ${-w.delta} points stronger. tomorrow is a fresh line.`);
    else lines.push('about the same as last week. steady is good.');
  }
  const start = weekStart(todayKey);
  const scored = habits.map((h) => ({ h, m: rangeMarks([h], logs, start, todayKey, todayKey) })).filter((x) => x.m.total);
  if (scored.length > 1) {
    scored.sort((a, b) => b.m.kept / b.m.total - a.m.kept / a.m.total);
    const top = scored[0];
    const low = scored[scored.length - 1];
    lines.push(`strongest: ${top.h.name} (${top.m.kept}/${top.m.total}).`);
    if (low.m.kept < low.m.total && low !== top) lines.push(`needs a little ink: ${low.h.name}.`);
  }
  if (w.thisWeek.mended) lines.push(`a mend covered ${w.thisWeek.mended === 1 ? 'one gap' : w.thisWeek.mended + ' gaps'}.`);
  if (!lines.length) lines.push('make one mark today and this page starts to fill.');
  return { headline, lines, pct: p };
}

/** Plain-text summary for the share sheet. */
export function shareText(appName, habits, logs, todayKey) {
  const w = weekStats(habits, logs, todayKey);
  const y = yearDots(habits, logs, Number(todayKey.slice(0, 4)), todayKey);
  const words = weekInWords(habits, logs, todayKey);
  const out = [`${appName} · ${words.headline}`];
  if (w.now != null) out.push(`this week: ${w.now}% kept${w.delta != null ? ` (${deltaLabel(w.delta)})` : ''}`);
  out.push(`${y.year}: ${y.showing} days showing up · ${y.strokes} strokes`);
  return out.join('\n');
}

/** '12 nov' style short label. */
export function shortDate(key) {
  const d = parseKey(key);
  return `${d.getDate()} ${MONTH_NAMES[d.getMonth()].slice(0, 3)}`;
}

// ---- the order of the cards on the stats tab
export const CARD_IDS = ['week', 'consistency', 'year', 'words', 'habits', 'record'];
export function cardOrder(saved) {
  const known = (Array.isArray(saved) ? saved : []).filter((id, i, a) => CARD_IDS.includes(id) && a.indexOf(id) === i);
  return [...known, ...CARD_IDS.filter((id) => !known.includes(id))];
}
export function moveCard(order, id, d) {
  const o = [...order];
  const i = o.indexOf(id);
  const j = i + d;
  if (i < 0 || j < 0 || j >= o.length) return o;
  [o[i], o[j]] = [o[j], o[i]];
  return o;
}

