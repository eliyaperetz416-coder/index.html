// Settings tab: appearance, stationery (ink + paper), page texture, data. Features add sections via registerSettingsSection.
import { registerTab, registry } from '../core/registry.js';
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

function render(el, ctx) {
  const s = ctx.store.state.settings;
  el.innerHTML = `<div class="screen">
    <div class="eyebrow">the</div><h1 class="display" style="margin-bottom:6px">settings</h1>

    <div class="section-label">appearance</div>
    <p class="section-hint">whether the page is light or dark.</p>
    ${optList('appearance', APPEARANCES, s.appearance)}

    <div class="section-label">stationery</div>
    <p class="section-hint">the pen you write with, and the paper you write on.</p>
    <div class="card">
      <div class="small muted" style="letter-spacing:.2em">ink</div>${swatches('ink', INKS, s.ink)}
      <div class="small muted" style="letter-spacing:.2em;margin-top:12px">paper</div>${swatches('paper', PAPERS, s.paper)}
    </div>

    <div class="section-label">page</div>
    <p class="section-hint">the texture printed behind the day's list.</p>
    ${optList('texture', TEXTURES, s.texture)}

    <div id="settings-ext"></div>

    <div class="section-label">your data</div>
    <p class="section-hint">everything stays on this device. no account, no cloud.</p>
    <div class="stack">
      <button class="btn quiet" data-action="export">export a backup</button>
      <label class="btn quiet" style="display:grid;place-items:center">import a backup<input type="file" accept="application/json,.json" id="import" hidden></label>
      <button class="btn danger" data-action="reset">erase everything</button>
    </div>
    <p class="muted small italic" style="text-align:center;margin-top:28px">${APP_NAME} · ${TAGLINE}</p>
  </div>`;

  const ext = el.querySelector('#settings-ext');
  registry.settings.forEach((sec) => {
    const box = document.createElement('section');
    box.innerHTML = `<div class="section-label">${h(sec.title || sec.id)}</div>${sec.hint ? `<p class="section-hint">${h(sec.hint)}</p>` : ''}<div class="body"></div>`;
    ext.append(box);
    sec.render(box.querySelector('.body'), ctx);
  });

  el.querySelector('#import').addEventListener('change', async (e) => {
    const f = e.target.files[0];
    if (!f) return;
    try { ctx.store.importJSON(await f.text()); ctx.toast('backup restored'); }
    catch { ctx.toast(`that file isn't a ${APP_NAME} backup`); }
  });
}

registerTab({
  id: 'settings', label: 'settings', icon: 'settings', order: 90,
  render(el, ctx) {
    render(el, ctx);
    if (el._bound) return;
    el._bound = true;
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
  },
});
