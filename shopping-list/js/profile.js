// First run, once per account: "a few details before we start". The user agrees to the
// privacy policy (required), picks the name others see next to what they added, and may
// say how they heard about the app and whether they want e-mail updates. Saved in
// users/{uid}; people who signed in before this existed are asked once too.
import { state } from './state.js';
import { $ } from './util.js';
import { t } from './i18n.js';
import { escapeHtml } from './html.js';
import { messageFor } from './ui.js';

// Bump when the privacy policy changes in a way people must agree to again.
export const PRIVACY_VERSION = '2026-12-04';
export const HEARD_FROM = ['friend', 'social', 'search', 'store', 'other'];
const NAME_MAX = 100;

const profileRef = (uid) => window.FB.doc(window.FB.db, 'users', uid);

// The profile as saved, or null. Throws when it can't be read (offline on a new phone).
export async function loadProfile(uid) {
  const snap = await window.FB.getDoc(profileRef(uid));
  return snap.exists() ? snap.data() : null;
}

export const needsProfile = (profile) => !profile || !profile.consentAt || profile.consentVersion !== PRIVACY_VERSION || !profile.name;

// The fields to save from the form (pure; unit tested).
export function profileFromForm({ name, heardFrom, consent, marketing }, before, now) {
  const clean = String(name ?? '').trim().replace(/\s+/g, ' ').slice(0, NAME_MAX);
  if (!consent || !clean) return null;
  // Changing only the name keeps the original agreement time; agreeing to a new policy
  // version records a new one.
  const sameAgreement = before?.consentAt && before.consentVersion === PRIVACY_VERSION;
  const data = { name: clean, consentAt: sameAgreement ? before.consentAt : now, consentVersion: PRIVACY_VERSION, marketing: !!marketing };
  if (HEARD_FROM.includes(heardFrom)) data.heardFrom = heardFrom;
  else if (before?.heardFrom) data.heardFrom = before.heardFrom;
  if (data.marketing) data.marketingAt = before?.marketing && before.marketingAt ? before.marketingAt : now;
  return data;
}

export function applyProfileLanguage() {
  const dict = t();
  $('profileTitle').textContent = dict.profileTitle;
  $('profileLead').textContent = dict.profileLead;
  $('profileNameLabel').textContent = dict.profileNameLabel;
  $('profileHeardLabel').textContent = dict.profileHeardLabel;
  const select = $('profileHeard');
  const current = select.value;
  select.innerHTML = `<option value="">${escapeHtml(dict.profileHeardNone)}</option>`
    + HEARD_FROM.map((k) => `<option value="${k}">${escapeHtml(dict.heardFromOptions[k])}</option>`).join('');
  select.value = current;
  $('profileConsentText').textContent = `${dict.profileConsent} `;
  $('profilePrivacyLink').textContent = dict.privacyLabel;
  $('profileMarketingText').textContent = dict.profileMarketing;
  $('profileSaveBtn').textContent = dict.profileContinue;
}

let saved = null;  // the profile we last read or wrote
let onName = null; // re-publish the name on the lists

function validate() {
  $('profileSaveBtn').disabled = !($('profileConsent').checked && $('profileName').value.trim());
}

function show(profile) {
  $('profileName').value = profile?.name || state.user?.displayName || '';
  $('profileHeard').value = profile?.heardFrom || '';
  $('profileConsent').checked = false;
  $('profileMarketing').checked = !!profile?.marketing;
  $('profileError').textContent = '';
  validate();
  $('profileOverlay').classList.add('show');
}

// Called after sign-in. Shows the questions when this account has not answered them.
export async function checkProfile() {
  const user = state.user;
  if (!user) return;
  try {
    saved = await loadProfile(user.uid);
  } catch (err) {
    console.warn('Could not read the profile (will ask next time):', err);
    return;
  }
  if (state.user !== user) return;
  if (saved?.name) { state.profileName = saved.name; onName?.(); }
  if (needsProfile(saved)) show(saved);
}

// From the list menu: change the name (the agreement is already given).
export function openProfileEditor() {
  show(saved);
  $('profileConsent').checked = !!saved?.consentAt && saved.consentVersion === PRIVACY_VERSION;
  validate();
}

export function closeProfile() {
  $('profileOverlay').classList.remove('show');
}

export function initProfile({ onNameChange } = {}) {
  onName = onNameChange;
  $('editProfileBtn').addEventListener('click', openProfileEditor);
  for (const id of ['profileName', 'profileConsent']) $(id).addEventListener('input', validate);
  $('profileConsent').addEventListener('change', validate);
  $('profileSaveBtn').addEventListener('click', async () => {
    const data = profileFromForm({
      name: $('profileName').value, heardFrom: $('profileHeard').value,
      consent: $('profileConsent').checked, marketing: $('profileMarketing').checked,
    }, saved, window.FB.serverTimestamp());
    if (!data || !state.user) return;
    $('profileSaveBtn').disabled = true;
    try {
      await window.FB.setDoc(profileRef(state.user.uid), data);
      saved = data;
      state.profileName = data.name;
      closeProfile();
      onName?.();
    } catch (err) {
      console.error('Saving the profile failed:', err);
      $('profileError').textContent = messageFor(err);
      validate();
    }
  });
}
