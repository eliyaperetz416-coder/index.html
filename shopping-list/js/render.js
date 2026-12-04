import { state } from './state.js';
import { t } from './i18n.js';
import { $ } from './util.js';
import { escapeHtml } from './html.js';
import { safeCategoryKey, categoryColor } from './category.js';
import { groupByCategory, isUrgent, addedByName } from './model.js';
import { categoryIcon, uiIcon } from './icons.js';

const listEl = $('list');
const BOUGHT_GROUP = '_bought';

// "2 packs · gluten-free · added by Dana" under the name (nothing when all are empty).
// "Added by" only names someone else, on a list shared with others.
function itemSubline(item, memberNames) {
  const quantity = typeof item.quantity === 'string' ? item.quantity.trim() : '';
  const note = typeof item.note === 'string' ? item.note.trim() : '';
  const by = addedByName(item, state.user?.uid, memberNames);
  const parts = [
    quantity && `<b class="item-qty">${escapeHtml(quantity)}</b>`,
    note && escapeHtml(note),
    by && `<span class="item-by">${escapeHtml(t().addedByFn(by))}</span>`,
  ].filter(Boolean);
  return parts.length ? `<span class="item-sub">${parts.join(' · ')}</span>` : '';
}

// Names of the active list's members, only when it is shared.
function sharedMemberNames() {
  const list = state.lists.find((l) => l.id === state.activeListId);
  return list && Array.isArray(list.members) && list.members.length > 1 ? list.memberNames : null;
}

// Everything in `item` was written by some list member, so nothing is trusted:
// text is escaped, and category name and colour are derived from the category key.
function renderItemCard(item, memberNames) {
  const id = escapeHtml(item.id);
  const el = document.createElement('div');
  el.className = 'item' + (item.bought ? ' bought' : '') + (item.id === state.justTicked ? ' just-ticked' : '');
  el.style.setProperty('--cat-color', categoryColor(item.catKey));
  el.innerHTML = `
    <button class="checkbox" data-id="${id}" aria-pressed="${item.bought ? 'true' : 'false'}" aria-label="${escapeHtml(t().tickLabelFn(item.name))}">${uiIcon('check')}</button>
    <button class="item-main" data-id="${id}">
      <span class="item-name">${escapeHtml(item.name)}</span>
      ${itemSubline(item, memberNames)}
    </button>
    ${isUrgent(item) ? `<span class="urgent-tag">${escapeHtml(t().urgentTag)}</span>` : ''}
    <button class="delete-btn" data-id="${id}" aria-label="${escapeHtml(`${t().deleteLabel}: ${item.name}`)}">${uiIcon('x')}</button>
  `;
  // The row sits on top of a green / red layer that a swipe uncovers (see swipe.js).
  const wrap = document.createElement('div');
  wrap.className = 'item-swipe';
  wrap.dataset.id = item.id;
  wrap.innerHTML = `<div class="swipe-bg" aria-hidden="true"><span class="swipe-tick">${uiIcon('check')}</span><span class="swipe-trash">${uiIcon('trash')}</span></div>`;
  wrap.appendChild(el);
  return wrap;
}

function groupSection({ key, title, count, items, icon, memberNames, extraClass = '' }) {
  const folded = state.collapsed.has(key);
  const section = document.createElement('section');
  section.className = `cat-group${extraClass}`;
  section.dataset.group = key;
  const header = document.createElement('button');
  header.type = 'button';
  header.className = 'cat-header';
  header.dataset.cat = key;
  header.setAttribute('aria-expanded', String(!folded));
  header.innerHTML = `${icon}<span class="cat-header-name">${escapeHtml(title)}</span>
    <span class="cat-header-count">${count}</span>
    <svg class="cat-header-chevron" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg>`;
  section.appendChild(header);
  if (!folded) items.forEach((item) => section.appendChild(renderItemCard(item, memberNames)));
  return section;
}

