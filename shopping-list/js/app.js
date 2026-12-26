// Entry point: loads the language, wires every screen, starts Firebase.
import { state } from './state.js';
import { loadLanguage } from './i18n.js';
import { render } from './render.js';
import { initStats, renderStats } from './stats.js';
import { initItemActions, addItem, requestAddItem, toggleBought, deleteItem } from './actions.js';
import { initAutocomplete } from './autocomplete.js';
import { initItemEdit } from './item-edit.js';
import { initToast } from './ui.js';
import { initSwipe } from './swipe.js';
import { initKeepAwake } from './keep-awake.js';
import { initPwa } from './pwa.js';
import { initListManage, captureInvite } from './list-manage.js';
import { initTemplatesUi } from './templates-ui.js';
import { initSettings, applyTheme, applyLanguage } from './settings.js';
import { initListUi } from './lists-ui.js';
import { initAuth, connectFirebase, preloadFirebase } from './auth.js';
import { cleanupStaleBoughtItems, publishMyName } from './sync.js';
import { initProfile } from './profile.js';
import { initConnection } from './connection.js';
import { initResortBar } from './resort-ui.js';

async function main() {
  preloadFirebase(); // downloads while the language and screens get ready
  // First, so that even if something below fails, a fixed version can still arrive.
  initPwa();
  initResortBar();
  captureInvite(); // ?join=CODE in the address: remember it, then clean the address
  // A language we cannot load (unknown value in storage, or offline) falls back to Hebrew.
  if (!(await loadLanguage(state.lang))) state.lang = 'he';

  initSettings();
  initItemActions();
  initAutocomplete(requestAddItem);
  initItemEdit({ onAddItem: (name, extra) => addItem(name, undefined, extra) });
  initProfile({ onNameChange: publishMyName });
  initToast();
  initKeepAwake();
  initSwipe({ onTick: toggleBought, onDelete: deleteItem });
  initStats(addItem);
  initListUi();
  initListManage();
  initTemplatesUi();
  initAuth();
  initConnection();

  applyTheme();
  applyLanguage();

  connectFirebase();

  // In case the app is left open across midnight with no other activity to trigger
  // a fresh snapshot, periodically re-check for stale bought items on our own.
  setInterval(() => {
    if (!state.activeListId) return;
    const removed = cleanupStaleBoughtItems();
    if (removed) { render(); renderStats(); }
  }, 5 * 60 * 1000); // every 5 minutes
}

main();
