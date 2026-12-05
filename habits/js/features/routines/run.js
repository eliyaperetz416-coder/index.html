// The routine screen (#/routine/<id>): an intro page, then one step at a time with a
// flip-clock timer (counts down) or stopwatch (counts up), then a short "done" page.
import { stepClock, runElapsed, flipParts, setLabel, clock, summaryLine, advance, isFinished, pause, resume } from './logic.js';
import { getRoutine, activeRun, setActive, begin, endRun, linkedHabit, history as runHistory } from './data.js';
import { actions } from '../../ui/dom.js';
import { longDate } from '../../core/dates.js';

let finished = null;   // { routineId, summary, markedHabit } for the "done" page
let ticker = null;
let chimedFor = null;  // 'runStart:stepIndex' already chimed when its timer reached zero
let wakeLock = null;
let audio = null;

const RUN_CLASS = 'routine-running';

// ---- small device helpers (all optional: quietly do nothing where unsupported)

function unlockAudio() {
  try { audio = audio || new (window.AudioContext || window.webkitAudioContext)(); if (audio.state === 'suspended') audio.resume(); } catch { audio = null; }
}

function chime() {
  try { navigator.vibrate?.([120, 80, 120]); } catch { /* ignore */ }
  if (!audio) return;
  const t = audio.currentTime;
  [0, 0.22].forEach((d, i) => {
    const o = audio.createOscillator(), g = audio.createGain();
    o.type = 'sine'; o.frequency.value = i ? 1046.5 : 784;
    g.gain.setValueAtTime(0.0001, t + d);
    g.gain.exponentialRampToValueAtTime(0.25, t + d + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, t + d + 0.6);
    o.connect(g).connect(audio.destination);
    o.start(t + d); o.stop(t + d + 0.65);
  });
}

async function keepAwake(on) {
  try {
    if (on && !wakeLock && navigator.wakeLock && !document.hidden) {
      wakeLock = await navigator.wakeLock.request('screen');
      wakeLock.addEventListener?.('release', () => { wakeLock = null; });
    } else if (!on && wakeLock) { await wakeLock.release(); wakeLock = null; }
  } catch { wakeLock = null; }
}

export function leaveRunScreen() {
  clearInterval(ticker); ticker = null;
  document.body.classList.remove(RUN_CLASS);
  keepAwake(false);
}

// ---- flip clock

const flipCard = (value, label, i) => `
  <div class="flip" data-i="${i}">
    <span class="flip-label">${label}</span>
    <div class="flip-face">
      <span class="flip-half top">${value}</span><span class="flip-half bottom">${value}</span>
    </div>
  </div>`;

/** Update one card; animate the change unless the user prefers less motion. */
function setCard(card, value, label) {
  const face = card.querySelector('.flip-face');
  card.querySelector('.flip-label').textContent = label;
  const old = face.dataset.v;
  if (old === value) return;
  face.dataset.v = value;
  const top = face.querySelector('.top'), bottom = face.querySelector('.bottom');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (old === undefined || reduce) { top.textContent = value; bottom.textContent = value; return; }
  face.querySelectorAll('.flap').forEach((f) => f.remove());
  top.textContent = value;          // new number waits behind the falling flap
  const down = document.createElement('span');
  down.className = 'flip-half top flap down'; down.textContent = old;
  const up = document.createElement('span');
  up.className = 'flip-half bottom flap up'; up.textContent = value;
  face.append(down, up);
  up.addEventListener('animationend', () => { bottom.textContent = value; down.remove(); up.remove(); }, { once: true });
}

// ---- pages

