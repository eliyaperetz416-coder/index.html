// Routines: steps with a timer (counts down) or stopwatch (counts up), worked through one at a time
// on a flip-clock screen. A routine can belong to a habit: finishing every step marks the habit.
//
// Hooks used: route routine/<id>, card add-on ("start routine"), habit page section,
// habit editor section, settings section. Data: store.ext('routines') (see logic.js).
import {
  registerRoute, registerCardAddon, registerDetailSection, registerEditorSection, registerSettingsSection, onBoot,
} from '../../core/registry.js';
import { summaryLine, clock } from './logic.js';
import { routines, routineOf, getRoutine, activeRun, begin, history } from './data.js';
import { openRoutineEditor } from './editor.js';
import { renderRoutine, leaveRunScreen } from './run.js';
import { longDate } from '../../core/dates.js';

// this feature's stylesheet
const css = document.createElement('link');
css.rel = 'stylesheet';
css.href = new URL('./routines.css', import.meta.url).href;
document.head.append(css);

let appCtx = null;

/** Open a routine: begin it (unless another is running) and show its screen. */
function startRoutine(ctx, id) {
  const r = getRoutine(ctx.store, id);
  if (!r) return;
  const run = activeRun(ctx.store);
  if (!run && r.steps.length) begin(ctx.store, r, Date.now(), ctx.today());
  ctx.navigate('routine/' + encodeURIComponent(id));
}

registerRoute({ match: /^routine\/(.+)$/, render: renderRoutine });

// "start routine" row on a habit's card (today only)
registerCardAddon({
  id: 'routines', order: 30,
  render(habit, dayKey, ctx) {
    if (dayKey !== ctx.today()) return '';
    const r = routineOf(ctx.store, habit.id);
    if (!r || !r.steps.length) return '';
    const running = activeRun(ctx.store)?.routineId === r.id;
    return `<div class="rt-card-row">
      <span class="rt-card-text"><b>${ctx.h(r.name)}</b><span class="muted small italic">${running ? 'in progress' : ctx.h(summaryLine(r))}</span></span>
      <button class="rt-card-btn" data-routine-start="${r.id}" aria-label="${running ? 'continue' : 'start'} routine ${ctx.h(r.name)}">${running ? 'continue' : 'start'}</button>
    </div>`;
  },
});

// a "routine" block on the habit page
registerDetailSection({
  id: 'routines', order: 30,
  render(el, habit, ctx) {
    const { h } = ctx;
    const r = routineOf(ctx.store, habit.id);
    if (!r) {
      el.innerHTML = `<div class="section-label">routine</div>
        <div class="card rt-empty"><p class="muted italic">break it into steps, with a timer or a stopwatch.</p>
        <button class="btn quiet" data-routine-new="${habit.id}" data-name="${h(habit.name)}">add a routine</button></div>`;
      return;
    }
    const last = history(ctx.store).find((x) => x.routineId === r.id);
    el.innerHTML = `<div class="section-label">routine</div>
      <div class="card">
        <div class="title">${h(r.name)}</div>
        <ol class="rt-list plain">${r.steps.map((s) => `<li><span class="grow">${h(s.name)}</span>
          <span class="muted small italic">${s.mode === 'timer' ? clock(s.seconds) : s.mode === 'stopwatch' ? 'stopwatch' : ''}</span></li>`).join('')}</ol>
        ${last ? `<p class="muted small italic" style="margin:0 0 12px">last time · ${longDate(last.day)} · ${clock(last.seconds)}</p>` : ''}
        <div class="row">
          <button class="btn primary" data-routine-start="${r.id}">start</button>
          <button class="btn quiet" data-routine-edit="${r.id}">edit steps</button>
        </div>
      </div>`;
  },
});

// "routine" field in the add / edit habit sheet
function editorField(el, draft, ctx) {
  const r = routineOf(ctx.store, draft.id);
  el.innerHTML = r
    ? `<div class="rt-editor-field"><span class="grow"><b>${ctx.h(r.name)}</b> <span class="muted small italic">${ctx.h(summaryLine(r))}</span></span>
        <button type="button" class="pill-btn" data-routine-edit="${r.id}" data-refresh>edit</button></div>`
    : `<div class="rt-editor-field"><span class="grow muted small italic">steps with a timer or stopwatch</span>
        <button type="button" class="pill-btn" data-routine-new="${draft.id}" data-refresh>add steps</button></div>`;
  el.refreshRoutine = () => editorField(el, draft, ctx);
}
registerEditorSection({ id: 'routines', order: 30, title: 'routine', render: editorField, collect() {} });

// settings: every routine, linked or not
registerSettingsSection({
  id: 'routines', order: 30, title: 'routines', hint: 'step by step, with a timer or a stopwatch.',
  summary(ctx) { const n = routines(ctx.store).length; return n ? `${n} ${n === 1 ? 'routine' : 'routines'}` : 'step by step, with a timer or a stopwatch.'; },
  render(el, ctx) {
    const { h, store } = ctx;
    const list = routines(store);
    el.innerHTML = `<div class="stack">
      ${list.length ? `<div class="optlist">${list.map((r) => {
        const hb = r.habitId && store.habit(r.habitId);
        return `<a class="opt" href="#/routine/${encodeURIComponent(r.id)}"><span><span class="t">${h(r.name)}</span><br>
          <span class="s">${h(summaryLine(r))}${hb ? ` · for “${h(hb.name)}”` : ''}</span></span></a>`;
      }).join('')}</div>` : ''}
      <button class="btn quiet" data-routine-new="">new routine</button>
    </div>`;
  },
});

onBoot((ctx) => {
  appCtx = ctx;
  document.addEventListener('click', (e) => {
    const b = e.target.closest('[data-routine-start],[data-routine-edit],[data-routine-new]');
    if (!b) return;
    e.preventDefault();
    e.stopPropagation();
    const field = b.closest('.ext');   // inside the habit editor: redraw our field after saving
    const onSaved = () => field?.refreshRoutine?.();
    if (b.dataset.routineStart) startRoutine(appCtx, b.dataset.routineStart);
    else if (b.dataset.routineEdit) openRoutineEditor(appCtx, { id: b.dataset.routineEdit, onSaved });
    else {
      // new routine: from the habit editor the habit's name is in the open form
      const habitId = b.dataset.routineNew || null;
      const name = b.dataset.name || (field && document.getElementById('e-name')?.value.trim()) || '';
      openRoutineEditor(appCtx, { habitId, name, onSaved });
    }
  }, true);
  addEventListener('hashchange', () => { if (!/^#\/routine\//.test(location.hash)) leaveRunScreen(); });
});
