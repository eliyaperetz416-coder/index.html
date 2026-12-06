// Stats & year (feature thread "stats"). Owns this folder only.
//  - tab "stats": this week %, consistency line, this year in dots, week in words, by habit, the record so far
//  - route "stats/year" and "stats/year/<habitId>": the full year, month by month, filterable by habit
//  - habit page section: that habit's consistency line and its year in dots
import { registerTab, registerRoute, registerDetailSection, onBoot } from '../../core/registry.js';
import { icon } from '../../ui/icons.js';
import { h, actions } from '../../ui/dom.js';
import {
  cardOrder, moveCard,
  weekStats, deltaLabel, consistencySeries, yearDots, yearsSpan, habitRows, weekInWords, lifetime, shareText,
} from './logic.js';
import { weekBars, consistencyLine, bindLines, yearGrid, yearMonths, legend, dotTitle } from './draw.js';
import { shareProgress, shareWords } from './share.js';
import { APP_NAME } from '../../core/brand.js';

const RANGES = [{ d: 30, label: '30 days' }, { d: 90, label: '90 days' }, { d: 365, label: 'year' }];
const ui = { range: 30, habitRange: 30, arranging: false }; // view state, not saved

// Card order is yours: arrange the cards (or press and hold one). Saved in store.ext('stats').order.
const CARD_NAMES = { week: 'this week', consistency: 'consistency', year: 'your year', words: 'in words', habits: 'by habit', record: 'the record' };

onBoot(() => {
  if (document.querySelector('link[data-stats-css]')) return;
  const link = document.createElement('link');
  link.rel = 'stylesheet';
  link.href = new URL('./stats.css', import.meta.url).href;
  link.dataset.statsCss = '';
  document.head.append(link);
});

const pctText = (p) => (p == null ? '—' : `${p}%`);

// ---- the tab ---------------------------------------------------------------

