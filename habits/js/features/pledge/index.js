// A promise to yourself: a commitment line and a signature, per habit (like signing the first page).
// Set when you add or edit a habit; shown on the habit's page. Data: habit.ext.pledge.
import { registerEditorSection, registerDetailSection } from '../../core/registry.js';
import { longDate } from '../../core/dates.js';
import { pledgeOf, suggestText, strokesToPath, safePath, SIG_W, SIG_H } from './logic.js';

const css = document.createElement('link');
css.rel = 'stylesheet';
css.href = new URL('./pledge.css', import.meta.url).href;
document.head.append(css);

const sigSvg = (d, cls = '') => `<svg class="sig ${cls}" viewBox="0 0 ${SIG_W} ${SIG_H}" aria-hidden="true"><path d="${safePath(d)}"/></svg>`;

function bindPad(pad, state, onChange) {
  let strokes = [];
  let drawing = null;
  const svg = pad.querySelector('svg');
  const path = svg.querySelector('path');
  const at = (e) => {
    const r = svg.getBoundingClientRect();
    return { x: ((e.clientX - r.left) / r.width) * SIG_W, y: ((e.clientY - r.top) / r.height) * SIG_H };
  };
  const show = () => { path.setAttribute('d', strokesToPath(drawing ? [...strokes, drawing] : strokes) || state.sig || ''); };
  pad.addEventListener('pointerdown', (e) => {
    if (e.target.closest('button')) return;
    e.preventDefault();
    pad.setPointerCapture?.(e.pointerId);
    if (!strokes.length && state.sig) state.sig = ''; // a fresh signature replaces the old one
    drawing = [at(e)];
    show();
  });
  pad.addEventListener('pointermove', (e) => { if (!drawing) return; drawing.push(at(e)); show(); });
  const end = () => {
    if (!drawing) return;
    strokes.push(drawing); drawing = null;
    state.sig = strokesToPath(strokes);
    show(); onChange();
  };
  pad.addEventListener('pointerup', end);
  pad.addEventListener('pointercancel', end);
  pad.querySelector('[data-pl-clear]').addEventListener('click', (e) => {
    e.preventDefault(); strokes = []; state.sig = ''; show(); onChange();
  });
  show();
}

registerEditorSection({
  id: 'pledge', order: 60, title: 'a promise to yourself',
  render(el, draft, ctx) {
    const cur = draft.ext?.pledge || {};
    const state = el._pl?.state || { text: cur.text || '', sig: cur.sig || '' };
    const draw = () => {
      el.innerHTML = `<textarea class="input pl-text" id="pl-text" rows="2" maxlength="140" placeholder="${ctx.h(suggestText(draft, draft.ext?.reminders?.cue) || 'i will…')}">${ctx.h(state.text)}</textarea>
        <div class="pl-pad" data-pl-pad>
          ${sigSvg(state.sig)}
          <span class="pl-line"></span><span class="pl-x">×</span>
          <span class="pl-hint small muted italic">${state.sig ? '' : 'sign here, with a finger'}</span>
          <button type="button" class="pl-clear small" data-pl-clear>clear</button>
        </div>
        <button type="button" class="pl-suggest small" data-pl-suggest>write it for me</button>`;
      bindPad(el.querySelector('[data-pl-pad]'), state, () => {
        const hint = el.querySelector('.pl-hint'); if (hint) hint.textContent = state.sig ? '' : 'sign here, with a finger';
      });
      el.querySelector('#pl-text').addEventListener('input', (e) => { state.text = e.target.value; });
      el.querySelector('[data-pl-suggest]').addEventListener('click', (e) => {
        e.preventDefault();
        const name = document.querySelector('#e-name')?.value.trim();
        state.text = suggestText({ ...draft, name: name || draft.name }, draft.ext?.reminders?.cue);
        el.querySelector('#pl-text').value = state.text;
      });
    };
    el._pl = { state, ctx };
    draw();
  },
  collect(el, draft) {
    if (!el?._pl) return;
    const { state, ctx } = el._pl;
    const text = (el.querySelector('#pl-text')?.value ?? state.text).trim();
    const old = draft.ext?.pledge || {};
    const ext = { ...(draft.ext || {}) };
    if (!text && !state.sig) delete ext.pledge;
    else ext.pledge = { text, sig: state.sig, signedOn: (text || state.sig) && old.signedOn && state.sig === old.sig ? old.signedOn : ctx.today() };
    draft.ext = ext;
  },
});

registerDetailSection({
  id: 'pledge', order: 15,
  render(el, habit, ctx) {
    const p = pledgeOf(habit);
    if (!p) { el.innerHTML = ''; return; }
    el.innerHTML = `<div class="section-label">the promise</div>
      <div class="card pl-card">
        ${p.text ? `<p class="pl-quote">“${ctx.h(p.text)}”</p>` : ''}
        ${p.sig ? `<div class="pl-signed">${sigSvg(p.sig, 'ink')}<span class="pl-line"></span></div>` : ''}
        <div class="small muted italic">${p.sig ? 'signed' : 'written'}${p.signedOn ? ` · ${longDate(p.signedOn)}` : ''}</div>
      </div>`;
  },
});
