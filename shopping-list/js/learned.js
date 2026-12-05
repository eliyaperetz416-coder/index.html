// "Learns from you": when someone moves an item to another department by hand, that
// choice is remembered on this phone and used the next time the same name is added.
// Kept in the browser only (no list data changes); at most MAX names, newest kept.
import { normalizeText, safeCategoryKey } from './category.js';

const KEY = 'categoryChoices';
const MAX = 500;
const keyOf = (name) => normalizeText(name).trim().replace(/\s+/g, ' ');

function read() {
  try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; }
}

export function rememberCategory(name, catKey) {
  const k = keyOf(name);
  if (!k) return;
  const all = read();
  delete all[k];                       // re-insert so it counts as the newest
  all[k] = safeCategoryKey(catKey);
  const names = Object.keys(all);
  for (const old of names.slice(0, Math.max(0, names.length - MAX))) delete all[old];
  try { localStorage.setItem(KEY, JSON.stringify(all)); } catch { /* storage full or blocked */ }
}

// The remembered department for this name, or null.
export function rememberedCategory(name) {
  const all = read();
  const k = keyOf(name);
  return k && Object.hasOwn(all, k) ? safeCategoryKey(all[k]) : null;
}
