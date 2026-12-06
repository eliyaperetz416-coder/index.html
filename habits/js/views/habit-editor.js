// Add / edit a habit. Features add fields through registerEditorSection (routines, reminders...).
import { openSheet } from '../ui/sheet.js';
import { icon, HABIT_ICONS } from '../ui/icons.js';
import { h, actions, $ } from '../ui/dom.js';
import { registry } from '../core/registry.js';
import { ALL_DAYS, newHabit } from '../core/habits.js';
import { WEEKDAY_LETTERS } from '../core/dates.js';

export function openEditor(ctx, existing, preset = null) {
  const draft = structuredClone(existing || newHabit({ createdAt: ctx.today(), ...(preset || {}) }));
  const isNew = !existing;

  const body = () => `
    <label class="field"><span>name</span>
      <input class="input" id="e-name" maxlength="60" placeholder="read a little" value="${h(draft.name)}" autocomplete="off"></label>

    <div class="field"><span>kind</span>
      <div class="seg">
        <button data-action="kind" data-v="build" aria-pressed="${draft.kind === 'build'}">build</button>
        <button data-action="kind" data-v="quit" aria-pressed="${draft.kind === 'quit'}">quit</button>
      </div></div>

    <div class="field"><span>how often</span>
      <div class="seg">
        <button data-action="cadence" data-v="daily" aria-pressed="${draft.schedule.type === 'daily'}">on days</button>
        <button data-action="cadence" data-v="weekly" aria-pressed="${draft.schedule.type === 'weekly'}">times a week</button>
      </div>
      ${draft.schedule.type === 'daily'
        ? `<div class="days" style="margin-top:8px">${ALL_DAYS.map((d) => `<button data-action="day" data-d="${d}" aria-pressed="${draft.schedule.days.includes(d)}" aria-label="day ${d + 1}">${WEEKDAY_LETTERS[d]}</button>`).join('')}</div>`
        : `<div class="days" style="margin-top:8px">${[1, 2, 3, 4, 5, 6].map((n) => `<button data-action="times" data-n="${n}" aria-pressed="${draft.schedule.times === n}">${n}</button>`).join('')}</div>`}
    </div>

    <div class="field"><span>goal</span>
      <div class="seg">
        <button data-action="goal" data-v="check" aria-pressed="${draft.goal.type === 'check'}">just do it</button>
        <button data-action="goal" data-v="quantity" aria-pressed="${draft.goal.type === 'quantity'}">an amount</button>
      </div>
      ${draft.goal.type === 'quantity' ? `<div class="row" style="margin-top:8px">
        <input class="input" id="e-target" type="number" inputmode="decimal" min="1" step="any" value="${draft.goal.target || ''}" placeholder="20">
        <input class="input" id="e-unit" maxlength="16" value="${h(draft.goal.unit || '')}" placeholder="pages"></div>` : ''}
    </div>

    <div class="field"><span>icon</span>
      <div class="icon-grid">${HABIT_ICONS.map((n) => `<button data-action="icon" data-v="${n}" aria-pressed="${draft.icon === n}" aria-label="${n}">${icon(n)}</button>`).join('')}</div></div>

    ${registry.editor.map((s) => `<div class="field" data-section="${s.id}"><span>${h(s.title || s.id)}</span><div class="ext"></div></div>`).join('')}

    <div class="stack" style="margin-top:8px">
      <button class="btn primary" data-action="save">${isNew ? 'add habit' : 'save'}</button>
      ${isNew ? '' : `<div class="row"><button class="btn quiet" data-action="archive">archive</button><button class="btn danger" data-action="delete">delete</button></div>`}
    </div>`;

  openSheet({
    title: isNew ? 'new habit' : 'edit habit',
    body: body(),
    mount(el, close) {
      const read = () => {
        draft.name = $('#e-name', el)?.value.trim() ?? draft.name;
        if (draft.goal.type === 'quantity') {
          draft.goal.target = Number($('#e-target', el)?.value) || draft.goal.target || 1;
          draft.goal.unit = $('#e-unit', el)?.value.trim() ?? draft.goal.unit;
        }
        registry.editor.forEach((s) => s.collect?.($(`[data-section="${s.id}"] .ext`, el), draft));
      };
      const mountSections = () => registry.editor.forEach((s) => s.render?.($(`[data-section="${s.id}"] .ext`, el), draft, ctx));
      const redraw = () => { read(); el.innerHTML = body(); mountSections(); };
      mountSections();
      if (isNew) setTimeout(() => $('#e-name', el)?.focus(), 250);
      actions(el, {
        kind: (b) => { draft.kind = b.dataset.v; redraw(); },
        cadence: (b) => {
          draft.schedule = b.dataset.v === 'daily' ? { type: 'daily', days: [...ALL_DAYS] } : { type: 'weekly', times: 3 };
          redraw();
        },
        day: (b) => {
          const d = Number(b.dataset.d);
          const days = draft.schedule.days;
          draft.schedule.days = days.includes(d) ? days.filter((x) => x !== d) : [...days, d].sort();
          if (!draft.schedule.days.length) draft.schedule.days = [d];
          redraw();
        },
        times: (b) => { draft.schedule.times = Number(b.dataset.n); redraw(); },
        goal: (b) => { draft.goal = b.dataset.v === 'quantity' ? { type: 'quantity', target: draft.goal.target || 10, unit: draft.goal.unit || 'minutes' } : { type: 'check' }; redraw(); },
        icon: (b) => { draft.icon = b.dataset.v; redraw(); },
        save: () => {
          read();
          if (!draft.name) { $('#e-name', el).focus(); ctx.toast('give it a name'); return; }
          if (isNew) ctx.store.addHabit(draft); else ctx.store.saveHabit(draft);
          close();
        },
        archive: () => { ctx.store.archiveHabit(draft.id); close(); ctx.navigate('habits'); ctx.toast('archived. its ink stays.'); },
        delete: () => {
          if (!confirm(`delete "${draft.name}" and all its marks?`)) return;
          ctx.store.deleteHabit(draft.id); close(); ctx.navigate('habits');
        },
      });
    },
  });
}
