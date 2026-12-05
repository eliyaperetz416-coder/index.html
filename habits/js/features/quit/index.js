// Quit habits: "days clean" counter, slip logging, longest clean run. Owner: quit thread.
// A quit habit is still marked day by day with the core check (a clean day). This feature adds
// the slip log on top, kept in store.ext('quit').
import { registerCardAddon, registerDetailSection, onBoot } from '../../core/registry.js';
import { openSheet } from '../../ui/sheet.js';
import { actions } from '../../ui/dom.js';
import { longDate } from '../../core/dates.js';
import {
  QUIT_DEFAULTS, slipsOf, daysClean, timeClean, longestClean, slipCounts, slippedOn,
  addSlip, removeSlip, daysWord, lastSlip,
} from './logic.js';

const css = document.createElement('link');
css.rel = 'stylesheet';
css.href = new URL('./quit.css', import.meta.url).href;
document.head.append(css);

const data = (store) => store.ext('quit', QUIT_DEFAULTS);

function slipSheet(ctx, habit, day) {
  const isToday = day === ctx.today();
  openSheet({
    title: 'a slip',
    body: `<p class="muted italic" style="margin:0 0 14px">it happens. the count starts again; the marks you made stay.</p>
      <label class="field"><span>what happened? (optional)</span>
        <input class="input" id="slip-note" maxlength="80" placeholder="${isToday ? 'tired, long day' : ''}" autocomplete="off"></label>
      <div class="stack" style="margin-top:8px">
        <button class="btn primary" data-action="log">log the slip${isToday ? '' : ` on ${longDate(day)}`}</button>
        <button class="btn quiet" data-action="cancel">not now</button>
      </div>`,
    mount(el, close) {
      actions(el, {
        log: () => {
          const note = el.querySelector('#slip-note').value.trim();
          const at = isToday ? new Date().toISOString() : new Date(`${day}T12:00:00`).toISOString();
          ctx.store.update((s) => { s.ext.quit = addSlip(data(ctx.store), habit.id, { day, at, note }); }, 'quit');
          ctx.store.setValue(habit.id, day, 0); // a slip day is not a clean day
          close();
          ctx.toast('noted. day one starts now.');
        },
        cancel: close,
      });
    },
  });
}

registerCardAddon({
  id: 'quit', order: 20,
  render(habit, day, ctx) {
    if (habit.kind !== 'quit') return '';
    const slips = slipsOf(data(ctx.store), habit.id);
    const n = daysClean(habit, slips, day);
    const slipped = slippedOn(slips, day);
    const label = slipped
      ? `slipped ${day === ctx.today() ? 'today' : 'that day'}. tomorrow is a clean page.`
      : lastSlip(slips) ? `<b>${n}</b> ${daysWord(n)} since the last slip` : `<b>${n}</b> ${daysWord(n)} clean`;
    return `<div class="quit-row"><span class="grow">${label}</span>
      <button data-quit-slip="${habit.id}" data-day="${day}">${slipped ? 'again' : 'i slipped'}</button></div>`;
  },
});

registerDetailSection({
  id: 'quit', order: 10,
  render(el, habit, ctx) {
    if (habit.kind !== 'quit') return;
    const todayKey = ctx.today();
    const slips = slipsOf(data(ctx.store), habit.id);
    const t = timeClean(habit, slips);
    const longest = longestClean(habit, slips, todayKey);
    const c = slipCounts(slips, todayKey);
    const recent = slips.slice(-8).reverse();
    el.innerHTML = `<div class="section-label">${lastSlip(slips) ? 'since the last slip' : 'clean since the start'}</div>
      <div class="card quit-since">
        <div class="big"><span class="num">${t.days}</span><span class="muted italic">${daysWord(t.days)}</span>
          <span class="num small-num">${t.hours}</span><span class="muted italic">${t.hours === 1 ? 'hour' : 'hours'}</span></div>
        <button class="btn quiet" data-quit-slip="${habit.id}" data-day="${todayKey}">i slipped</button>
      </div>
      <div class="card trio" style="margin-top:var(--gap)">
        <div><span class="num">${longest}</span><span class="muted">longest clean</span></div>
        <div><span class="num">${c.month}</span><span class="muted">slips · 30 days</span></div>
        <div><span class="num">${c.total}</span><span class="muted">slips in all</span></div>
      </div>
      ${recent.length ? `<div class="section-label">slips</div>
      <div class="card quit-list">${recent.map((s) => `<div class="quit-slip">
          <span class="grow"><b>${longDate(s.day)}</b>${s.note ? ` <span class="muted italic">· ${ctx.h(s.note)}</span>` : ''}</span>
          <button data-quit-undo="${habit.id}" data-at="${ctx.h(s.at)}" aria-label="remove this slip">remove</button></div>`).join('')}
      </div>` : ''}`;
  },
});

onBoot((ctx) => {
  document.addEventListener('click', (e) => {
    const slip = e.target.closest('[data-quit-slip]');
    if (slip) {
      e.preventDefault();
      const habit = ctx.store.habit(slip.dataset.quitSlip);
      if (habit) slipSheet(ctx, habit, slip.dataset.day || ctx.today());
      return;
    }
    const undo = e.target.closest('[data-quit-undo]');
    if (undo) {
      e.preventDefault();
      ctx.store.update((s) => { s.ext.quit = removeSlip(data(ctx.store), undo.dataset.quitUndo, undo.dataset.at); }, 'quit');
      ctx.toast('slip removed');
    }
  });
});
