// The plan tab: your day drawn to scale, the week, and the month. Owner: the Plan thread.
// Tasks are one line ("run 7am 30m"), can have a start time and length, and can be linked to a habit:
// finishing a linked task logs the habit for that day (and un-finishing undoes it).
import { registerTab, onBoot } from '../../core/registry.js';
import { addDays, longDate, weekday, weekStart, weekDays, parseKey, WEEKDAY_NAMES, WEEKDAY_LETTERS, MONTH_NAMES } from '../../core/dates.js';
import { isDone, valueOn } from '../../core/habits.js';
import { icon } from '../../ui/icons.js';
import { h, actions, haptic } from '../../ui/dom.js';
import { openSheet } from '../../ui/sheet.js';
import {
  newTask, parseLine, fmtTime, fmtDuration, tasksForDay, layoutDay, monthGrid, addMonths, sameMonth,
  dayCounts, minutesOf, DEFAULT_DURATION,
} from './logic.js';

const css = document.createElement('link');
css.rel = 'stylesheet';
css.href = new URL('./plan.css', import.meta.url).href;
document.head.append(css);

const HOUR = 60;             // px per hour in the day view
const PX = HOUR / 60;        // px per minute
const LENGTHS = [15, 30, 45, 60, 90, 120];

let mode = 'day';            // 'day' | 'week' | 'month'
let cursor = null;           // day key being looked at (null = today)
let wantScroll = true;       // scroll the timeline to a useful hour on the next day-view draw

const planData = (store) => store.ext('plan', { tasks: [] });
const tasksOf = (store) => planData(store).tasks;

function updatePlan(store, fn) { store.update((s) => fn(s.ext.plan), 'plan'); }

// ---------- actions on tasks

function addTask(ctx, fields) {
  planData(ctx.store);
  const t = newTask(fields);
  updatePlan(ctx.store, (p) => p.tasks.push(t));
  return t;
}

function saveTask(ctx, task) {
  updatePlan(ctx.store, (p) => {
    const i = p.tasks.findIndex((x) => x.id === task.id);
    if (i >= 0) p.tasks[i] = task;
  });
}

function deleteTask(ctx, id) {
  updatePlan(ctx.store, (p) => { p.tasks = p.tasks.filter((x) => x.id !== id); });
}

/** Finish or un-finish a task; a linked habit is logged (or un-logged) for the task's day. */
export function toggleTask(ctx, id) {
  const { store } = ctx;
  const task = tasksOf(store).find((t) => t.id === id);
  if (!task) return;
  const next = { ...task, done: !task.done };
  const habit = task.habitId ? store.habit(task.habitId) : null;
  if (habit && task.day <= ctx.today()) {
    const log = store.log(habit.id);
    if (next.done && !isDone(habit, log, task.day)) {
      next.markedHabit = true;
      next.habitPrev = valueOn(log, task.day);
      const v = habit.goal.type === 'quantity' ? Math.max(valueOn(log, task.day), habit.goal.target) : 1;
      store.setValue(habit.id, task.day, v);
    } else if (!next.done && task.markedHabit) {
      store.setValue(habit.id, task.day, task.habitPrev || 0);
      next.markedHabit = false;
      delete next.habitPrev;
    }
  }
  saveTask(ctx, next);
  if (next.done) { haptic(); if (next.markedHabit) ctx.toast(`${habit.name}: kept, in ink.`); }
}

// ---------- the add / edit sheet

