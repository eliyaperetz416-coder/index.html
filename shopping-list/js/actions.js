// Adding, ticking off, deleting and prioritising items on the active list.
import { state } from './state.js';
import { $ } from './util.js';
import { guessCategoryKey, safeCategoryKey } from './category.js';
import { newId } from './ids.js';
import { addItemDoc, setBought, deleteItemDoc, deleteItemsDoc } from './sync.js';
import { render } from './render.js';
import { showUndoDelete, showUndoTick } from './undo.js';
import { finishedShopping } from './model.js';
import { celebrate } from './celebrate.js';

// Each action writes one item document; the list re-renders from the live listener
// (immediately, from the local cache — also offline).
// `catKey` comes from an autocomplete suggestion (the category used the last time);
// without one the category is guessed from the name.
export function addItem(name, catKey) {
  if (!name.trim() || !state.activeListId) return;
  const key = catKey && catKey !== 'other' ? safeCategoryKey(catKey) : guessCategoryKey(name, state.lang);
  addItemDoc({ id: newId(), name: name.trim(), catKey: key });
}

export function toggleBought(id) {
  const item = state.items.find(i => i.id === id);
  if (!item) return;
  const unboughtBefore = state.items.filter(i => !i.bought).length;
  const nowBought = !item.bought;
  if (nowBought) state.justTicked = id;
  setBought(item, nowBought);
  // The last tick still gets its undo (a slip of the thumb should not cost the item).
  if (nowBought && finishedShopping(unboughtBefore, unboughtBefore - 1, state.items.length)) celebrate();
  showUndoTick(item, nowBought);
}

export function deleteItem(id) {
  const item = state.items.find(i => i.id === id);
  if (!item) return;
  deleteItemDoc(id);
  showUndoDelete([item]);
}

// "Clear what's bought": removes every ticked item (they come back with Undo).
export function clearBought() {
  const bought = state.items.filter(i => i.bought);
  if (bought.length === 0) return;
  deleteItemsDoc(bought);
  showUndoDelete(bought);
}

export function initItemActions() {
  $('clearBoughtBtn').addEventListener('click', clearBought);

  const itemInput = $('itemInput');
  const listEl = $('list');

  const addTyped = () => {
    addItem(itemInput.value);
    itemInput.value = '';
    itemInput.dispatchEvent(new Event('input')); // closes the suggestions
    itemInput.focus();
  };
  $('addBtn').addEventListener('click', addTyped);
  $('addBar').addEventListener('submit', (e) => e.preventDefault());

  listEl.addEventListener('click', (e) => {
    const catHeader = e.target.closest('.cat-header');
    if (catHeader) {
      const key = catHeader.dataset.cat;
      if (state.collapsed.has(key)) state.collapsed.delete(key); else state.collapsed.add(key);
      render();
      return;
    }
    const checkboxBtn = e.target.closest('.checkbox');
    if (checkboxBtn) { toggleBought(checkboxBtn.dataset.id); return; }
    if (e.target.closest('#emptyAddBtn')) { itemInput.focus(); return; }
    if (e.target.closest('#emptyTemplateBtn')) $('templatesBtn').click();
  });
}
