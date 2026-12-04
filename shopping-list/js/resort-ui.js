// The one-time "sort the items into the right aisles?" bar (see recategorize.js).
import { state } from './state.js';
import { t } from './i18n.js';
import { $ } from './util.js';
import { showToast } from './ui.js';

let pending = null; // { resolve } of the question on screen

function close(answer) {
  $('resortBar').hidden = true;
  const p = pending;
  pending = null;
  p?.resolve(answer);
}

// Resolves true ("sort"), false ("no thanks"), or null when the user moved to another
// list before answering (then it is asked again next time).
export function askToResort(count, listId) {
  if (state.activeListId !== listId) return Promise.resolve(null);
  close(null);
  $('resortText').textContent = t().resortFn(count);
  $('resortBar').hidden = false;
  return new Promise((resolve) => { pending = { resolve, listId }; });
}

export function closeResortOffer() { if (pending) close(null); }

// After sorting: say how many moved, with an undo that puts them back.
export function resortDone(listId, changes, write) {
  const undo = changes.map(({ id, from }) => ({ id, catKey: from }));
  showToast(t().resortDoneFn(changes.length), {
    actionLabel: t().undoLabel,
    onAction: () => write(listId, undo).catch((err) => console.error('Undo of the re-sort failed:', err)),
  });
}

export function initResortBar() {
  $('resortBtn').addEventListener('click', () => close(true));
  $('resortLaterBtn').addEventListener('click', () => close(false));
}
