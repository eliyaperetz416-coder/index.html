// The routine editor sheet: name, linked habit, and steps (timer / stopwatch / no clock).
import { newRoutine, newStep } from './logic.js';
import { saveRoutine, deleteRoutine, getRoutine } from './data.js';
import { actions, $, $$ } from '../../ui/dom.js';

const MODE_LABEL = { timer: 'timer', stopwatch: 'stopwatch', plain: 'no clock' };

/**
 * openRoutineEditor(ctx, { id, habitId, name, onSaved })
 *  - id: edit that routine; otherwise a new one (linked to habitId when given).
 */
export function openRoutineEditor(ctx, { id, habitId = null, name = '', onSaved } = {}) {
  const { store, h, icons } = ctx;
  const existing = id ? getRoutine(store, id) : null;
  const draft = structuredClone(existing || newRoutine({ habitId, name, createdAt: ctx.today() }));
  if (!draft.steps.length) draft.steps.push(newStep());
  const isNew = !existing;
  const habits = store.activeHabits().map((hb) => ({ id: hb.id, name: hb.name }));
  // a habit still being added (its editor is open underneath) isn't in the store yet
  if (draft.habitId && !habits.some((hb) => hb.id === draft.habitId)) habits.unshift({ id: draft.habitId, name: name || 'this habit' });

  const stepRow = (s, i, n) => `
    <div class="rt-step card" data-step="${s.id}">
      <div class="rt-step-head">
        <span class="rt-num">${i + 1}</span>
        <input class="input rt-name" maxlength="80" placeholder="${i === 0 ? 'put the kettle on' : 'next step'}" value="${h(s.name)}" aria-label="step ${i + 1} name" autocomplete="off">
      </div>
      <div class="seg rt-mode">${Object.entries(MODE_LABEL).map(([m, l]) =>
        `<button data-action="mode" data-i="${i}" data-v="${m}" aria-pressed="${s.mode === m}">${l}</button>`).join('')}</div>
      ${s.mode === 'timer' ? `<div class="rt-time">
          <label><input class="input rt-min" type="number" inputmode="numeric" min="0" max="600" value="${Math.floor(s.seconds / 60)}" aria-label="minutes"><span class="muted small">min</span></label>
          <label><input class="input rt-sec" type="number" inputmode="numeric" min="0" max="59" value="${s.seconds % 60}" aria-label="seconds"><span class="muted small">sec</span></label>
        </div>` : `<p class="muted small italic rt-mode-hint">${s.mode === 'stopwatch' ? 'counts up until you complete the step.' : 'just a step to tick off.'}</p>`}
      <div class="rt-step-tools">
        <button class="icon-btn" data-action="up" data-i="${i}" aria-label="move step up" ${i === 0 ? 'disabled' : ''}>${icons.icon('up')}</button>
        <button class="icon-btn" data-action="down" data-i="${i}" aria-label="move step down" ${i === n - 1 ? 'disabled' : ''}>${icons.icon('down')}</button>
        <button class="pill-btn rt-remove" data-action="remove" data-i="${i}">remove</button>
      </div>
    </div>`;

  const body = () => `
    <label class="field"><span>name</span>
      <input class="input" id="rt-title" maxlength="60" placeholder="morning" value="${h(draft.name)}" autocomplete="off"></label>
    <label class="field"><span>for habit</span>
      <select class="input" id="rt-habit">
        <option value="">none, just a routine</option>
        ${habits.map((hb) => `<option value="${hb.id}" ${draft.habitId === hb.id ? 'selected' : ''}>${h(hb.name)}</option>`).join('')}
      </select>
      <span class="muted small italic rt-field-hint">finishing every step marks the habit for the day.</span></label>
    <div class="field"><span>steps</span>
      <div class="stack rt-steps">${draft.steps.map((s, i) => stepRow(s, i, draft.steps.length)).join('')}</div>
      <button class="btn quiet rt-add" data-action="add">${icons.icon('plus')} add a step</button>
    </div>
    <div class="stack" style="margin-top:8px">
      <button class="btn primary" data-action="save">${isNew ? 'save routine' : 'save'}</button>
      ${isNew ? '' : '<button class="btn danger" data-action="delete">delete routine</button>'}
    </div>`;

  ctx.sheet({
    title: isNew ? 'new routine' : 'edit routine',
    body: body(),
    mount(el, close) {
      const read = () => {
        draft.name = $('#rt-title', el).value;
        draft.habitId = $('#rt-habit', el).value || null;
        $$('.rt-step', el).forEach((row, i) => {
          const s = draft.steps[i];
          s.name = $('.rt-name', row).value;
          if (s.mode === 'timer') {
            const m = Math.max(0, Number($('.rt-min', row).value) || 0);
            const sec = Math.max(0, Math.min(59, Number($('.rt-sec', row).value) || 0));
            s.seconds = Math.max(1, Math.round(m * 60 + sec));
          }
        });
      };
      const redraw = (focusLast = false) => {
        read();
        el.innerHTML = body();
        if (focusLast) $$('.rt-name', el).at(-1)?.focus();
      };
      const idx = (b) => Number(b.dataset.i);
      if (isNew && !draft.name) setTimeout(() => $('#rt-title', el)?.focus(), 250);
      actions(el, {
        mode: (b) => { read(); const s = draft.steps[idx(b)]; s.mode = b.dataset.v; if (s.mode === 'timer' && !s.seconds) s.seconds = 60; redraw(); },
        add: () => { read(); draft.steps.push(newStep()); redraw(true); },
        remove: (b) => { read(); draft.steps.splice(idx(b), 1); if (!draft.steps.length) draft.steps.push(newStep()); redraw(); },
        up: (b) => { read(); const i = idx(b); [draft.steps[i - 1], draft.steps[i]] = [draft.steps[i], draft.steps[i - 1]]; redraw(); },
        down: (b) => { read(); const i = idx(b); [draft.steps[i + 1], draft.steps[i]] = [draft.steps[i], draft.steps[i + 1]]; redraw(); },
        save: () => {
          read();
          if (!draft.name.trim()) {
            const hb = draft.habitId && habits.find((x) => x.id === draft.habitId);
            if (hb) draft.name = hb.name; else { $('#rt-title', el).focus(); ctx.toast('give it a name'); return; }
          }
          if (!draft.steps.some((s) => s.name.trim())) { $('.rt-name', el)?.focus(); ctx.toast('add at least one step'); return; }
          const saved = saveRoutine(store, draft);
          close();
          ctx.toast('routine saved');
          onSaved?.(saved);
        },
        delete: () => {
          if (!confirm(`delete the routine "${draft.name}"? the habit stays.`)) return;
          deleteRoutine(store, draft.id);
          close();
          onSaved?.(null);
        },
      });
    },
  });
}