function openTaskSheet(ctx, task, preset = {}) {
  const isNew = !task;
  const draft = task ? { ...task } : { day: preset.day, title: '', start: preset.start ?? null, duration: DEFAULT_DURATION, habitId: null };
  const habits = ctx.store.activeHabits();
  const body = `
    <label class="field"><span>task</span>
      <input class="input" id="p-title" maxlength="80" placeholder="what's the task?" value="${h(draft.title)}" autocomplete="off"></label>
    <div class="row">
      <label class="field"><span>day</span><input class="input" id="p-day" type="date" value="${draft.day}"></label>
      <label class="field"><span>start</span><input class="input" id="p-start" type="time" value="${draft.start == null ? '' : fmtTime(draft.start)}"></label>
    </div>
    <div class="field"><span>length</span>
      <div class="seg" id="p-len">${LENGTHS.map((m) => `<button type="button" data-len="${m}" aria-pressed="${draft.duration === m}">${m < 60 ? m + 'm' : fmtDuration(m).replace(' ', '')}</button>`).join('')}</div></div>
    <label class="field"><span>linked habit</span>
      <select class="input" id="p-habit"><option value="">none</option>
        ${habits.map((hb) => `<option value="${hb.id}" ${hb.id === draft.habitId ? 'selected' : ''}>${h(hb.name)}</option>`).join('')}
      </select></label>
    <p class="section-hint plan-hint">${habits.length ? 'finishing a linked task marks the habit for that day.' : 'add a habit first to link it to a task.'}</p>
    <div class="stack">
      <button class="btn primary" data-p="save">${isNew ? 'add to the day' : 'save'}</button>
      ${isNew ? '' : `<button class="btn quiet" data-p="toggle">${task.done ? 'not finished yet' : 'mark finished'}</button>
      <button class="btn danger" data-p="delete">delete task</button>`}
    </div>`;
  openSheet({
    title: isNew ? 'new task' : 'edit task',
    body,
    mount(el, close) {
      const title = el.querySelector('#p-title');
      if (isNew) setTimeout(() => title.focus(), 50);
      el.querySelector('#p-len').addEventListener('click', (e) => {
        const b = e.target.closest('[data-len]'); if (!b) return;
        draft.duration = Number(b.dataset.len); draft.lenPicked = true;
        el.querySelectorAll('#p-len button').forEach((x) => x.setAttribute('aria-pressed', x === b));
      });
      el.addEventListener('click', (e) => {
        const b = e.target.closest('[data-p]'); if (!b) return;
        e.preventDefault();
        if (b.dataset.p === 'delete') { deleteTask(ctx, task.id); close(); ctx.toast('task removed.'); return; }
        if (b.dataset.p === 'toggle') { toggleTask(ctx, task.id); close(); return; }
        // save
        let text = title.value.trim();
        if (!text) { title.focus(); return; }
        const startVal = el.querySelector('#p-start').value;
        let start = startVal ? Number(startVal.slice(0, 2)) * 60 + Number(startVal.slice(3, 5)) : null;
        if (isNew && start == null) { // allow "run 7am" typed into the title
          const p = parseLine(text);
          if (p.start != null && p.title) { text = p.title; start = p.start; if (!draft.lenPicked) draft.duration = p.duration; }
        }
        const day = el.querySelector('#p-day').value || draft.day;
        const habitId = el.querySelector('#p-habit').value || null;
        if (isNew) addTask(ctx, { day, title: text, start, duration: draft.duration, habitId });
        else saveTask(ctx, { ...task, title: text, day, start, duration: draft.duration, habitId });
        if (day !== shownDay(ctx)) { cursor = day; wantScroll = true; }
        close();
      });
      el.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target === title) el.querySelector('[data-p="save"]').click(); });
    },
  });
}

// ---------- drawing

const shownDay = (ctx) => cursor || ctx.today();

function habitChip(ctx, task) {
  const hb = task.habitId && ctx.store.habit(task.habitId);
  if (!hb) return '';
  return `<span class="p-chip">${icon(hb.icon)}${h(hb.name)}</span>`;
}

function checkBtn(task) {
  return `<button class="p-check ${task.done ? 'done' : ''}" data-action="toggle" data-id="${task.id}" aria-pressed="${task.done}" aria-label="${task.done ? 'unmark' : 'finish'} ${h(task.title)}">${icon('check')}</button>`;
}

function dayView(ctx) {
  const todayKey = ctx.today();
  const day = shownDay(ctx);
  const { timed, loose } = tasksForDay(tasksOf(ctx.store), day);
  const items = layoutDay(timed, 26);
  const now = minutesOf();
  const past = day < todayKey ? 24 * 60 : day === todayKey ? now : 0;
  const counts = dayCounts(tasksOf(ctx.store), day);

  const hours = Array.from({ length: 24 }, (_, i) => `<button class="tl-hour" style="top:${i * HOUR}px;height:${HOUR}px" data-action="slot" data-min="${i * 60}" aria-label="add a task at ${fmtTime(i * 60)}"><span>${fmtTime(i * 60)}</span></button>`).join('');
  const blocks = items.map(({ task, top, height, col, cols }) => {
    const small = height * PX < 44;
    return `<div class="tl-task ${task.done ? 'done' : ''} ${small ? 'small' : ''}" data-id="${task.id}"
        style="top:${top * PX}px;height:${height * PX - 3}px;--col:${col};--cols:${cols}">
      ${checkBtn(task)}
      <button class="tl-body" data-action="edit" data-id="${task.id}">
        <span class="t">${h(task.title)}</span>
        ${small && cols > 1 ? '' : `<span class="m">${fmtTime(task.start)}–${fmtTime(Math.min(task.start + task.duration, 1439))}${small ? '' : ' · ' + fmtDuration(task.duration)}</span>`}
        ${small ? '' : habitChip(ctx, task)}
      </button></div>`;
  }).join('');

  return `
    <form class="plan-add" data-form="add">
      <input class="input" name="line" placeholder="add a task · 'run 7am 30m'" autocomplete="off" enterkeyhint="done" aria-label="add a task in one line">
      <button class="pill-btn round" aria-label="add task">${icon('plus')}</button>
    </form>
    <div class="plan-sum small muted">${counts.total ? `${counts.total} ${counts.total === 1 ? 'task' : 'tasks'} · ${counts.done} finished` : (day < todayKey ? 'nothing was planned that day.' : 'nothing planned yet. tap an hour or type a line.')}</div>
    ${loose.length ? `<div class="section-label">anytime</div>
      <div class="optlist p-loose">${loose.map((t) => `<div class="opt p-row ${t.done ? 'done' : ''}">${checkBtn(t)}
        <button class="p-row-body" data-action="edit" data-id="${t.id}"><span class="t">${h(t.title)}</span>${habitChip(ctx, t)}</button></div>`).join('')}</div>` : ''}
    <div class="section-label">${day === todayKey ? 'the day, to scale' : 'hour by hour'}</div>
    <div class="tl card" style="height:${24 * HOUR}px">
      ${past ? `<div class="tl-past" style="height:${past * PX}px"></div>` : ''}
      ${hours}
      ${day === todayKey ? `<div class="tl-now" style="top:${now * PX}px"><i></i></div>` : ''}
      <div class="tl-lane">${blocks}</div>
    </div>`;
}

