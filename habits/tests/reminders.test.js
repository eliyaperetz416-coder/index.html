import { test } from 'node:test';
import assert from 'node:assert/strict';
import { newHabit, emptyLog } from '../js/core/habits.js';
import { dueReminders, markFired, remindersToICS, reminderText, minutesOf, REMINDER_DEFAULTS, LATE_MINUTES } from '../js/features/reminders/logic.js';

const SAT = '2026-12-05';
const SUN = '2026-12-06';
const at = (day, hm) => new Date(`${day}T${hm}:00`);
const read = newHabit({ id: 'r', name: 'read a little', createdAt: '2026-11-01', goal: { type: 'quantity', target: 20, unit: 'pages' },
  ext: { reminders: { on: true, time: '20:00', cue: 'after dinner' } } });
const walk = newHabit({ id: 'w', name: 'walk', createdAt: '2026-11-01', schedule: { type: 'daily', days: [0, 2, 4] },
  ext: { reminders: { on: true, time: '08:00', cue: '' } } });
const cfg = structuredClone(REMINDER_DEFAULTS);
const logs = () => ({ r: emptyLog(), w: emptyLog() });

test('reminders: time parsing', () => {
  assert.equal(minutesOf('20:05'), 1205);
  assert.equal(minutesOf('nope'), null);
});

test('reminders: rings after its time, with the cue in the words', () => {
  const base = { habits: [read], logs: logs(), cfg, todayKey: SAT };
  assert.equal(dueReminders({ ...base, now: at(SAT, '19:59') }).length, 0);
  const due = dueReminders({ ...base, now: at(SAT, '20:01') });
  assert.equal(due.length, 1);
  assert.equal(due[0].title, 'after dinner, read a little');
  assert.match(due[0].body, /20 pages/);
  // too late: opening the app hours later doesn't ring old reminders
  assert.equal(dueReminders({ ...base, now: at(SAT, '23:59') }).length, LATE_MINUTES < 239 ? 0 : 1);
});

test('reminders: not twice a day, not when kept, not on days off', () => {
  const l = logs();
  const fired = markFired({ old: '2026-12-01' }, ['habit:r'], SAT);
  assert.deepEqual(fired, { 'habit:r': SAT });
  assert.equal(dueReminders({ habits: [read], logs: l, cfg: { ...cfg, fired }, todayKey: SAT, now: at(SAT, '20:10') }).length, 0);
  l.r.values[SAT] = 20;
  assert.equal(dueReminders({ habits: [read], logs: l, cfg, todayKey: SAT, now: at(SAT, '20:10') }).length, 0);
  assert.equal(dueReminders({ habits: [walk], logs: l, cfg, todayKey: SAT, now: at(SAT, '08:10') }).length, 0, 'walk is mon/wed/fri');
});

test('reminders: quiet-day nudge and sunday review', () => {
  const c = { ...cfg, nudge: { on: true, time: '21:00' }, review: { on: true, time: '19:00' } };
  const l = logs();
  const nudge = dueReminders({ habits: [read], logs: l, cfg: c, todayKey: SAT, now: at(SAT, '21:05') });
  assert.deepEqual(nudge.map((n) => n.id), ['habit:r', 'nudge']); // 20:00 reminder still in its window
  l.r.values[SAT] = 20;
  assert.equal(dueReminders({ habits: [read], logs: l, cfg: c, todayKey: SAT, now: at(SAT, '21:05') }).length, 0);
  const sun = dueReminders({ habits: [read], logs: l, cfg: c, todayKey: SUN, now: at(SUN, '19:02') });
  assert.deepEqual(sun.map((n) => n.id), ['review']);
  assert.match(sun[0].body, /1 of 7/);
});

test('reminders: quit habits get their own words', () => {
  const q = newHabit({ name: 'less scrolling', kind: 'quit', createdAt: SAT, ext: { reminders: { on: true, time: '22:00', cue: 'in bed' } } });
  assert.equal(reminderText(q).title, 'in bed, stay clear: less scrolling');
});

test('reminders: calendar file has one repeating event per reminder', () => {
  const ics = remindersToICS({ habits: [read, walk], cfg: { ...cfg, review: { on: true, time: '19:00' } }, todayKey: SAT, now: new Date('2026-12-05T10:00:00Z') });
  assert.equal(ics.match(/BEGIN:VEVENT/g).length, 3);
  assert.match(ics, /DTSTART:20261205T200000/);
  assert.match(ics, /RRULE:FREQ=DAILY\r\n/);
  assert.match(ics, /RRULE:FREQ=WEEKLY;BYDAY=MO,WE,FR/);
  assert.match(ics, /RRULE:FREQ=WEEKLY;BYDAY=SU/);
  assert.match(ics, /SUMMARY:after dinner\\, read a little/);
  assert.ok(ics.endsWith('END:VCALENDAR\r\n'));
});
