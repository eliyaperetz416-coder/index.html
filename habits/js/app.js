// App shell: boots the store, applies the theme, draws the tab bar and routes (#/tab or #/route).
import { store } from './core/store.js';
import { registry } from './core/registry.js';
import { today } from './core/dates.js';
import { applyTheme, watchSystemTheme } from './ui/theme.js';
import { icon } from './ui/icons.js';
import { h, toast } from './ui/dom.js';
import { openSheet } from './ui/sheet.js';
import { APP_NAME } from './core/brand.js';
import * as icons from './ui/icons.js';

// core views register first, then features
import './views/habits.js';
import './views/habit-page.js';
import './views/settings.js';
import './features/index.js';

const ctx = {
  store, today, toast, icons, h,
  sheet: openSheet,
  navigate(path) { location.hash = '#/' + path; },
};
window.app = ctx; // handy for debugging in the console

document.title = APP_NAME;
const app = document.getElementById('app');
let view = null; // { el, refresh }
let lastDay = today();

function currentPath() { return location.hash.replace(/^#\/?/, '') || 'habits'; }

function drawTabbar(active) {
  let bar = document.querySelector('.tabbar');
  if (!bar) { bar = document.createElement('nav'); bar.className = 'tabbar'; bar.setAttribute('aria-label', 'tabs'); document.body.append(bar); }
  bar.innerHTML = registry.tabs.map((t) => `<a class="tab" href="#/${t.id}" ${t.id === active ? 'aria-current="page"' : ''}>${icon(t.icon)}<span>${h(t.label)}</span></a>`).join('');
}

function route() {
  const path = currentPath();
  const el = document.createElement('main');
  let refresh;
  const tab = registry.tabs.find((t) => t.id === path);
  if (tab) {
    tab.render(el, ctx);
    refresh = () => tab.render(el, ctx);
    drawTabbar(tab.id);
  } else {
    const r = registry.routes.find((x) => x.match.test(path));
    if (!r) { ctx.navigate('habits'); return; }
    const ret = r.render(el, ctx, path.match(r.match));
    refresh = typeof ret === 'function' ? ret : () => r.render(el, ctx, path.match(r.match));
    drawTabbar(r.tab || 'habits');
  }
  app.replaceChildren(el);
  view = { el, refresh };
  if (!tab || tab.id !== view.lastTab) window.scrollTo(0, 0);
}

store.subscribe((state, reason) => {
  if (reason === 'settings' || reason === 'import') applyTheme(state.settings);
  const y = window.scrollY;
  view?.refresh();
  window.scrollTo(0, y);
});

function checkDay() {
  const d = today();
  if (d === lastDay) return;
  lastDay = d;
  store.settleMends();
  registry.dayChange.forEach((fn) => fn(ctx));
  view?.refresh();
}

applyTheme(store.state.settings);
watchSystemTheme(() => store.state.settings);
store.settleMends();
registry.boot.forEach((fn) => fn(ctx));
addEventListener('hashchange', route);
document.addEventListener('visibilitychange', () => { if (!document.hidden) checkDay(); });
setInterval(checkDay, 60_000);
route();

if ('serviceWorker' in navigator && location.protocol !== 'file:' && !/[?&]nosw/.test(location.search)) {
  navigator.serviceWorker.register('./sw.js').catch(() => {});
}