function weekView(ctx) {
  const todayKey = ctx.today();
  const tasks = tasksOf(ctx.store);
  return `<div class="stack p-week">${weekDays(shownDay(ctx)).map((d, i) => {
    const { all } = tasksForDay(tasks, d);
    const shown = all.slice(0, 4);
    return `<button class="card p-wday ${d === todayKey ? 'today' : ''} ${d < todayKey ? 'past' : ''}" data-action="open-day" data-day="${d}">
      <div class="p-wdate"><span class="eyebrow">${WEEKDAY_NAMES[i].slice(0, 3)}</span><span class="num">${parseKey(d).getDate()}</span></div>
      <div class="p-wlist">${all.length ? shown.map((t) => `<div class="p-wline ${t.done ? 'done' : ''}"><i></i><span class="tm">${t.start == null ? '' : fmtTime(t.start)}</span><span class="tt">${h(t.title)}</span></div>`).join('')
        + (all.length > shown.length ? `<div class="small muted">+${all.length - shown.length} more</div>` : '')
        : `<div class="small muted italic">${d < todayKey ? 'nothing planned' : 'open'}</div>`}</div>
    </button>`;
  }).join('')}</div>`;
}

function monthView(ctx) {
  const todayKey = ctx.today();
  const day = shownDay(ctx);
  const tasks = tasksOf(ctx.store);
  let total = 0; let done = 0;
  const cells = monthGrid(day).flat().map((d) => {
    const inMonth = sameMonth(d, day);
    const c = dayCounts(tasks, d);
    if (inMonth) { total += c.total; done += c.done; }
    const dayTasks = tasks.filter((t) => t.day === d).slice(0, 5);
    const cls = [inMonth ? '' : 'out', d === todayKey ? 'today' : '', d < todayKey ? 'past' : '', d === day ? 'sel' : ''].join(' ');
    return `<button class="p-mday ${cls}" data-action="open-day" data-day="${d}" aria-label="${longDate(d)}, ${c.total} tasks">
      <span class="n">${parseKey(d).getDate()}</span>
      <span class="dots">${dayTasks.map((t) => `<i class="${t.done ? 'on' : ''}"></i>`).join('')}</span></button>`;
  }).join('');
  return `<div class="card p-month">
      <div class="p-mhead">${WEEKDAY_LETTERS.map((l) => `<span>${l}</span>`).join('')}</div>
      <div class="p-mgrid">${cells}</div>
    </div>
    <p class="small muted plan-sum">${total ? `${total} ${total === 1 ? 'task' : 'tasks'} this month · ${done} finished.` : 'no tasks this month yet.'} tap a day to open it.</p>`;
}

