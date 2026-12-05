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
import { weightSteps, formatWeight, countOf, stepCount, weightOf } from './quantity.js';

let editingId = null;
let newItem = null;   // { name } while the sheet adds a new item
let onAdd = null;     // (name, extra) => void, from initItemEdit
let weightMode = false;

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
  $('qtyModeUnits').textContent = dict.qtyUnitsLabel;
  $('qtyModeWeight').textContent = dict.qtyWeightLabel;
  $('qtyMinus').setAttribute('aria-label', dict.qtyLessLabel);
  $('qtyPlus').setAttribute('aria-label', dict.qtyMoreLabel);
  $('qtyWeight').setAttribute('aria-label', dict.weightPickLabel);
  $('qtyWeight').innerHTML = `<option value="">${escapeHtml(dict.weightPickLabel)}</option>`
    + weightSteps().map((g) => `<option value="${g}">${escapeHtml(formatWeight(g, dict))}</option>`).join('');
  syncPickers();
  $('editCancelBtn').textContent = dict.cancelLabel;
  $('editDeleteBtn').textContent = dict.deleteLabel;
  const select = $('editCategory');
  const current = select.value;
  select.innerHTML = CATEGORY_ORDER.map((key) => `<option value="${key}">${escapeHtml(dict.categories[key])}</option>`).join('');
  if (current) select.value = current;
}

function setWeightMode(on) {
  weightMode = on;
  $('qtyModeUnits').setAttribute('aria-pressed', String(!on));
  $('qtyModeWeight').setAttribute('aria-pressed', String(on));
  $('qtyStepper').hidden = on;
  $('qtyWeight').hidden = !on;
}

// The counter and the wheel follow the quantity text, however it was set.
function syncPickers() {
  const value = $('editQuantity').value;
  const grams = weightOf(value, t());
  if (grams) setWeightMode(true);
  else if (countOf(value)) setWeightMode(false);
  $('qtyCount').textContent = String(countOf(value));
  $('qtyWeight').value = grams ? String(grams) : '';
}

function markChips() {
  const value = $('editQuantity').value.trim();
  for (const b of $('qtyChips').querySelectorAll('button')) b.setAttribute('aria-pressed', String(b.dataset.qty === value));
  syncPickers();
}

function setQuantity(value) {
  $('editQuantity').value = value;
  markChips();
}

// Opens without the keyboard (eliya, 2026-12-04: on the iPhone it covered the sheet):
// focus goes to the sheet itself, and the keyboard comes up only when a field is tapped.
function showSheet() {
  document.activeElement?.blur?.();
  $('itemEditOverlay').classList.add('show');
  $('itemEditPanel').focus({ preventScroll: true });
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
  setWeightMode(false);
  markChips();
  showSheet();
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
  setWeightMode(false);
  markChips();
  showSheet();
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
    setQuantity($('editQuantity').value.trim() === chip.dataset.qty ? '' : chip.dataset.qty);
  });
  $('qtyModeUnits').addEventListener('click', () => {
    if (weightOf($('editQuantity').value, t())) setQuantity('');
    setWeightMode(false);
  });
  $('qtyModeWeight').addEventListener('click', () => {
    if (countOf($('editQuantity').value)) setQuantity('');
    setWeightMode(true);
  });
  $('qtyPlus').addEventListener('click', () => setQuantity(stepCount($('editQuantity').value, 1)));
  $('qtyMinus').addEventListener('click', () => setQuantity(stepCount($('editQuantity').value, -1)));
  $('qtyWeight').addEventListener('change', (e) => {
    const grams = Number(e.target.value);
    setQuantity(grams ? formatWeight(grams, t()) : '');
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
    // Enter in a field, or on the sheet itself right after it opened, saves.
    if (e.key === 'Enter' && (e.target.tagName === 'INPUT' || e.target === $('itemEditPanel'))) { e.preventDefault(); save(); }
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
