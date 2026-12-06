// The habits tab: today's list. Owner: core thread.
import { registerTab, registry } from '../core/registry.js';
import { addDays, longDate, weekDays, weekday, WEEKDAY_LETTERS, WEEKDAY_NAMES } from '../core/dates.js';
import {
  habitsForDay, daySummary, daysShowingUp, keptOn, isDone, isMended, isRest, isScheduled,
  currentStreak, totalDone, mendableDay, goalLabel, valueOn, weekProgress, weekProgressLabel,
} from '../core/habits.js';
import { icon, tally, logoMark } from '../ui/icons.js';
import { APP_NAME } from '../core/brand.js';
import { h, actions, haptic } from '../ui/dom.js';
import { openEditor } from './habit-editor.js';
import { openQuantity } from './quantity.js';

let viewDay = null; // null = today
let editing = false;

export function weekStrip(habit, log, day, todayKey) {
  return `<div class="wk ${habit.kind === 'quit' ? 'quit' : ''}" aria-hidden="true">${weekDays(day).map((d, i) => {
    const cls = [];
    if (!isScheduled(habit, d) || isRest(log, d)) cls.push('off');
    else if (isDone(habit, log, d)) cls.push('done');
    else if (isMended(log, d)) cls.push('mended');
    else if (d < todayKey) cls.push('missed');
    if (d === day) cls.push('today');
    if (isDone(habit, log, d)) cls.push('done');
    return `<div class="${[...new Set(cls)].join(' ')}"><i></i><span>${WEEKDAY_LETTERS[i]}</span></div>`;
  }).join('')}</div>`;
}

function checkButton(habit, log, day) {
  const v = valueOn(log, day);
  const done = isDone(habit, log, day);
  const kept = keptOn(habit, log, day);
  const label = `${done ? 'unmark' : 'mark'} ${habit.name}`;
  if (habit.goal.type === 'quantity' && v > 0 && !done) {
    const p = Math.min(1, v / habit.goal.target);
    return `<button class="check partial" style="--p:${p}" data-v="${v}" data-action="check" data-id="${habit.id}" aria-label="${h(label)}">${icon('check')}</button>`;
  }
  return `<button class="check ${done || kept ? 'done' : ''}" data-action="check" data-id="${habit.id}" aria-pressed="${done}" aria-label="${h(label)}">${icon('check')}</button>`;
}

function card(habit, ctx, day, todayKey, index, count) {
  const { store } = ctx;
  const log = store.log(habit.id);
  const streak = currentStreak(habit, log, todayKey);
  const total = totalDone(habit, log);
  const mendDay = day === todayKey && store.state.mends.balance > 0 ? mendableDay(habit, log, todayKey) : null;
  const addons = registry.cardAddons.map((a) => a.render(habit, day, ctx) || '').join('');
  const unit = streak.unit === 'weeks' ? (streak.count === 1 ? 'week' : 'weeks') : (streak.count === 1 ? 'day' : 'days');
  return `<article class="card habit ${habit.kind === 'quit' ? 'inverse' : ''}" data-id="${habit.id}">
    <div class="habit-top">
      <div class="habit-icon">${icon(habit.icon)}</div>
      <button class="habit-name" data-action="${editing ? 'edit' : 'open'}" data-id="${habit.id}">
        <span class="title">${h(habit.name)}</span>
        <span class="muted">${h(goalLabel(habit))}</span>
        ${habit.schedule.type === 'weekly' ? `<span class="week-left">${h(weekProgressLabel(weekProgress(habit, log, day)))}</span>` : ''}
      </button>
      ${editing
        ? `<div class="reorder">
            <button data-action="move" data-d="-1" data-id="${habit.id}" aria-label="move up" ${index === 0 ? 'disabled' : ''}>${icon('up')}</button>
            <button data-action="move" data-d="1" data-id="${habit.id}" aria-label="move down" ${index === count - 1 ? 'disabled' : ''}>${icon('down')}</button></div>`
        : checkButton(habit, log, day)}
    </div>
    ${weekStrip(habit, log, day, todayKey)}
    <div class="habit-foot">
      ${tally(Math.min(total, 9))}
      <div class="streak"><span class="num">${streak.count}</span><span class="muted">${unit}</span></div>
    </div>
    ${mendDay ? `<div class="mend-offer">${icon('mend')}<span class="grow">missed ${mendDay === addDays(todayKey, -1) ? 'yesterday' : (habit.schedule.type === 'weekly' ? 'last week' : WEEKDAY_NAMES[weekday(mendDay)])}. keep the streak?</span>
      <button data-action="mend" data-id="${habit.id}" data-day="${mendDay}">use a mend</button></div>` : ''}
    ${addons}
  </article>`;
}

// First run: what the word means, then one habit to start with.
const STARTERS = [
  { name: 'read a little', icon: 'book', goal: { type: 'quantity', target: 20, unit: 'pages' } },
  { name: 'move my body', icon: 'run', goal: { type: 'quantity', target: 30, unit: 'minutes' } },
  { name: 'a quiet moment', icon: 'leaf', goal: { type: 'quantity', target: 10, unit: 'minutes' } },
  { name: 'less scrolling', icon: 'phone', kind: 'quit' },
  { name: 'drink water', icon: 'drop' },
  { name: 'write a line', icon: 'pen' },
];