function renderTab(el, ctx) {
  const { habits, logs } = ctx.store.state;
  const todayKey = ctx.today();
  const year = Number(todayKey.slice(0, 4));
  const head = `<div class="st-head">
      <div><div class="eyebrow">the record</div><h1 class="display">stats</h1></div>
      <button class="pill-btn" data-action="share" ${habits.length ? '' : 'disabled'}>${icon('share')}<span>share your progress</span></button>
    </div>`;

  if (!habits.length) {
    el.innerHTML = `<div class="screen">${head}<div class="empty card" style="margin-top:22px">${icon('stats', 'muted')}
      <p style="margin:12px 0 0">no ink yet. add a habit and your record starts here.</p></div></div>`;
    return;
  }

  const w = weekStats(habits, logs, todayKey);
  const series = consistencySeries(habits, logs, todayKey, ui.range);
  const y = yearDots(habits, logs, year, todayKey);
  const words = weekInWords(habits, logs, todayKey);
  const active = ctx.store.activeHabits();
  const rows = habitRows(active, logs, todayKey, 30);
  const life = lifetime(habits, logs, todayKey);

  const blocks = {
    week: `<div class="card st-week">
      <div>
        <div class="st-label italic">this week</div>
        <div class="st-big"><span class="num">${pctText(w.now)}</span><span class="muted italic">kept</span></div>
        <div class="st-delta">${w.delta != null ? `→ ${deltaLabel(w.delta)}` : (w.now == null ? 'nothing asked yet this week' : 'first week on the page')}</div>
      </div>
      ${weekBars(w.bars)}
    </div>`,
    consistency: `<div class="card st-cons">
      <div class="st-cardhead"><span class="eyebrow">consistency</span><span class="small muted">${pctText(series.pct)} · past ${ui.range === 365 ? 'year' : ui.range + ' days'}</span></div>
      ${consistencyLine(series)}
      <div class="seg st-range">${RANGES.map((r) => `<button data-action="range" data-d="${r.d}" aria-pressed="${r.d === ui.range}">${r.label}</button>`).join('')}</div>
    </div>`,
    year: `<div class="card st-yearcard">
      <div class="st-cardhead"><span class="st-label italic">this is your year:</span>
        <button class="st-link small italic" data-action="year">the full year →</button></div>
      ${yearGrid(y)}
      <div class="st-foot small muted"><span>${y.showing} days · ${y.strokes} strokes</span><span>${y.ahead} still blank · yours</span></div>
    </div>`,
    words: `<div class="card st-words">
      <div class="st-cardhead"><span class="st-label italic">your week, in words</span>
        <button class="icon-btn st-mini" data-action="share-words" aria-label="share your week">${icon('share')}</button></div>
      <div class="st-headline">${h(words.headline)}</div>
      ${words.lines.map((l) => `<p>${h(l)}</p>`).join('')}
    </div>`,
    habits: `<div class="section-label">by habit · past 30 days</div>
    <div class="optlist st-habits">${rows.map((r) => `
      <button class="opt" data-action="habit" data-id="${h(r.habit.id)}">
        ${icon(r.habit.icon)}
        <span class="st-hname"><span class="t">${h(r.habit.name)}</span>
          <span class="s">${r.streak.count} ${r.streak.unit === 'weeks' ? 'week' : 'day'} streak · best ${r.best} · ${r.total} done</span></span>
        <span class="st-hpct"><b class="num">${pctText(r.pct)}</b><i class="st-meter"><i style="width:${r.pct ?? 0}%"></i></i></span>
      </button>`).join('') || '<p class="muted italic opt">no active habits.</p>'}
    </div>`,
    record: `<div class="section-label">the record so far</div>
    <div class="card trio">
      <div><span class="num">${life.days}</span><span class="muted">days showing up</span></div>
      <div><span class="num">${life.strokes}</span><span class="muted">strokes</span></div>
      <div><span class="num">${ctx.store.state.mends.balance}</span><span class="muted">mends left</span></div>
    </div>`,
  };
  const order = cardOrder(ctx.store.ext('stats', {}).order);
  const handles = (id, i) => (ui.arranging ? `<div class="st-handles">
      <span class="small muted italic">${CARD_NAMES[id]}</span>
      <button class="icon-btn" data-action="move-card" data-id="${id}" data-d="-1" aria-label="move ${CARD_NAMES[id]} up" ${i === 0 ? 'disabled' : ''}>${icon('up')}</button>
      <button class="icon-btn" data-action="move-card" data-id="${id}" data-d="1" aria-label="move ${CARD_NAMES[id]} down" ${i === order.length - 1 ? 'disabled' : ''}>${icon('down')}</button></div>` : '');

  el.innerHTML = `<div class="screen st ${ui.arranging ? 'arranging' : ''}">
    ${head}
    ${order.map((id, i) => `<section class="st-block" data-card="${id}">${handles(id, i)}${blocks[id]}</section>`).join('')}
    <button class="st-arrange small italic" data-action="arrange">${ui.arranging ? 'done arranging' : 'arrange the cards'}</button>
  </div>`;
  bindLines(el);

  if (el._bound) return;
  el._bound = true;
  actions(el, {
    share: () => shareProgress(ctx),
    'share-words': () => shareWords(ctx, shareText(APP_NAME, ctx.store.state.habits, ctx.store.state.logs, ctx.today())),
    range: (b) => { ui.range = Number(b.dataset.d); renderTab(el, ctx); },
    arrange: () => { ui.arranging = !ui.arranging; renderTab(el, ctx); },
    'move-card': (b) => {
      const next = moveCard(cardOrder(ctx.store.ext('stats', {}).order), b.dataset.id, Number(b.dataset.d));
      ctx.store.update((st) => { st.ext.stats = { ...(st.ext.stats || {}), order: next }; }, 'stats');
    },
    year: () => ctx.navigate('stats/year'),
    habit: (b) => ctx.navigate('habit/' + b.dataset.id),
  });
  let hold = null;
  el.addEventListener('pointerdown', (e) => {
    if (ui.arranging || !e.target.closest('.st-block')) return;
    hold = setTimeout(() => { ui.arranging = true; navigator.vibrate?.(10); renderTab(el, ctx); }, 600);
  });
  ['pointerup', 'pointercancel', 'pointermove'].forEach((t) => el.addEventListener(t, (e) => {
    if (t === 'pointermove' && Math.abs(e.movementX) + Math.abs(e.movementY) < 4) return;
    clearTimeout(hold);
  }));
  el.addEventListener('click', (e) => {
    const d = e.target.closest('.st-year .d');
    if (d) ctx.toast(d.title);
  });
}

registerTab({ id: 'stats', label: 'stats', icon: 'stats', order: 40, render: renderTab });

// ---- the full year ---------------------------------------------------------

let shownYear = null;

