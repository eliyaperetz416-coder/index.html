// Pure logic for reminders. No DOM, no timers, no storage.
//
// Per habit (habit.ext.reminders): { on: true, time: 'HH:MM', cue: 'after dinner' }
// Journal-wide (store.ext('reminders')):
//   { nudge: { on, time }, review: { on, time }, fired: { [id]: dayKey } }
//   nudge  = an evening note on a day where nothing is marked yet
//   review = a Sunday look back at the week
// A reminder is "due" once its time has passed today, if it hasn't fired today, the habit asks for
// something today and isn't kept yet, and we're not more than LATE_MINUTES past it (so opening the
// app at night doesn't ring every reminder from the morning).

import { habitsForDay, keptOn, emptyLog, daySummary, goalLabel } from '../../core/habits.js';
import { weekday, weekDays } from '../../core/dates.js';

export const LATE_MINUTES = 90;

export const REMINDER_DEFAULTS = {
  nudge: { on: false, time: '21:00' },
  review: { on: false, time: '19:00' },
  fired: {},
};

export const habitReminder = (habit) => habit.ext?.reminders || null;

export function minutesOf(time) {
  const m = /^(\d{1,2}):(\d{2})$/.exec(time || '');
  return m ? Number(m[1]) * 60 + Number(m[2]) : null;
}

const nowMinutes = (now) => now.getHours() * 60 + now.getMinutes();

function inWindow(time, now) {
  const t = minutesOf(time);
  if (t === null) return false;
  const n = nowMinutes(now);
  return n >= t && n - t <= LATE_MINUTES;
}

/** The words a habit's reminder says. */
export function reminderText(habit) {
  const r = habitReminder(habit) || {};
  const cue = (r.cue || '').trim();
  const what = habit.kind === 'quit' ? `stay clear: ${habit.name}` : habit.name;
  return {
    title: cue ? `${cue}, ${what}` : what,
    body: habit.kind === 'quit' ? 'one clean day at a time.' : `${goalLabel(habit)}. one mark is enough.`,
  };
}

/**
 * Everything that should ring now. Returns [{ id, title, body, tag }].
 * `todayKey` is the local day, `now` a Date in that day.
 */
export function dueReminders({ habits, logs, cfg, todayKey, now }) {
  const fired = cfg.fired || {};
  const out = [];
  const list = habitsForDay(habits, todayKey);
  for (const h of list) {
    const r = habitReminder(h);
    if (!r || !r.on || !inWindow(r.time, now)) continue;
    const id = `habit:${h.id}`;
    if (fired[id] === todayKey) continue;
    if (h.kind !== 'quit' && keptOn(h, logs[h.id] || emptyLog(), todayKey)) continue;
    out.push({ id, tag: id, habitId: h.id, ...reminderText(h) });
  }
  if (cfg.nudge?.on && inWindow(cfg.nudge.time, now) && fired.nudge !== todayKey) {
    const sum = daySummary(habits, logs, todayKey);
    if (sum.total > 0 && sum.kept === 0) {
      out.push({ id: 'nudge', tag: 'nudge', title: 'a quiet day so far', body: 'nothing marked yet. one small mark still counts.' });
    }
  }
  if (cfg.review?.on && weekday(todayKey) === 6 && inWindow(cfg.review.time, now) && fired.review !== todayKey) {
    const w = weekSummary(habits, logs, todayKey);
    if (w.total > 0) {
      out.push({ id: 'review', tag: 'review', title: 'the week, in ink', body: `${w.kept} of ${w.total} marks kept this week (${Math.round(w.ratio * 100)}%). a fresh page tomorrow.` });
    }
  }
  return out;
}

/** Kept vs asked over Monday..todayKey. */
export function weekSummary(habits, logs, todayKey) {
  let kept = 0;
  let total = 0;
  for (const d of weekDays(todayKey)) {
    if (d > todayKey) break;
    const s = daySummary(habits, logs, d);
    kept += s.kept; total += s.total;
  }
  return { kept, total, ratio: total ? kept / total : 0 };
}

/** fired map with the given ids stamped for today; drops stamps from other days. */
export function markFired(fired, ids, todayKey) {
  const next = {};
  for (const [k, v] of Object.entries(fired || {})) if (v === todayKey) next[k] = v;
  for (const id of ids) next[id] = todayKey;
  return next;
}

// ---- calendar export (.ics) -------------------------------------------------
// The reliable way to get a ring when the app is closed: the phone's own calendar.

const ICS_DAYS = ['MO', 'TU', 'WE', 'TH', 'FR', 'SA', 'SU'];
const icsEscape = (s) => String(s).replace(/[\;,]/g, (c) => '\\' + c).replace(/\n/g, '\\n');
const fold = (line) => {
  const out = [];
  let rest = line;
  while (rest.length > 74) { out.push(rest.slice(0, 74)); rest = ' ' + rest.slice(74); }
  out.push(rest);
  return out.join('\r\n');
};

function event({ uid, start, time, rrule, title, body, stamp }) {
  const [hh, mm] = time.split(':');
  const dt = `${start.replace(/-/g, '')}T${hh.padStart(2, '0')}${mm}00`;
  return [
    'BEGIN:VEVENT', `UID:${uid}`, `DTSTAMP:${stamp}`, `DTSTART:${dt}`, 'DURATION:PT5M', `RRULE:${rrule}`,
    `SUMMARY:${icsEscape(title)}`, `DESCRIPTION:${icsEscape(body)}`, 'TRANSP:TRANSPARENT',
    'BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${icsEscape(title)}`, 'TRIGGER:PT0M', 'END:VALARM',
    'END:VEVENT',
  ];
}

/** A calendar file with one repeating event per reminder. Floating local times. */
export function remindersToICS({ habits, cfg, todayKey, appName = 'quire', now = new Date() }) {
  const stamp = now.toISOString().replace(/[-:]/g, '').replace(/\.\d+Z$/, 'Z');
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', `PRODID:-//${appName}//reminders//EN`, 'CALSCALE:GREGORIAN', `X-WR-CALNAME:${appName} reminders`];
  for (const h of habits) {
    const r = habitReminder(h);
    if (h.archivedAt || !r || !r.on || minutesOf(r.time) === null) continue;
    const byday = h.schedule.type === 'daily' && h.schedule.days.length < 7
      ? `;BYDAY=${[...h.schedule.days].sort().map((d) => ICS_DAYS[d]).join(',')}` : '';
    const { title, body } = reminderText(h);
    lines.push(...event({ uid: `${h.id}@${appName}`, start: todayKey, time: r.time, rrule: `FREQ=DAILY${byday}`.replace('DAILY;BYDAY', 'WEEKLY;BYDAY'), title, body, stamp }));
  }
  if (cfg.nudge?.on) lines.push(...event({ uid: `nudge@${appName}`, start: todayKey, time: cfg.nudge.time, rrule: 'FREQ=DAILY', title: `${appName}: a quiet day?`, body: 'if nothing is marked yet, one small mark still counts.', stamp }));
  if (cfg.review?.on) lines.push(...event({ uid: `review@${appName}`, start: todayKey, time: cfg.review.time, rrule: 'FREQ=WEEKLY;BYDAY=SU', title: `${appName}: the week, in ink`, body: 'open the journal and look back at the week.', stamp }));
  lines.push('END:VCALENDAR');
  return lines.map(fold).join('\r\n') + '\r\n';
}
