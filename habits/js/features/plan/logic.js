// Plan: pure logic (no DOM). Tested in tests/plan.test.js.
//
// Data lives in store.ext('plan'):
//   { tasks: Task[] }
//   Task = { id, day: 'YYYY-MM-DD', title, start: minutes-from-midnight | null, duration: minutes,
//            habitId: string | null, done: boolean, markedHabit: boolean }
// `markedHabit` remembers that finishing this task logged its habit, so un-finishing can undo it.

import { addDays, parseKey, dayKey, weekStart } from '../../core/dates.js';

export const DEFAULT_DURATION = 30;
export const DAY_MINUTES = 24 * 60;

export function newTask(fields = {}) {
  return {
    id: 't' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6),
    day: fields.day,
    title: (fields.title || '').trim() || 'untitled',
    start: Number.isFinite(fields.start) ? fields.start : null,
    duration: fields.duration > 0 ? fields.duration : DEFAULT_DURATION,
    habitId: fields.habitId || null,
    done: !!fields.done,
    markedHabit: false,
  };
}

const clampDay = (m) => Math.max(0, Math.min(DAY_MINUTES - 1, m));

function toMinutes(h, m = 0, ampm = '') {
  h = Number(h); m = Number(m || 0);
  ampm = (ampm || '').toLowerCase();
  if (ampm.startsWith('p') && h < 12) h += 12;
  if (ampm.startsWith('a') && h === 12) h = 0;
  if (h > 23 || m > 59) return null;
  return h * 60 + m;
}

/**
 * Read a one-line task: "run 7am 30m", "call mom at 18:30", "dentist 9-10:30", "read for 1h", "standup 9.15".
 * Returns { title, start, duration }. A bare number counts as a time only when it reads like one (has am/pm,
 * a colon/dot, or follows "at" / "@").
 */
export function parseLine(text) {
  let s = ` ${String(text || '').trim()} `;
  let start = null;
  let duration = null;

  // duration: "for 45 min", "30m", "1h", "1.5h", "1h30", "2 hours"
  const durRe = /\s(?:for\s+)?(\d+(?:\.\d+)?)\s*(h|hr|hrs|hour|hours)(?:\s*(\d{1,2})\s*(?:m|min|mins)?)?(?=\s)|\s(?:for\s+)?(\d{1,3})\s*(m|min|mins|minute|minutes)(?=\s)/i;
  const d = s.match(durRe);
  if (d) {
    duration = d[1] ? Math.round(Number(d[1]) * 60 + Number(d[3] || 0)) : Number(d[4]);
    s = s.replace(d[0], ' ');
  }

  // range: "9-10", "9:30-11", "7pm-8pm", "9am to 10am"
  const t = '(\\d{1,2})(?:[:.](\\d{2}))?\\s*(am|pm|a|p)?';
  const rangeRe = new RegExp(`\\s(?:at\\s+|@\\s*|from\\s+)?${t}\\s*(?:-|–|to)\\s*${t}(?=\\s)`, 'i');
  const r = s.match(rangeRe);
  if (r) {
    const endAmpm = r[6] || '';
    const a = toMinutes(r[1], r[2], r[3] || (endAmpm && Number(r[1]) <= Number(r[4]) ? endAmpm : ''));
    const b = toMinutes(r[4], r[5], endAmpm);
    if (a != null && b != null && b > a) {
      start = a; duration = b - a;
      s = s.replace(r[0], ' ');
    }
  }

  if (start == null) {
    // single time: "at 7", "@7", "7am", "7:30", "19.30"
    const single = new RegExp(`\\s(at\\s+|@\\s*)?${t}(?=\\s)`, 'gi');
    let m;
    while ((m = single.exec(s))) {
      const looksLikeTime = m[1] || m[3] || m[4];
      if (!looksLikeTime) continue;
      const v = toMinutes(m[2], m[3], m[4]);
      if (v == null) continue;
      start = v;
      s = s.slice(0, m.index) + ' ' + s.slice(m.index + m[0].length);
      break;
    }
  }

  const title = s.replace(/\s+/g, ' ').trim();
  return { title, start, duration: duration || DEFAULT_DURATION };
}

export function fmtTime(min) {
  if (min == null) return '';
  const h = Math.floor(min / 60) % 24;
  const m = min % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function fmtDuration(min) {
  if (min < 60) return `${min} min`;
  const h = Math.floor(min / 60);
  const m = min % 60;
  return m ? `${h}h ${m}m` : `${h}h`;
}

/** Tasks for one day: timed ones by start time, then untimed in the order they were added. */
export function tasksForDay(tasks, day) {
  const list = tasks.filter((t) => t.day === day);
  const timed = list.filter((t) => t.start != null).sort((a, b) => a.start - b.start || a.duration - b.duration);
  const loose = list.filter((t) => t.start == null);
  return { timed, loose, all: [...timed, ...loose] };
}

/**
 * Lay out overlapping timed tasks side by side.
 * Returns [{ task, top, height, col, cols }] where top/height are minutes, col/cols the column split.
 */
export function layoutDay(timed, minHeight = 20) {
  const items = timed.map((task) => {
    const top = clampDay(task.start);
    const end = Math.min(DAY_MINUTES, top + Math.max(task.duration, 1));
    return { task, top, end, height: Math.max(end - top, minHeight), col: 0, cols: 1 };
  });
  // group into clusters of transitively overlapping items (using drawn height)
  let cluster = [];
  let clusterEnd = -1;
  const flush = () => {
    const colsEnd = [];
    for (const it of cluster) {
      let c = colsEnd.findIndex((e) => e <= it.top);
      if (c < 0) { c = colsEnd.length; colsEnd.push(0); }
      colsEnd[c] = it.top + it.height;
      it.col = c;
    }
    cluster.forEach((it) => { it.cols = colsEnd.length; });
    cluster = [];
  };
  for (const it of items) {
    if (cluster.length && it.top >= clusterEnd) flush();
    cluster.push(it);
    clusterEnd = Math.max(clusterEnd, it.top + it.height);
  }
  flush();
  return items;
}

/** Weeks (Monday first) covering the month of `key`: array of 7-day arrays of day keys. */
export function monthGrid(key) {
  const d = parseKey(key);
  const first = dayKey(new Date(d.getFullYear(), d.getMonth(), 1, 12));
  const last = dayKey(new Date(d.getFullYear(), d.getMonth() + 1, 0, 12));
  const weeks = [];
  for (let w = weekStart(first); w <= last; w = addDays(w, 7)) {
    weeks.push(Array.from({ length: 7 }, (_, i) => addDays(w, i)));
  }
  return weeks;
}

export function sameMonth(a, b) { return a.slice(0, 7) === b.slice(0, 7); }

/** Move a day key by n months, keeping the day of month where possible. */
export function addMonths(key, n) {
  const d = parseKey(key);
  const target = new Date(d.getFullYear(), d.getMonth() + n, 1, 12);
  const lastDay = new Date(target.getFullYear(), target.getMonth() + 1, 0).getDate();
  target.setDate(Math.min(d.getDate(), lastDay));
  return dayKey(target);
}

/** Counts for a day: { total, done }. */
export function dayCounts(tasks, day) {
  let total = 0; let done = 0;
  for (const t of tasks) if (t.day === day) { total++; if (t.done) done++; }
  return { total, done };
}

/** Minutes past midnight for a Date. */
export function minutesOf(date = new Date()) { return date.getHours() * 60 + date.getMinutes(); }
