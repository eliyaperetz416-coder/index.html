// Log an amount for a quantity habit (pages, minutes, km...).
import { openSheet } from '../ui/sheet.js';
import { icon } from '../ui/icons.js';
import { h, actions, haptic } from '../ui/dom.js';
import { valueOn } from '../core/habits.js';
import { longDate } from '../core/dates.js';

export function openQuantity(habit, day, ctx) {
  const target = habit.goal.target || 1;
  let v = valueOn(ctx.store.log(habit.id), day);
  const step = target >= 50 ? 5 : 1;
  const quick = [...new Set([Math.round(target / 4), Math.round(target / 2), target].filter((x) => x > 0))];
  openSheet({
    title: habit.name,
    body: `<div class="qty">
      <span class="muted small">${longDate(day)}</span>
      <div class="stepper">
        <button data-action="dec" aria-label="less">${icon('minus')}</button>
        <div style="text-align:center"><div class="big num" id="qv">${v}</div><div class="of">of ${target} ${h(habit.goal.unit)}</div></div>
        <button data-action="inc" aria-label="more">${icon('plus')}</button>
      </div>
      <div class="quick">${quick.map((q) => `<button data-action="add" data-n="${q}">+${q}</button>`).join('')}</div>
      <input class="input" id="qin" type="number" inputmode="decimal" min="0" step="any" value="${v || ''}" placeholder="type an amount" style="max-width:200px;text-align:center">
      <div class="row" style="width:100%"><button class="btn quiet" data-action="clear">clear</button><button class="btn primary" data-action="save">save</button></div>
    </div>`,
    mount(el, close) {
      const out = el.querySelector('#qv');
      const input = el.querySelector('#qin');
      const set = (n) => { v = Math.max(0, Math.round(n * 100) / 100); out.textContent = v; input.value = v || ''; haptic(5); };
      input.addEventListener('input', () => { v = Math.max(0, Number(input.value) || 0); out.textContent = v; });
      actions(el, {
        inc: () => set(v + step),
        dec: () => set(v - step),
        add: (b) => set(v + Number(b.dataset.n)),
        clear: () => { ctx.store.setValue(habit.id, day, 0); close(); },
        save: () => { ctx.store.setValue(habit.id, day, v); if (v >= target) ctx.toast('kept, in ink.'); close(); },
      });
    },
  });
}
