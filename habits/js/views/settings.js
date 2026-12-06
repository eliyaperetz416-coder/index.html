// Settings tab: an index of short pages (appearance, stationery, reminders, routines, your data).
import { registerTab, registerRoute, registry } from '../core/registry.js';
import { APPEARANCES, INKS, PAPERS, TEXTURES } from '../ui/theme.js';
import { icon } from '../ui/icons.js';
import { h, actions } from '../ui/dom.js';
import { APP_NAME, TAGLINE } from '../core/brand.js';

const thumb = {
  light: 'background:var(--paper-raw)',
  dark: 'background:var(--paper-dark)',
  system: 'background:linear-gradient(90deg,var(--paper-raw) 50%,var(--paper-dark) 50%)',
  plain: 'background:var(--card)',
  hex: `background:var(--card) url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='14' height='24' viewBox='0 0 28 48.5'%3E%3Cpath d='M14 0l12.1 7v14L14 28 1.9 21V7zM14 28v20.5' fill='none' stroke='%23999' stroke-width='1.5'/%3E%3C/svg%3E")`,
  lined: 'background:var(--card) repeating-linear-gradient(to bottom,transparent 0 7px,#9994 7px 8px)',
  dots: 'background:var(--card) radial-gradient(circle,#999 1px,transparent 1.5px) 0 0/7px 7px',
};

function optList(name, items, current) {
  return `<div class="optlist">${items.map((o) => `
    <button class="opt" data-action="set" data-k="${name}" data-v="${o.id}" aria-pressed="${current === o.id}">
      <span class="thumb" style="${thumb[o.id] || ''}"></span>
      <span><span class="t">${o.label}</span><br><span class="s">${o.hint}</span></span>
      <span class="tick">${icon('check')}</span></button>`).join('')}</div>`;
}

function swatches(name, items, current) {
  return `<div class="swatches">${items.map((o) => `
    <button class="swatch" data-action="set" data-k="${name}" data-v="${o.id}" aria-pressed="${current === o.id}"><i style="background:${o.swatch}"></i>${o.label}</button>`).join('')}</div>`;
}

// Settings in short pages: the tab is an index, each row opens its own page (#/settings/<id>).
// Features add pages through registerSettingsSection({ id, order, title, hint, summary?(ctx), render }).
const CORE_PAGES = [
  {
    id: 'appearance', order: 5, title: 'appearance', hint: 'whether the page is light or dark.',
    summary: (ctx) => APPEARANCES.find((a) => a.id === ctx.store.state.settings.appearance)?.label || '',
    render(el, ctx) { el.innerHTML = optList('appearance', APPEARANCES, ctx.store.state.settings.appearance); },
  },
  {
    id: 'stationery', order: 10, title: 'stationery', hint: 'the pen you write with, and the paper you write on.',
    summary: (ctx) => { const s = ctx.store.state.settings; return `${s.ink === 'ink' ? 'black' : s.ink} ink on ${s.paper} · ${TEXTURES.find((t) => t.id === s.texture)?.label || s.texture}`; },
    render(el, ctx) {
      const s = ctx.store.state.settings;
      el.innerHTML = `<div class="card">
        <div class="small muted" style="letter-spacing:.2em">ink</div>${swatches('ink', INKS, s.ink)}
        <div class="small muted" style="letter-spacing:.2em;margin-top:12px">paper</div>${swatches('paper', PAPERS, s.paper)}
      </div>
      <div class="section-label">page</div>
      <p class="section-hint">the texture printed behind the day's list.</p>
      ${optList('texture', TEXTURES, s.texture)}`;
    },
  },
  {
    id: 'data', order: 80, title: 'your data', hint: 'everything stays on this device. no account, no cloud.',
    summary: (ctx) => `${ctx.store.state.habits.length} habits · backup and restore`,
    render(el) {
      el.innerHTML = `<div class="stack">
        <button class="btn quiet" data-action="export">export a backup</button>
        <label class="btn quiet" style="display:grid;place-items:center">import a backup<input type="file" accept="application/json,.json" id="import" hidden></label>
        <button class="btn danger" data-action="reset">erase everything</button>
      </div>
      <p class="section-hint" style="margin-top:10px">a backup keeps habits, marks, amounts, routines, plans, mends, promises and signatures.</p>`;
    },
  },
];

const pages = () => [...CORE_PAGES, ...registry.settings].sort((a, b) => (a.order ?? 50) - (b.order ?? 50));

function renderIndex(el, ctx) {
  el.innerHTML = `<div class="screen">
    <div class="eyebrow">the</div><h1 class="display" style="margin-bottom:18px">settings</h1>
    <div class="optlist set-index">${pages().map((pg) => `
      <a class="opt" href="#/settings/${h(pg.id)}">
        <span class="grow"><span class="t">${h(pg.title || pg.id)}</span><br><span class="s">${h(pg.summary?.(ctx) || pg.hint || '')}</span></span>
        <span class="chev">${icon('back')}</span></a>`).join('')}
    </div>
    <p class="muted small italic" style="text-align:center;margin-top:28px">${APP_NAME} · ${TAGLINE}</p>
  </div>`;
}

function renderPage(el, ctx, id) {
  const pg = pages().find((p) => p.id === id);
  if (!pg) { ctx.navigate('settings'); return; }
  el.innerHTML = `<div class="screen">
    <div class="detail-top"><a class="icon-btn" href="#/settings" aria-label="back to settings">${icon('back')}</a></div>
    <div class="eyebrow">settings</div><h1 class="display" style="margin-bottom:6px">${h(pg.title || pg.id)}</h1>
    ${pg.hint ? `<p class="section-hint">${h(pg.hint)}</p>` : ''}
    <div class="set-body"></div>
  </div>`;
  pg.render(el.querySelector('.set-body'), ctx);
  const imp = el.querySelector('#import');
  imp?.addEventListener('change', async (e) => {
    const f = e.target.files[0];
    if (!f) return;
    try { ctx.store.importJSON(await f.text()); ctx.toast('backup restored'); }
    catch { ctx.toast(`that file isn't a ${APP_NAME} backup`); }
  });
}

function bindActions(el, ctx) {
  actions(el, {
    set: (b) => ctx.store.setSetting(b.dataset.k, b.dataset.v),
    export: () => {
      const blob = new Blob([ctx.store.exportJSON()], { type: 'application/json' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `${APP_NAME}-backup-${ctx.today()}.json`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    },
    reset: () => {
      if (prompt('type "erase" to delete every habit and mark') === 'erase') { ctx.store.reset(); ctx.toast('a blank page'); }
    },
  });
}

registerTab({
  id: 'settings', label: 'settings', icon: 'settings', order: 90,
  render(el, ctx) { renderIndex(el, ctx); },
});

registerRoute({
  match: /^settings\/([\w-]+)$/, tab: 'settings',
  render(el, ctx, [, id]) {
    const draw = () => renderPage(el, ctx, id);
    draw();
    bindActions(el, ctx);
    return draw;
  },
});
