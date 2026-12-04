// The "edit item" sheet: name, quantity, note, category and the "urgent" switch of one item.
// The same sheet opens for a new item (eliya, 2026-12-04): typing a name and pressing add
// asks for quantity and a note first, with quick quantity buttons; "add" right away works too.
import { state } from './state.js';
import { $ } from './util.js';
import { t } from './i18n.js';
import { escapeHtml } from './html.js';
import { CATEGORY_ORDER, safeCategoryKey } from './category.js';
import { rememberCategory } from './learned.js';
import { itemChanges, isUrgent } from './model.js';
import { updateItemDoc, deleteItemDoc } from './sync.js';
import { showUndoDelete } from './undo.js';

let editingId = null;
let newItem = null;   // { name } while the sheet adds a new item
let onAdd = null;     // (name, extra) => void, from initItemEdit

export function applyItemEditLanguage() {
  const dict = t();
  $('itemEditTitle').textContent = dict.editItemTitle;
  $('editNameLabel').textContent = dict.itemNameLabel;
  $('editQuantityLabel').textContent = dict.quantityLabel;
  $('editNoteLabel').textContent = dict.noteLabel;
  $('editCategoryLabel').textContent = dict.categoryLabel;
  $('editUrgencyLabel').textContent = dict.urgentTag;
  $('editUrgencyHint').textContent = dict.urgentHint;
  $('editQuantity').placeholder = dict.quantityPlaceholder;
  $('editNote').placeholder = dict.notePlaceholder;
  $('editSaveBtn').textContent = newItem ? dict.addLabel : dict.saveLabel;
  $('itemEditTitle').textContent = newItem ? dict.newItemTitle : dict.editItemTitle;
  $('qtyChips').innerHTML = dict.quickQuantities
    .map((q) => `<button type="button" data-qty="${escapeHtml(q)}" aria-pressed="false">${escapeHtml(q)}</button>`).join('');
  $('editCancelBtn').textContent = dict.cancelLabel;
  $('editDeleteBtn').textContent = dict.deleteLabel;
  const select = $('editCategory');
  const current = select.value;
  select.innerHTML = CATEGORY_ORDER.map((key) => `<option value="${key}">${escapeHtml(dict.categories[key])}</option>`).join('');
  if (current) select.value = current;
}

function markChips() {
  const value = $('editQuantity').value.trim();
  for (const b of $('qtyChips').querySelectorAll('button')) b.setAttribute('aria-pressed', String(b.dataset.qty === value));
}

function setMode(adding) {
  $('editDeleteBtn').hidden = adding;
  applyItemEditLanguage();
}

export function openNewItem(name, catKey) {
  editingId = null;
  newItem = { name };
  setMode(true);
  $('editName').value = name;
  $('editQuantity').value = '';
  $('editNote').value = '';
  $('editCategory').value = safeCategoryKey(catKey);
  newItem.guess = $('editCategory').value;
  $('editUrgent').checked = false;
  markChips();
  $('itemEditOverlay').classList.add('show');
  $('editQuantity').focus();
}

export function openItemEdit(itemId) {
  const item = state.items.find((i) => i.id === itemId);
  if (!item) return;
  editingId = itemId;
  newItem = null;
  setMode(false);
  $('editName').value = item.name;
  $('editQuantity').value = item.quantity || '';
  $('editNote').value = item.note || '';
  $('editCategory').value = safeCategoryKey(item.catKey);
  $('editUrgent').checked = isUrgent(item);
  markChips();
  $('itemEditOverlay').classList.add('show');
  $('editName').focus();
}

// cancelled: a new item that was not added goes back into the add box.
function close(cancelled = false) {
  $('itemEditOverlay').classList.remove('show');
  if (newItem) {
    const input = $('itemInput');
    if (cancelled && !input.value) input.value = newItem.name;
    input.focus();
  }
  editingId = null;
  newItem = null;
}

function addNew() {
  const name = $('editName').value.trim() || newItem.name;
  const catKey = safeCategoryKey($('editCategory').value);
  if (catKey !== newItem.guess) rememberCategory(name, catKey);
  const fields = itemChanges({ name: '' }, {
    name, quantity: $('editQuantity').value, note: $('editNote').value, catKey,
    urgency: $('editUrgent').checked ? 'high' : undefined,
  });
  const extra = { catKey };
  for (const key of ['quantity', 'note', 'urgency']) if (typeof fields[key] === 'string') extra[key] = fields[key];
  onAdd?.(name, extra);
  close();
}

export function initItemEdit({ onAddItem } = {}) {
  onAdd = onAddItem;
  $('qtyChips').addEventListener('click', (e) => {
    const chip = e.target.closest('button[data-qty]');
    if (!chip) return;
    const input = $('editQuantity');
    input.value = input.value.trim() === chip.dataset.qty ? '' : chip.dataset.qty;
    markChips();
  });
  $('editQuantity').addEventListener('input', markChips);
  const overlay = $('itemEditOverlay');

  $('list').addEventListener('click', (e) => {
    const main = e.target.closest('.item-main');
    if (main) openItemEdit(main.dataset.id);
  });

  const save = () => {
    if (newItem) { addNew(); return; }
    const item = state.items.find((i) => i.id === editingId);
    if (item) {
      // Switched on: urgent. Switched off: cleared if it was urgent; an older "almost out"
      // or "needed" level stays as it was.
      const urgent = $('editUrgent').checked;
      const urgency = urgent ? 'high' : (isUrgent(item) ? 'none' : undefined);
      const catKey = $('editCategory').value;
      if (catKey !== safeCategoryKey(item.catKey)) rememberCategory($('editName').value || item.name, catKey);
      updateItemDoc(item.id, itemChanges(item, {
        name: $('editName').value, quantity: $('editQuantity').value, note: $('editNote').value,
        catKey: $('editCategory').value, urgency,
      }));
    }
    close();
  };
  $('editSaveBtn').addEventListener('click', save);
  overlay.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && e.target.tagName === 'INPUT') { e.preventDefault(); save(); }
    if (e.key === 'Escape') close(true);
  });
  $('editCancelBtn').addEventListener('click', () => close(true));
  overlay.addEventListener('click', (e) => { if (e.target === overlay) close(true); });

  $('editDeleteBtn').addEventListener('click', () => {
    const item = state.items.find((i) => i.id === editingId);
    close();
    if (item) { deleteItemDoc(item.id); showUndoDelete([item]); }
  });
}
