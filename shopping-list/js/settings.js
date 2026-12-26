// Settings sheet: language, look (automatic / light / dark), keep the screen on, the
// "what we bought" sheet, legal pages, version and updates, deleting the account.
// Also applies the chosen language to the page.
import { state } from './state.js';
import { $ } from './util.js';
import { t, loadLanguage } from './i18n.js';
import { render, updateHeaderForList } from './render.js';
import { renderStats } from './stats.js';
import { renderConnection } from './connection.js';
import { applyItemEditLanguage } from './item-edit.js';
import { applyProfileLanguage } from './profile.js';
import { applyListManageLanguage } from './list-manage.js';
import { applyTemplatesLanguage } from './templates-ui.js';
import { resolveTheme, THEMES } from './model.js';
import { APP_VERSION, checkForUpdate } from './pwa.js';
import { confirmDialog } from './confirm.js';
import { deleteAccount } from './account.js';

const darkQuery = window.matchMedia?.('(prefers-color-scheme: dark)');

export function applyTheme() {
  const drawn = resolveTheme(state.theme, darkQuery?.matches);
  document.documentElement.setAttribute('data-theme', drawn);
  document.querySelectorAll('#themeChoice button').forEach((btn) => {
    btn.setAttribute('aria-checked', String(btn.dataset.themeChoice === (THEMES.includes(state.theme) ? state.theme : 'auto')));
  });
}

function setTheme(theme) {
  state.theme = theme;
  localStorage.setItem('appTheme', theme);
  applyTheme();
}

export function applyLanguage() {
  const dict = t();
  document.documentElement.setAttribute('lang', state.lang);
  document.documentElement.setAttribute('dir', dict.dir);
  $('pageTitle').textContent = dict.pageTitle;
  updateHeaderForList();
  $('itemInput').placeholder = dict.itemPlaceholder;
  $('itemInput').setAttribute('aria-label', dict.itemPlaceholder);
  $('addBtn').setAttribute('aria-label', dict.addLabel);
  $('templatesBtn').setAttribute('aria-label', dict.templatesLabel);
  $('listPickerBtn').setAttribute('aria-label', dict.listPickerTitle);
  $('inviteBtn').setAttribute('aria-label', dict.inviteLabel);
  $('settingsBtn').setAttribute('aria-label', dict.settingsTitle);
  $('settingsTitle').textContent = dict.settingsTitle;
  $('langLabel').textContent = dict.langLabel;
  $('themeLabel').textContent = dict.themeLabel;
  $('autoLabel').textContent = dict.themeAuto;
  $('darkLabel').textContent = dict.dark;
  $('lightLabel').textContent = dict.light;
  $('keepAwakeLabel').textContent = dict.keepAwakeLabel;
  $('keepAwakeHint').textContent = dict.keepAwakeHint;
  $('openStatsBtn').textContent = dict.whatWeBoughtLabel;
  $('statsTitle').textContent = dict.whatWeBoughtLabel;
  $('closeStatsBtn').textContent = dict.close;
  for (const id of ['privacyLink', 'loginPrivacyLink']) $(id).textContent = dict.privacyLabel;
  for (const id of ['a11yLink', 'loginA11yLink']) $(id).textContent = dict.accessibilityLabel;
  $('versionText').textContent = dict.versionFn(APP_VERSION);
  $('checkUpdateBtn').textContent = dict.checkUpdatesLabel;
  $('updateText').textContent = dict.updateReady;
  $('updateBtn').textContent = dict.updateNowLabel;
  $('resortBtn').textContent = dict.resortLabel;
  $('resortLaterBtn').textContent = dict.resortLaterLabel;
  $('deleteAccountBtn').textContent = dict.deleteAccountLabel;
  $('closeSettingsBtn').textContent = dict.close;
  $('statsTopCategoryLabel').textContent = dict.statsTopCategory;
  $('suggestionsTitle').textContent = dict.suggestionsTitle;
  $('loginTitle').textContent = dict.loginTitle;
  $('loginSubtitle').textContent = dict.loginSubtitle;
  $('googleSignInLabel').textContent = dict.googleSignInLabel;
  $('listPickerTitle').textContent = dict.listPickerTitle;
  $('createListLabel').textContent = dict.createListLabel;
  $('joinListLabel').textContent = dict.joinListLabel;
  $('signedInAsLabel').textContent = dict.signedInAsLabel;
  $('signOutBtn').textContent = dict.signOutLabel;
  $('newListNameInput').placeholder = dict.createListLabel;
  $('joinCodeInput').placeholder = dict.joinCodeLabel;
  $('welcomeTitle').textContent = dict.welcomeTitle;
  $('welcomeSubtitle').textContent = dict.welcomeSubtitle;
  $('welcomeCreateLabel').textContent = dict.createListLabel;
  $('welcomeJoinLabel').textContent = dict.joinListLabel;
  $('welcomeNewListInput').placeholder = dict.createListLabel;
  $('welcomeJoinInput').placeholder = dict.joinCodeLabel;
  $('retryLoadBtn').textContent = dict.retryLabel;
  // The "+" and "↵" buttons next to the fields are read out by what they do.
  for (const id of ['welcomeCreateBtn', 'createListBtn']) $(id).setAttribute('aria-label', dict.createListLabel);
  for (const id of ['welcomeJoinBtn', 'joinListBtn']) $(id).setAttribute('aria-label', dict.joinListLabel);
  applyListManageLanguage();
  applyTemplatesLanguage();
  applyItemEditLanguage();
  applyProfileLanguage();
  $('editProfileBtn').textContent = dict.editProfileLabel;
  $('langSelect').value = state.lang;
  renderConnection();
  render(); // re-render the list in the new language
  renderStats(); // and the "what we bought" sheet
}

function sheet(overlayId) {
  const overlay = $(overlayId);
  overlay.addEventListener('click', (e) => { if (e.target === overlay) overlay.classList.remove('show'); });
  overlay.addEventListener('keydown', (e) => { if (e.key === 'Escape') overlay.classList.remove('show'); });
  return {
    open: () => overlay.classList.add('show'),
    close: () => overlay.classList.remove('show'),
  };
}

export function initSettings() {
  const settings = sheet('settingsOverlay');
  const stats = sheet('statsOverlay');
  const langSelect = $('langSelect');

  $('settingsBtn').addEventListener('click', settings.open);
  $('closeSettingsBtn').addEventListener('click', settings.close);

  $('openStatsBtn').addEventListener('click', () => { settings.close(); renderStats(); stats.open(); });
  $('closeStatsBtn').addEventListener('click', stats.close);

  langSelect.addEventListener('change', async () => {
    const lang = langSelect.value;
    // Non-Hebrew languages are fetched on first use; if that fails keep the current one.
    if (!(await loadLanguage(lang))) { langSelect.value = state.lang; return; }
    state.lang = lang;
    localStorage.setItem('appLang', lang);
    applyLanguage();
  });

  $('themeChoice').addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-theme-choice]');
    if (btn) setTheme(btn.dataset.themeChoice);
  });
  // "Automatic" follows the phone, also when it switches while the app is open.
  darkQuery?.addEventListener?.('change', applyTheme);

  $('checkUpdateBtn').addEventListener('click', checkForUpdate);

  $('deleteAccountBtn').addEventListener('click', async () => {
    const ok = await confirmDialog({ text: t().confirmDeleteAccount, okLabel: t().deleteAccountLabel, danger: true });
    if (!ok) return;
    settings.close();
    deleteAccount();
  });
}