function intro(el, ctx, routine) {
  const { h, icons } = ctx;
  const other = activeRun(ctx.store);
  const otherRoutine = other && other.routineId !== routine.id ? getRoutine(ctx.store, other.routineId) : null;
  const habit = linkedHabit(ctx.store, routine);
  const last = runHistory(ctx.store).find((x) => x.routineId === routine.id);
  el.innerHTML = `<div class="screen rt-intro">
    <div class="detail-top">
      <button class="icon-btn" data-action="back" aria-label="back">${icons.icon('back')}</button>
      <button class="pill-btn" data-action="edit">edit</button>
    </div>
    <div class="eyebrow">routine</div>
    <h1 class="display">${h(routine.name)}</h1>
    <p class="muted italic" style="margin:-4px 0 14px">${h(summaryLine(routine))}${habit ? ` · marks “${h(habit.name)}”` : ''}</p>
    <ol class="card rt-list">${routine.steps.map((s) => `<li><span class="grow">${h(s.name)}</span>
      <span class="muted small italic">${s.mode === 'timer' ? clock(s.seconds) : s.mode === 'stopwatch' ? 'stopwatch' : ''}</span></li>`).join('')}</ol>
    ${last ? `<p class="muted small italic" style="margin:12px 4px 0">last time · ${longDate(last.day)} · ${clock(last.seconds)}${last.complete ? '' : ' · ended early'}</p>` : ''}
    <div class="stack rt-intro-actions">
      ${otherRoutine
        ? `<p class="muted small italic" style="text-align:center">“${h(otherRoutine.name)}” is still open.</p>
           <button class="btn primary" data-action="go-other">continue “${h(otherRoutine.name)}”</button>
           <button class="btn quiet" data-action="replace">end it and begin this one</button>`
        : `<button class="btn primary" data-action="begin" ${routine.steps.length ? '' : 'disabled'}>begin</button>`}
    </div>
  </div>`;
}

function donePage(el, ctx, routine) {
  const { h } = ctx;
  const { summary: s, markedHabit } = finished;
  el.innerHTML = `<div class="screen rt-done">
    <div class="rt-done-mark" aria-hidden="true">${ctx.icons.icon('check')}</div>
    <div class="eyebrow">${s.complete ? 'routine done' : 'ended early'}</div>
    <h1 class="display">${h(routine?.name || s.name)}</h1>
    <div class="card trio">
      <div><span class="num">${clock(s.seconds)}</span><span class="muted">time</span></div>
      <div><span class="num">${s.done}</span><span class="muted">done</span></div>
      <div><span class="num">${s.skipped}</span><span class="muted">skipped</span></div>
    </div>
    ${markedHabit ? `<p class="italic rt-marked">“${h(markedHabit.name)}” is marked for today.</p>` : ''}
    <div class="stack rt-intro-actions">
      <button class="btn primary" data-action="home">back to today</button>
      <button class="btn quiet" data-action="again">see the routine</button>
    </div>
  </div>`;
}

function stepPage(el, ctx, routine, run) {
  const { h } = ctx;
  const i = run.stepIndex;
  const step = routine.steps[i];
  const n = routine.steps.length;
  el.innerHTML = `<div class="screen rt-run" data-run="${run.startedAt}:${i}">
    <header class="rt-top">
      <button class="rt-link" data-action="finish">finish</button>
      <div class="rt-title">${h(routine.name)}</div>
      <span class="rt-total" aria-label="time so far">0:00</span>
    </header>
    <div class="rt-bars" aria-hidden="true">${routine.steps.map((s, k) => {
      const r = run.results[k];
      return `<i class="${r ? (r.skipped ? 'skipped' : 'done') : k === i ? 'now' : ''}"><b></b></i>`;
    }).join('')}</div>

    <div class="rt-body">
      <div class="eyebrow">step ${i + 1} of ${n}</div>
      <h1 class="display rt-step-name">${h(step.name)}</h1>
      ${step.mode === 'plain' ? `<p class="muted italic rt-under">take your time.</p>` : `
      <button class="rt-clock" data-action="toggle" role="timer" aria-label="${step.mode === 'timer' ? 'timer' : 'stopwatch'}, tap to pause">
        ${flipCard('00', 'minutes', 0)}${flipCard('00', 'seconds', 1)}
      </button>
      <p class="muted small rt-under" aria-live="polite"></p>`}
    </div>

    <div class="rt-actions">
      <button class="btn primary" data-action="complete">${i === n - 1 ? 'complete routine' : 'complete step'}</button>
      <button class="rt-link" data-action="skip">skip step</button>
    </div>
  </div>`;
}