function header(ctx) {
  const todayKey = ctx.today();
  const day = shownDay(ctx);
  const d = parseKey(day);
  let eyebrow; let title; let atNow;
  if (mode === 'day') {
    eyebrow = day === todayKey ? `today · ${WEEKDAY_NAMES[weekday(day)]}` : WEEKDAY_NAMES[weekday(day)];
    title = longDate(day); atNow = day === todayKey;
  } else if (mode === 'week') {
    const ws = weekStart(day);
    eyebrow = 'the week of';
    title = `${longDate(ws)}`; atNow = ws === weekStart(todayKey);
  } else {
    eyebrow = String(d.getFullYear());
    title = MONTH_NAMES[d.getMonth()]; atNow = sameMonth(day, todayKey);
  }
  return `<div class="today-head plan-head">
      <div><div class="eyebrow">${eyebrow}</div>
        <button class="display plan-title" data-action="title" title="${mode === 'month' ? 'back to the day' : 'see the whole month'}">${title}</button></div>
      <div class="right"><div class="day-nav">
        ${atNow ? '' : '<button class="pill-btn p-today" data-action="today">today</button>'}
        <button class="icon-btn" data-action="prev" aria-label="previous ${mode}">${icon('back')}</button>
        <button class="icon-btn fwd" data-action="next" aria-label="next ${mode}">${icon('back')}</button>
      </div></div>
    </div>
    <div class="seg plan-seg" role="group" aria-label="view">${['day', 'week', 'month'].map((m) => `<button data-action="mode" data-m="${m}" aria-pressed="${mode === m}">${m}</button>`).join('')}</div>`;
}

function render(el, ctx) {
  const body = mode === 'day' ? dayView(ctx) : mode === 'week' ? weekView(ctx) : monthView(ctx);
  el.innerHTML = `<div class="screen plan" id="plan-screen">${header(ctx)}${body}</div>`;
  if (mode === 'day' && wantScroll) {
    wantScroll = false;
    requestAnimationFrame(() => scrollToUseful(el, ctx));
  }
}

function scrollToUseful(el, ctx) {
  const tl = el.querySelector('.tl');
  if (!tl) return;
  const day = shownDay(ctx);
  const { timed } = tasksForDay(tasksOf(ctx.store), day);
  const target = day === ctx.today() ? minutesOf() - 60 : timed.length ? timed[0].start - 30 : 7 * 60;
  const y = tl.getBoundingClientRect().top + window.scrollY + Math.max(0, target) * PX - 140;
  window.scrollTo({ top: Math.max(0, y) });
}

function go(delta) {
  return (ctx) => {
    const d = shownDay(ctx);
    const next = mode === 'day' ? addDays(d, delta) : mode === 'week' ? addDays(d, 7 * delta) : addMonths(d, delta);
    cursor = next === ctx.today() ? null : next;
    wantScroll = true;
  };
}

registerTab({
  id: 'plan', label: 'plan', icon: 'plan', order: 20,
  render(el, ctx) {
    render(el, ctx);
    if (el._planBound) return;
    el._planBound = true;
    const redraw = () => render(el, ctx);
    actions(el, {
      toggle(b) { toggleTask(ctx, b.dataset.id); },
      edit(b) { const t = tasksOf(ctx.store).find((x) => x.id === b.dataset.id); if (t) openTaskSheet(ctx, t); },
      slot(b) { openTaskSheet(ctx, null, { day: shownDay(ctx), start: Number(b.dataset.min) }); },
      mode(b) { mode = b.dataset.m; wantScroll = true; redraw(); },
      title() { mode = mode === 'month' ? 'day' : 'month'; wantScroll = true; redraw(); },
      'open-day'(b) { cursor = b.dataset.day === ctx.today() ? null : b.dataset.day; mode = 'day'; wantScroll = true; redraw(); window.scrollTo(0, 0); },
      today() { cursor = null; wantScroll = true; redraw(); },
      prev() { go(-1)(ctx); redraw(); },
      next() { go(1)(ctx); redraw(); },
    });
    el.addEventListener('submit', (e) => {
      const form = e.target.closest('[data-form="add"]');
      if (!form) return;
      e.preventDefault();
      const line = form.elements.line.value.trim();
      if (!line) { form.elements.line.focus(); return; }
      const p = parseLine(line);
      addTask(ctx, { day: shownDay(ctx), title: p.title || line, start: p.start, duration: p.duration });
      el.querySelector('[data-form="add"] input')?.focus();
      ctx.toast(p.start == null ? 'added for anytime.' : `added at ${fmtTime(p.start)}.`);
    });
  },
});

// keep the "now" line moving while the plan is open
onBoot(() => {
  setInterval(() => {
    const line = document.querySelector('#plan-screen .tl-now');
    if (line) line.style.top = `${minutesOf() * PX}px`;
    const shade = document.querySelector('#plan-screen .tl-past');
    if (shade && line) shade.style.height = `${minutesOf() * PX}px`;
  }, 30_000);
});

// Open the plan on a given day from elsewhere (e.g. a future link from the habit page).
export function showDay(key) { cursor = key; mode = 'day'; wantScroll = true; }
