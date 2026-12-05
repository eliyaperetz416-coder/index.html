// Installing and updating the app. sw.js keeps a copy of the app on the phone; when a
// new release is published the new copy is downloaded in the background and this
// module shows "a new version is ready" with an install button (also reachable from
// Settings → "Check for updates"). Nothing changes until the user taps it.
import { $ } from './util.js';
import { t } from './i18n.js';
import { showToast } from './ui.js';

// Must equal VERSION in sw.js (checked by tests/unit/release.test.mjs).
export const APP_VERSION = '2026.12.04-10';

const HOUR = 60 * 60 * 1000;
let registration = null;

function showUpdate() {
  $('updateBar').hidden = false;
}

function watch(reg) {
  registration = reg;
  if (reg.waiting && navigator.serviceWorker.controller) showUpdate();
  reg.addEventListener('updatefound', () => {
    const incoming = reg.installing;
    incoming?.addEventListener('statechange', () => {
      // "installed" with a page already controlled = an update (not the first install).
      if (incoming.state === 'installed' && navigator.serviceWorker.controller) showUpdate();
    });
  });
}

export async function checkForUpdate() {
  if (!registration) { showToast(t().upToDate); return; }
  try { await registration.update(); } catch { /* offline: try again later */ }
  if (registration.waiting) showUpdate();
  // Still downloading: the "updatefound" watcher shows the bar once it is ready.
  else if (!registration.installing) showToast(t().upToDate);
}

export function initPwa() {
  $('updateBtn').addEventListener('click', () => {
    if (registration?.waiting) registration.waiting.postMessage({ type: 'SKIP_WAITING' });
    else location.reload();
  });
  if (!('serviceWorker' in navigator)) return;

  // The very first install also takes control of the page; that is not an update, so
  // only reload when an older copy was running before.
  const hadCopy = Boolean(navigator.serviceWorker.controller);
  let reloading = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (reloading || !hadCopy) return;
    reloading = true;
    location.reload();
  });

  const register = () => navigator.serviceWorker.register('sw.js')
    .then((reg) => {
      watch(reg);
      // Look for a new release now and then, and whenever the app comes back to the front.
      setInterval(() => reg.update().catch(() => {}), HOUR);
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') reg.update().catch(() => {});
      });
    })
    .catch((err) => console.error('Service worker registration failed:', err));
  if (document.readyState === 'complete') register();
  else window.addEventListener('load', register);
}