function renderEmpty() {
  const dict = t();
  listEl.innerHTML = `
    <div class="empty-state">
      <svg viewBox="0 0 96 96" aria-hidden="true">
        <ellipse cx="48" cy="86" rx="30" ry="4" fill="var(--line)"/>
        <path d="M14 40h68l-8 40H22z" fill="#c98b4a"/>
        <path d="M14 40h68" stroke="#8a5a28" stroke-width="5" stroke-linecap="round"/>
        <path d="M30 44l-2 32M42 44v32M54 44v32M66 44l2 32M20 58h56M23 70h50" stroke="#a8703a" stroke-width="2"/>
        <path d="M28 40C28 14 68 14 68 40" fill="none" stroke="#8a5a28" stroke-width="5"/>
      </svg>
      <h2>${escapeHtml(dict.emptyTitle)}</h2>
      <p>${escapeHtml(dict.emptyText)}</p>
      <p class="empty-tip">${escapeHtml(dict.pasteTip)}</p>
      <div class="empty-actions">
        <button type="button" class="primary-btn" id="emptyAddBtn">${escapeHtml(dict.emptyAddLabel)}</button>
        <button type="button" class="secondary-btn" id="emptyTemplateBtn">${escapeHtml(dict.emptyTemplateLabel)}</button>
      </div>
    </div>`;
}

function renderProgress(bought, total) {
  $('progressBox').hidden = total === 0;
  $('stats').textContent = total ? t().progressFn(bought, total) : '';
  $('progressFill').style.transform = `scaleX(${total ? bought / total : 0})`;
}

function updateClearBought(boughtCount) {
  const btn = $('clearBoughtBtn');
  btn.hidden = boughtCount === 0;
  btn.textContent = t().clearBoughtFn(boughtCount);
}

// The list: one group per aisle with what is still to buy (urgent first), then
// everything already in the cart. Any group folds with a tap on its heading.
// Smooth changes (eliya, 2026-12-04): the list is drawn again after every change, so
// rows remember where they were and glide to their new place; new rows fade in.
// Not on the first drawing of a list, and not for people who asked for less motion.
let drawnList = null;
const calm = window.matchMedia?.('(prefers-reduced-motion: reduce)');

function positions() {
  const out = new Map();
  for (const el of listEl.querySelectorAll('.item-swipe[data-id], .cat-group[data-group] > .cat-header')) {
    out.set(el.dataset.id ?? `group:${el.parentElement.dataset.group}`, el.getBoundingClientRect().top);
  }
  return out;
}

function glide(before) {
  if (!before.size || calm?.matches || typeof Element.prototype.animate !== 'function') return;
  const settle = 'cubic-bezier(.22, 1, .36, 1)';
  for (const el of listEl.querySelectorAll('.item-swipe[data-id], .cat-group[data-group] > .cat-header')) {
    const key = el.dataset.id ?? `group:${el.parentElement.dataset.group}`;
    const top = el.getBoundingClientRect().top;
    if (!before.has(key)) {
      el.animate([{ opacity: 0, transform: 'translateY(-8px) scale(.98)' }, { opacity: 1, transform: 'none' }], { duration: 220, easing: settle });
      continue;
    }
    const dy = before.get(key) - top;
    if (Math.abs(dy) > 1) el.animate([{ transform: `translateY(${dy}px)` }, { transform: 'none' }], { duration: 300, easing: settle });
  }
}

export function render() {
  const before = drawnList === state.activeListId ? positions() : new Map();
  drawnList = state.activeListId;
  listEl.innerHTML = '';
  const total = state.items.length;
  const bought = state.items.filter((i) => i.bought);
  renderProgress(bought.length, total);
  updateClearBought(bought.length);

  if (total === 0) {
    renderEmpty();
    state.justTicked = null;
    return;
  }

  const memberNames = sharedMemberNames();
  for (const g of groupByCategory(state.items.filter((i) => !i.bought))) {
    listEl.appendChild(groupSection({
      key: g.catKey,
      title: t().categories[safeCategoryKey(g.catKey)],
      count: g.items.length,
      items: g.items,
      icon: categoryIcon(g.catKey),
      memberNames,
    }));
  }

  if (bought.length) {
    const inCart = [...bought].sort((a, b) => (b.boughtAt ?? 0) - (a.boughtAt ?? 0));
    listEl.appendChild(groupSection({
      key: BOUGHT_GROUP,
      title: t().inCartTitle,
      count: bought.length,
      items: inCart,
      icon: '',
      memberNames,
      extraClass: ' bought-group',
    }));
  }
  state.justTicked = null;
  glide(before);
}

export function updateHeaderForList(name) {
  const list = state.lists.find(l => l.id === state.activeListId);
  const displayName = name || (list && list.name);
  $('headerTitle').textContent = displayName || t().headerTitle;
}
