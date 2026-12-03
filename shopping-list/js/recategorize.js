// One-time re-sort (approved by eliya, 2026-12-03): the first time this version opens a
// list, items still in the department an earlier version guessed for them move to the
// department the new word lists give. Items someone moved by hand stay where they are:
// an item counts as "never moved" only when its department equals what an old version
// would have guessed, or is "other". Nothing ever moves INTO "other".
// Runs once per list on each phone (marked in localStorage); repeating it is harmless,
// because the result is the same.
import { state } from './state.js';
import { guessCategoryKey, guessWith, normalizeText, safeCategoryKey, CATEGORY_KEYWORDS } from './category.js';
import { rememberedCategory } from './learned.js';

const MARK = 'recategorized:v1:';
const running = new Set();

const done = (listId) => { try { return localStorage.getItem(MARK + listId) === '1'; } catch { return true; } };
const markDone = (listId) => { try { localStorage.setItem(MARK + listId, '1'); } catch { /* blocked */ } };

// The very first version: the first department whose word appears anywhere in the text.
function originalGuess(sets, name) {
  const lower = String(name ?? '').trim().toLowerCase();
  for (const key of Object.keys(sets)) if (sets[key].some((k) => lower.includes(k))) return key;
  return 'other';
}

function untouched(item, current, legacy, original) {
  if (current === 'other') return true;
  for (const lang of Object.keys(legacy)) {
    if (guessWith(legacy[lang], item.name, lang, { hebrewForms: false, frozenWords: false }) === current) return true;
    if (original[lang] && originalGuess(original[lang], item.name) === current) return true;
  }
  return false;
}

function newDepartment(name) {
  const chosen = rememberedCategory(name);
  if (chosen) return chosen;
  const guess = guessCategoryKey(name, state.lang);
  return guess === 'other' && state.lang !== 'he' && CATEGORY_KEYWORDS.he ? guessCategoryKey(name, 'he') : guess;
}

// The changes to make: [{ id, catKey }]. Exported for the unit tests.
export function plannedChanges(items, legacy, original) {
  const changes = [];
  for (const item of items) {
    if (typeof item?.name !== 'string' || !normalizeText(item.name).trim()) continue;
    const current = safeCategoryKey(item.catKey);
    const next = newDepartment(item.name);
    if (next === 'other' || next === current) continue;
    if (!untouched(item, current, legacy, original)) continue;
    changes.push({ id: item.id, catKey: next });
  }
  return changes;
}

// `items` is the list's items as the server has them, or an async function that reads
// them (null when the server can't be reached). `write(listId, changes)` saves.
export async function recategorizeOnce(listId, items, write) {
  if (!listId || done(listId) || running.has(listId)) return;
  running.add(listId);
  try {
    if (typeof items === 'function') items = await items();
    if (!items?.length) return; // offline, or nothing on the list yet: try next time
    const { LEGACY_WORDS, ORIGINAL_WORDS } = await import('./recategorize-legacy.js');
    const changes = plannedChanges(items, LEGACY_WORDS, ORIGINAL_WORDS);
    if (changes.length) await write(listId, changes);
    markDone(listId);
  } catch (err) {
    console.error('Re-sorting the list failed (will try again next time):', err);
  } finally {
    running.delete(listId);
  }
}