function welcome() {
  return `<div class="welcome empty card">
    <div class="dict">
      <div><span class="word display">${APP_NAME}</span> <span class="pron">/kwīr/</span> <span class="pos">noun</span></div>
      <p>a gathering of pages, folded together and filled one day at a time.</p>
    </div>
    <h2 class="display">start with one habit</h2>
    <p class="muted">one tap and the day is done. the year fills in slowly, in ink.</p>
    <div class="starters">${STARTERS.map((st, i) => `<button class="starter" data-action="starter" data-i="${i}">${icon(st.icon)}<span>${h(st.name)}</span></button>`).join('')}</div>
    <div class="stack"><button class="btn primary" data-action="add">make your first mark</button>
    <button class="btn quiet" data-action="sample">fill with an example</button></div>
  </div>`;
}

function render(el, ctx) {
  const { store } = ctx;
  const todayKey = ctx.today();
  const day = viewDay && viewDay < todayKey ? viewDay : todayKey;
  const s = store.state;
  const list = habitsForDay(s.habits, day);
  const sum = daySummary(s.habits, s.logs, day);
  const pct = Math.round(sum.ratio * 100);
  const showing = daysShowingUp(s.habits, s.logs);

  el.innerHTML = `<div class="screen" id="habits-screen">
    <header class="topbar">
      <div class="brand">${APP_NAME} ${logoMark(24)}</div>
      <div class="spacer"></div>
      <span class="chip" title="mends keep a streak alive after a missed day">mends · <b>${s.mends.balance}</b></span>
      ${s.habits.length ? `<button class="pill-btn ${editing ? 'on' : ''}" data-action="toggle-edit">${editing ? 'done' : 'edit'}</button>` : ''}
      <button class="pill-btn round" data-action="add" aria-label="add a habit">${icon('plus')}</button>
    </header>

    <div class="today-head">
      <div>
        <div class="eyebrow">${WEEKDAY_NAMES[weekday(day)]}</div>
        <h1 class="display">${longDate(day)}</h1>
      </div>
      <div class="right">
        ${s.habits.length ? `<span class="small muted">showing up · ${showing} ${showing === 1 ? 'day' : 'days'}</span>` : ''}
        <div class="day-nav">
          <button class="icon-btn" data-action="prev-day" aria-label="previous day">${icon('back')}</button>
          ${day !== todayKey ? `<button class="icon-btn fwd" data-action="next-day" aria-label="next day">${icon('back')}</button>` : ''}
        </div>
        ${sum.total && sum.kept === sum.total ? `<button class="all-kept" data-action="share-day" aria-label="all kept. share the day">all kept ${icon('share')}</button>` : ''}
      </div>
    </div>

    ${sum.total ? `<div class="progress" aria-label="${pct}% kept"><div class="bar"><i style="width:${pct}%"></i></div><span class="pct">${pct}%</span></div>` : '<div style="height:18px"></div>'}

    ${s.habits.length === 0 ? welcome()
      : list.length === 0 ? `<div class="empty"><p>nothing asked of you ${day === todayKey ? 'today' : 'that day'}. rest.</p></div>`
      : `<div class="stack">${list.map((hb, i) => card(hb, ctx, day, todayKey, i, list.length)).join('')}</div>`}
  </div>`;
}

export function setViewDay(key) { viewDay = key; }

registerTab({
  id: 'habits', label: 'habits', icon: 'habits', order: 10,
  render(el, ctx) {
    render(el, ctx);
    if (el._habitsBound) return;
    el._habitsBound = true;
    const rerender = () => render(el, ctx);
    const dayShown = () => (viewDay && viewDay < ctx.today() ? viewDay : ctx.today());
    actions(el, {
      check(btn) {
        const hb = ctx.store.habit(btn.dataset.id);
        const day = dayShown();
        if (hb.goal.type === 'quantity') return openQuantity(hb, day, ctx);
        const done = isDone(hb, ctx.store.log(hb.id), day);
        ctx.store.setValue(hb.id, day, done ? 0 : 1);
        haptic();
        const again = el.querySelector(`.check[data-id="${hb.id}"]`);
        if (again && !done) again.classList.add('pop');
      },
      open(btn) { ctx.navigate(`habit/${btn.dataset.id}`); },
      edit(btn) { openEditor(ctx, ctx.store.habit(btn.dataset.id)); },
      add() { openEditor(ctx, null); },
      starter(btn) { openEditor(ctx, null, structuredClone(STARTERS[Number(btn.dataset.i)])); },
      'toggle-edit'() { editing = !editing; rerender(); },
      move(btn) { ctx.store.moveHabit(btn.dataset.id, Number(btn.dataset.d)); },
      mend(btn) {
        if (ctx.store.useMend(btn.dataset.id, btn.dataset.day)) ctx.toast('mended. the streak holds.');
      },
      sample() { ctx.store.seedSample(); },
      async 'share-day'() {
        try { const m = await import('../features/stats/share.js'); m.shareProgress(ctx); }
        catch { ctx.toast('all kept, in ink.'); }
      },
      'prev-day'() { viewDay = addDays(dayShown(), -1); rerender(); },
      'next-day'() { const n = addDays(dayShown(), 1); viewDay = n >= ctx.today() ? null : n; rerender(); },
    });
  },
});