function renderYear(el, ctx, habitId) {
  const { habits, logs } = ctx.store.state;
  const todayKey = ctx.today();
  const span = yearsSpan(habits, todayKey);
  if (shownYear == null || shownYear > span.last) shownYear = span.last;
  const habit = habitId ? ctx.store.habit(habitId) : null;
  const list = habit ? [habit] : habits;
  const y = yearDots(list, logs, shownYear, todayKey);
  const chips = [{ id: '', name: 'all habits' }, ...ctx.store.activeHabits()];

  el.innerHTML = `<div class="screen st">
    <div class="detail-top">
      <button class="icon-btn" data-action="back" aria-label="back">${icon('back')}</button>
      <button class="pill-btn" data-action="share">${icon('share')}<span>share</span></button>
    </div>
    <div class="eyebrow">the full year${habit ? ' · ' + h(habit.name) : ''}</div>
    <div class="st-yearnav">
      <button class="icon-btn st-mini" data-action="yr" data-d="-1" ${shownYear <= span.first ? 'disabled' : ''} aria-label="previous year">${icon('back')}</button>
      <h1 class="display">${shownYear}</h1>
      <button class="icon-btn st-mini fwd" data-action="yr" data-d="1" ${shownYear >= span.last ? 'disabled' : ''} aria-label="next year">${icon('back')}</button>
    </div>
    <div class="st-chips">${chips.map((c) => `<button class="st-chip" data-action="filter" data-id="${h(c.id)}" aria-pressed="${(habitId || '') === c.id}">${h(c.name)}</button>`).join('')}</div>

    <div class="card trio" style="margin-top:14px">
      <div><span class="num">${y.showing}</span><span class="muted">days showing up</span></div>
      <div><span class="num">${y.strokes}</span><span class="muted">strokes</span></div>
      <div><span class="num">${pctText(y.pct)}</span><span class="muted">kept</span></div>
    </div>

    <div class="card" style="margin-top:14px">
      ${yearMonths(y)}
      ${legend()}
      <p class="muted small italic" style="margin:10px 2px 0">${y.ahead ? `${y.ahead} days still blank. they're yours.` : 'a whole year, in ink.'} tap a day to read it.</p>
    </div>
  </div>`;
}

registerRoute({
  match: /^stats\/year(?:\/([\w-]+))?$/,
  tab: 'stats',
  render(el, ctx, m) {
    const habitId = m[1] || '';
    const draw = () => renderYear(el, ctx, habitId);
    draw();
    actions(el, {
      back: () => (history.length > 1 ? history.back() : ctx.navigate('stats')),
      share: () => shareProgress(ctx),
      yr: (b) => { shownYear += Number(b.dataset.d); draw(); },
      filter: (b) => ctx.navigate(b.dataset.id ? 'stats/year/' + b.dataset.id : 'stats/year'),
      dot: (b) => {
        const list = habitId ? [ctx.store.habit(habitId)].filter(Boolean) : ctx.store.state.habits;
        const y = yearDots(list, ctx.store.state.logs, shownYear, ctx.today());
        const d = y.dots.find((x) => x.key === b.dataset.key);
        if (d) ctx.toast(dotTitle(d));
      },
    });
    return draw;
  },
});

// ---- on the habit page -----------------------------------------------------

registerDetailSection({
  id: 'stats', order: 40,
  render(el, habit, ctx) {
    const { logs } = ctx.store.state;
    const todayKey = ctx.today();
    const series = consistencySeries([habit], logs, todayKey, ui.habitRange);
    const y = yearDots([habit], logs, Number(todayKey.slice(0, 4)), todayKey);
    el.innerHTML = `
      <div class="section-label">consistency</div>
      <div class="card st-cons">
        <div class="st-cardhead"><span class="small muted">${pctText(series.pct)} · past ${ui.habitRange === 365 ? 'year' : ui.habitRange + ' days'}</span></div>
        ${consistencyLine(series, { height: 100 })}
        <div class="seg st-range">${RANGES.map((r) => `<button data-st-range="${r.d}" aria-pressed="${r.d === ui.habitRange}">${r.label}</button>`).join('')}</div>
      </div>
      <div class="section-label">this year</div>
      <div class="card st-yearcard">
        ${yearGrid(y)}
        <div class="st-foot small muted"><span>${y.showing} days · ${pctText(y.pct)} kept</span>
          <a href="#/stats/year/${h(habit.id)}" class="st-link">see the full year</a></div>
      </div>`;
    bindLines(el);
    el._st = { habit, ctx, section: this };
    if (el._bound) return;
    el._bound = true;
    el.addEventListener('click', (e) => {
      const st = el._st;
      const r = e.target.closest('[data-st-range]');
      if (r) { ui.habitRange = Number(r.dataset.stRange); st.section.render(el, st.habit, st.ctx); return; }
      const d = e.target.closest('.st-year .d');
      if (d) st.ctx.toast(d.title);
    });
  },
});
