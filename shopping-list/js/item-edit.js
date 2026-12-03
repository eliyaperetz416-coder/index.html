// The "edit item" sheet: name, quantity, note, category and the "urgent" switch of one item.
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
  $('editSaveBtn').textContent = dict.saveLabel;
  $('editCancelBtn').textContent = dict.cancelLabel;
  $('editDeleteBtn').textContent = dict.deleteLabel;
  const select = $('editCategory');
  const current = select.value;
  select.innerHTML = CATEGORY_ORDER.map((key) => `<option value="${key}">${escapeHtml(dict.categories[key])}</option>`).join('');
  if (current) select.value = current;
}

export function openItemEdit(itemId) {
  const item = state.items.find((i) => i.id === itemId);
  if (!item) return;
  editingId = itemId;
  $('editName').value = item.name;
  $('editQuantity').value = item.quantity || '';
  $('editNote').value = item.note || '';
  $('editCategory').value = safeCategoryKey(item.catKey);
  $('editUrgent').checked = isUrgent(item);
  $('itemEditOverlay').classList.add('show');
  $('editName').focus();
}

function close() {
  $('itemEditOverlay').classList.remove('show');
  editingId = null;
}

export function initItemEdit() {
  const overlay = $('itemEditOverlay');

  $('list').addEventListener('click', (e) => {
    const main = e.target.closest('.item-main');
    if (main) openItemEdit(main.dataset.id);
  });

  const save = () => {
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
    if (e.key === 'Escape') close();
  });
  $('editCancelBtn').addEventListener('click', close);
  overlay.addEventListener('click', (e) => { if (e.target === overlay) close(); });

  $('editDeleteBtn').addEventListener('click', () => {
    const item = state.items.find((i) => i.id === editingId);
    close();
    if (item) { deleteItemDoc(item.id); showUndoDelete([item]); }
  });
}
