// HTML/SVG builders for the stats feature: week bars, consistency line, year dots.
// They only return markup (plus one small binder for the line's read-back); no store access.
import { WEEKDAY_LETTERS, MONTH_NAMES, weekday, parseKey } from '../../core/dates.js';
import { shortDate } from './logic.js';

let uid = 0;

/** Seven bars for this week. Height = share kept; future days are a faint dot. */
export function weekBars(bars) {
  return `<div class="st-bars" role="img" aria-label="this week, day by day">${bars.map((b, i) => {
    const inner = b.future || b.ratio == null
      ? '<i class="dot"></i>'
      : `<i class="fill" style="height:${Math.max(8, Math.round(b.ratio * 100))}%"></i>`;
    return `<div class="st-bar ${b.today ? 'today' : ''} ${b.future ? 'future' : ''}"><span class="track">${inner}</span><span class="l">${WEEKDAY_LETTERS[i]}</span></div>`;
  }).join('')}</div>`;
}

/**
 * The consistency line. `series` from consistencySeries(). Returns markup; call bindLine(root) after
 * inserting it so a finger (or mouse) held on the line reads back that day's value.
 */
export function consistencyLine(series, { height = 120 } = {}) {
  const id = 'st' + ++uid;
  const W = 320, H = height, top = 10, bottom = 8;
  const pts = series.points;
  const n = pts.length;
  const x = (i) => (n === 1 ? W / 2 : (i / (n - 1)) * W);
  const y = (v) => top + (1 - v) * (H - top - bottom);
  let line = '', area = '', open = false, firstX = 0, lastX = 0;
  pts.forEach((p, i) => {
    if (p.value == null) {
      if (open) { area += `L${lastX.toFixed(1)} ${H}L${firstX.toFixed(1)} ${H}Z`; open = false; }
      return;
    }
    const X = x(i).toFixed(1), Y = y(p.value).toFixed(1);
    if (!open) { line += `M${X} ${Y}`; area += `M${X} ${H}L${X} ${Y}`; firstX = x(i); open = true; }
    else { line += `L${X} ${Y}`; area += `L${X} ${Y}`; }
    lastX = x(i);
  });
  if (open) area += `L${lastX.toFixed(1)} ${H}L${firstX.toFixed(1)} ${H}Z`;
  const lastIdx = pts.map((p) => p.value != null).lastIndexOf(true);
  const endDot = lastIdx >= 0 ? `<circle class="end" cx="${x(lastIdx)}" cy="${y(pts[lastIdx].value)}" r="3"/>` : '';
  const data = pts.map((p) => (p.value == null ? '' : Math.round(p.value * 100))).join(',');
  const keys = pts.map((p) => p.key).join(',');
  return `<div class="st-line" data-line data-v="${data}" data-k="${keys}" data-h="${H}" data-top="${top}" data-bottom="${bottom}">
    <svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="consistency, ${series.pct ?? 0}% kept">
      <defs><pattern id="${id}" width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
        <line x1="0" y1="0" x2="0" y2="5" class="hatch"/></pattern></defs>
      <line class="grid" x1="0" x2="${W}" y1="${y(1)}" y2="${y(1)}"/>
      <line class="grid" x1="0" x2="${W}" y1="${y(0.5)}" y2="${y(0.5)}"/>
      <path class="area" d="${area}" fill="url(#${id})"/>
      <path class="ln" d="${line}" vector-effect="non-scaling-stroke"/>
      ${endDot}
      <line class="cursor" x1="0" x2="0" y1="0" y2="${H}" vector-effect="non-scaling-stroke" style="display:none"/>
    </svg>
    <span class="st-read" hidden></span>
    ${pts.length ? '' : '<p class="muted italic small">nothing to draw yet.</p>'}
  </div>
  <div class="st-axis"><span>${pts.length ? shortDate(pts[0].key) : ''}</span><span class="italic">hold the line to read it back</span><span>now</span></div>`;
}

/** Make every consistency line inside `root` readable by touch. Safe to call again after a redraw. */
export function bindLines(root) {
  root.querySelectorAll('[data-line]').forEach((box) => {
    if (box._bound) return;
    box._bound = true;
    const vals = box.dataset.v.split(',');
    const keys = box.dataset.k.split(',');
    const n = vals.length;
    const svg = box.querySelector('svg');
    const cursor = box.querySelector('.cursor');
    const read = box.querySelector('.st-read');
    const show = (clientX) => {
      const r = svg.getBoundingClientRect();
      const t = Math.min(1, Math.max(0, (clientX - r.left) / r.width));
      const i = Math.round(t * (n - 1));
      const X = (n === 1 ? 0.5 : i / (n - 1)) * 320;
      cursor.setAttribute('x1', X); cursor.setAttribute('x2', X); cursor.style.display = '';
      read.hidden = false;
      read.textContent = `${shortDate(keys[i])} · ${vals[i] === '' ? 'nothing asked' : vals[i] + '% kept'}`;
      read.style.left = `${Math.min(78, Math.max(0, t * 100 - 18))}%`;
    };
    const hide = () => { cursor.style.display = 'none'; read.hidden = true; };
    svg.addEventListener('pointerdown', (e) => { svg.setPointerCapture?.(e.pointerId); show(e.clientX); });
    svg.addEventListener('pointermove', (e) => { if (e.buttons || e.pointerType === 'touch') show(e.clientX); });
    svg.addEventListener('pointerup', () => setTimeout(hide, 1200));
    svg.addEventListener('pointercancel', hide);
  });
}

const DOT_LABEL = { kept: 'kept', mended: 'kept, with a mend', part: 'partly kept', missed: 'missed', none: 'nothing asked', open: 'today, still open', future: 'still to come' };

export function dotTitle(d) {
  const base = `${shortDate(d.key)} · ${DOT_LABEL[d.state]}`;
  return d.total && d.state !== 'future' ? `${base} (${d.kept}/${d.total})` : base;
}

/** The compact year: every day in date order, `cols` dots a row. */
export function yearGrid(y, { cols = 21 } = {}) {
  return `<div class="st-year" style="--cols:${cols}" role="img" aria-label="${y.year}: ${y.showing} days showing up">${y.dots.map((d) =>
    `<i class="d ${d.state}" data-key="${d.key}" title="${dotTitle(d)}"></i>`).join('')}</div>`;
}

/** The full year: twelve little months, each a 7-column calendar of dots. */
export function yearMonths(y) {
  const months = Array.from({ length: 12 }, () => []);
  y.dots.forEach((d) => months[parseKey(d.key).getMonth()].push(d));
  return `<div class="st-months">${months.map((list, m) => {
    const lead = list.length ? weekday(list[0].key) : 0;
    return `<div class="st-month"><div class="st-mname">${MONTH_NAMES[m].slice(0, 3)}</div>
      <div class="st-mgrid">${'<i class="blank"></i>'.repeat(lead)}${list.map((d) =>
        `<button class="d ${d.state}" data-action="dot" data-key="${d.key}" aria-label="${dotTitle(d)}"></button>`).join('')}</div></div>`;
  }).join('')}</div>`;
}

export function legend() {
  return `<div class="st-legend">
    <span><i class="d kept"></i>kept</span><span><i class="d part"></i>partly</span>
    <span><i class="d mended"></i>mended</span><span><i class="d missed"></i>missed</span><span><i class="d future"></i>to come</span></div>`;
}
