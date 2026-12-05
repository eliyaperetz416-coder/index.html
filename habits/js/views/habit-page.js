// A habit's own page (#/habit/<id>): streak, best, total in tally marks, and a month to fix past days.
import { registerRoute, registry } from '../core/registry.js';
import { currentStreak, bestStreak, totalDone, isDone, isMended, isRest, isScheduled, goalLabel } from '../core/habits.js';
import { addDays, parseKey, dayKey, weekday, MONTH_NAMES, WEEKDAY_LETTERS } from '../core/dates.js';
import { icon, tally } from '../ui/icons.js';
import { h, actions } from '../ui/dom.js';
import { openEditor } from './habit-editor.js';
import { openQuantity } from './quantity.js';
import { openSheet } from '../ui/sheet.js';

let month = null; // 'YYYY-MM-01' being shown

function monthGrid(habit, log, todayKey) {
  const first = month;
  const d0 = parseKey(first);
  const daysIn = new Date(d0.getFullYear(), d0.getMonth() + 1, 0).getDate();
  const lead = weekday(first);
  let cells = WEEKDAY_LETTERS.map((l) => `<span class="h">${l}</span>`).join('');
  cells += '<span class="blank"></span>'.repeat(lead);
  for (let i = 0; i < daysIn; i++) {
    const k = addDays(first, i);
    const cls = [isDone(habit, log, k) ? 'done' : '', isMended(log, k) ? 'mended' : '', k === todayKey ? 'today' : ''].join(' ');
    const off = !isScheduled(habit, k) || isRest(log, k);
    cells += `<button class="${cls}" data-action="day" data-k="${k}" ${k > todayKey || k < habit.createdAt ? 'disabled' : ''} style="${off && !isDone(habit, log, k) ? 'opacity:.45' : ''}" aria-label="${k}">${i + 1}</button>`;
  }
  return cells;
}

function render(el, ctx, id) {
  const habit = ctx.store.habit(id);
  if (!habit) { el.innerHTML = '<div class="screen"><p class="muted">that habit is gone.</p></div>'; return; }
  const todayKey = ctx.today();
  if (!month) month = todayKey.slice(0, 8) + '01';
  const log = ctx.store.log(id);
  const streak = currentStreak(habit, log, todayKey);
  const best = bestStreak(habit, log, todayKey);
  const total = totalDone(habit, log);
  const groups = Math.floor(total / 5);
  const rest = total % 5;
  const m = parseKey(month);

  el.innerHTML = `<div class="screen">
    <div class="detail-top">
      <button class="icon-btn" data-action="back" aria-label="back">${icon('back')}</button>
      <button class="pill-btn" data-action="edit">edit</button>
    </div>
    <div class="detail-name">${icon(habit.icon)}<h1 class="display">${h(habit.name)}</h1></div>
    <p class="muted italic" style="margin:-8px 0 12px">${h(goalLabel(habit))}</p>

    <div class="card trio">
      <div><span class="num">${streak.count}</span><span class="muted">${streak.unit === 'weeks' ? 'week' : 'day'} streak</span></div>
      <div><span class="num">${best}</span><span class="muted">best</span></div>
      <div><span class="num">${total}</span><span class="muted">done</span></div>
    </div>

    <div class="section-label">total</div>
    <div class="card">
      <div style="display:flex;align-items:baseline;gap:6px;margin-bottom:12px"><span class="num" style="font-size:30px">${total}</span><span class="muted italic">days</span></div>
      <div class="tally-wall">${Array.from({ length: groups }, () => tally(5)).join('')}${rest ? tally(rest) : ''}${total ? '' : '<span class="muted italic">the first mark is the hardest.</span>'}</div>
    </div>

    <div class="section-label">the page</div>
    <div class="card">
      <div class="row" style="margin-bottom:10px">
        <button class="icon-btn" style="flex:none;box-shadow:none" data-action="month" data-d="-1" aria-label="previous month">${icon('back')}</button>
        <div class="title" style="text-align:center">${MONTH_NAMES[m.getMonth()]} ${m.getFullYear()}</div>
        <button class="icon-btn" style="flex:none;box-shadow:none;transform:scaleX(-1)" data-action="month" data-d="1" aria-label="next month">${icon('back')}</button>
      </div>
      <div class="cal">${monthGrid(habit, log, todayKey)}</div>
      <p class="muted small italic" style="margin:10px 2px 0">tap a past day to fix it.</p>
    </div>
    <div id="detail-ext"></div>
  </div>`;

  const ext = el.querySelector('#detail-ext');
  registry.detail.forEach((s) => { const box = document.createElement('div'); ext.append(box); s.render(box, habit, ctx); });
}

function dayMenu(habit, k, ctx) {
  const log = ctx.store.log(habit.id);
  const done = isDone(habit, log, k);
  openSheet({
    title: k,
    body: `<div class="stack">
      ${habit.goal.type === 'quantity' ? '<button class="btn primary" data-action="amount">log an amount</button>'
        : `<button class="btn primary" data-action="toggle">${done ? 'unmark' : 'mark as done'}</button>`}
      <button class="btn quiet" data-action="rest">${isRest(log, k) ? 'not a rest day' : 'rest day'}</button>
      ${!done && !isMended(log, k) && k < ctx.today() ? `<button class="btn quiet" data-action="mend">use a mend (${ctx.store.state.mends.balance} left)</button>` : ''}
    </div>`,
    mount(el, close) {
      actions(el, {
        toggle: () => { ctx.store.setValue(habit.id, k, done ? 0 : 1); close(); },
        amount: () => { close(); openQuantity(habit, k, ctx); },
        rest: () => { ctx.store.setRest(habit.id, k, !isRest(log, k)); close(); },
        mend: () => { if (!ctx.store.useMend(habit.id, k)) ctx.toast('no mends left. earn one with a full week.'); close(); },
      });
    },
  });
}

registerRoute({
  match: /^habit\/([\w-]+)$/,
  render(el, ctx, [, id]) {
    month = null;
    const draw = () => render(el, ctx, id);
    draw();
    actions(el, {
      back: () => history.length > 1 ? history.back() : ctx.navigate('habits'),
      edit: () => openEditor(ctx, ctx.store.habit(id)),
      month: (b) => {
        const d = parseKey(month);
        d.setMonth(d.getMonth() + Number(b.dataset.d), 1);
        month = dayKey(d); draw();
      },
      day: (b) => dayMenu(ctx.store.habit(id), b.dataset.k, ctx),
    });
    return draw; // re-run on store changes
  },
});