/** Refresh the moving parts of the step page (clock, total, bar, labels) without a re-render. */
function tick(el, ctx, routine) {
  const run = activeRun(ctx.store);
  if (!run || !el.isConnected) return;
  const step = routine.steps[run.stepIndex];
  if (!step) return;
  const now = Date.now();
  el.querySelector('.rt-total').textContent = clock(runElapsed(run, now));
  const c = stepClock(run, step, now);
  const bar = el.querySelector('.rt-bars .now b');
  if (bar) bar.style.width = step.mode === 'timer' ? `${Math.min(100, (c.elapsed / step.seconds) * 100)}%` : '';
  if (step.mode === 'plain') return;
  const parts = flipParts(c.shown);
  el.querySelectorAll('.flip').forEach((card, k) => setCard(card, parts.big[k], parts.labels[k]));
  const clockBtn = el.querySelector('.rt-clock');
  clockBtn.classList.toggle('paused', !!run.pausedAt);
  clockBtn.classList.toggle('over', c.finished);
  const under = el.querySelector('.rt-under');
  const text = run.pausedAt ? 'paused · tap the clock to go on'
    : step.mode === 'stopwatch' ? 'stopwatch · tap to pause'
    : c.finished ? `time's up${c.over >= 1 ? ` · +${clock(c.over)}` : ''}`
    : setLabel(step.seconds);
  if (under.textContent !== text) under.textContent = text;
  const tag = `${run.startedAt}:${run.stepIndex}`;
  if (step.mode === 'timer' && c.finished && chimedFor !== tag) {
    chimedFor = tag;
    if (c.over < 5) chime();    // don't chime for a timer that ran out while the app was away
  }
}

export function renderRoutine(el, ctx, m) {
  const id = decodeURIComponent(m[1]);
  let bound = false;

  const draw = () => {
    const { store } = ctx;
    const routine = getRoutine(store, id);
    clearInterval(ticker); ticker = null;
    if (!routine) {
      leaveRunScreen();
      el.innerHTML = `<div class="screen"><div class="detail-top"><button class="icon-btn" data-action="home" aria-label="back">${ctx.icons.icon('back')}</button></div>
        <p class="muted italic">that routine is gone.</p></div>`;
      return;
    }
    const run = activeRun(store);
    if (run && run.routineId === id && !isFinished(run, routine)) {
      finished = null;
      document.body.classList.add(RUN_CLASS);
      keepAwake(true);
      stepPage(el, ctx, routine, run);
      tick(el, ctx, routine);
      ticker = setInterval(() => { if (!el.isConnected) { leaveRunScreen(); return; } tick(el, ctx, routine); }, 200);
    } else {
      leaveRunScreen();
      if (finished && finished.routineId === id) donePage(el, ctx, routine);
      else intro(el, ctx, routine);
    }
  };

  const complete = (skipped) => {
    const { store } = ctx;
    const routine = getRoutine(store, id);
    const run = activeRun(store);
    if (!routine || !run) return;
    unlockAudio();
    const next = advance(run, routine, Date.now(), skipped);
    try { navigator.vibrate?.(10); } catch { /* ignore */ }
    if (isFinished(next, routine)) {
      setActive(store, next);
      finished = { routineId: id, ...endRun(store, Date.now()) };
      draw();
    } else setActive(store, next);
  };

  if (!bound) {
    bound = true;
    actions(el, {
      back: () => window.history.length > 1 ? window.history.back() : ctx.navigate('habits'),
      home: () => { finished = null; ctx.navigate('habits'); },
      again: () => { finished = null; draw(); },
      edit: () => import('./editor.js').then(({ openRoutineEditor }) => openRoutineEditor(ctx, { id })),
      begin: () => {
        unlockAudio();
        const routine = getRoutine(ctx.store, id);
        if (routine?.steps.length) begin(ctx.store, routine, Date.now(), ctx.today());
      },
      'go-other': () => ctx.navigate('routine/' + activeRun(ctx.store).routineId),
      replace: () => {
        endRun(ctx.store, Date.now());
        const routine = getRoutine(ctx.store, id);
        if (routine?.steps.length) begin(ctx.store, routine, Date.now(), ctx.today());
      },
      toggle: () => {
        unlockAudio();
        const run = activeRun(ctx.store);
        if (run) setActive(ctx.store, run.pausedAt ? resume(run, Date.now()) : pause(run, Date.now()));
      },
      complete: () => complete(false),
      skip: () => complete(true),
      finish: () => {
        const run = activeRun(ctx.store);
        if (!run) return;
        const left = getRoutine(ctx.store, id).steps.length - run.stepIndex;
        if (!confirm(`finish now? ${left} ${left === 1 ? 'step is' : 'steps are'} left, and the habit won't be marked.`)) return;
        finished = { routineId: id, ...endRun(ctx.store, Date.now()) };
        draw();
      },
    });
  }

  draw();
  return draw;
}
