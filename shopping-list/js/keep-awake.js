// "Keep the screen on": while the app is open and visible the phone does not dim
// (where the browser allows it). The choice is remembered.
import { state } from './state.js';
import { $ } from './util.js';

let wakeLock = null;

async function holdScreenAwake() {
  try {
    if (state.keepAwake && document.visibilityState === 'visible' && navigator.wakeLock && !wakeLock) {
      wakeLock = await navigator.wakeLock.request('screen');
      wakeLock.addEventListener?.('release', () => { wakeLock = null; });
    }
  } catch { wakeLock = null; /* refused (low battery, unsupported): not important */ }
}

function releaseScreen() {
  const lock = wakeLock;
  wakeLock = null;
  try { lock?.release?.(); } catch { /* already released */ }
}

export function initKeepAwake() {
  const toggle = $('keepAwakeToggle');
  toggle.checked = state.keepAwake;
  toggle.addEventListener('change', () => {
    state.keepAwake = toggle.checked;
    localStorage.setItem('keepAwake', state.keepAwake ? '1' : '0');
    if (state.keepAwake) holdScreenAwake(); else releaseScreen();
  });
  // The browser drops the lock when the page is hidden; take it again on return.
  document.addEventListener('visibilitychange', () => { if (state.keepAwake) holdScreenAwake(); });
  if (state.keepAwake) holdScreenAwake();
}
