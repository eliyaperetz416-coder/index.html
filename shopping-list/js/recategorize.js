// One-time offer to re-sort (eliya, 2026-12-04): the first time this version opens a
// list that has items an earlier version put in the wrong department, a bar asks
// whether to sort them. It is asked once per list on each phone: after "sort" (once
// saved) or "no thanks" it never shows again. Items someone moved by hand stay where they
// are: an item counts as "never moved" only when its department equals what an old
// version would have guessed, or is "other". Nothing ever moves INTO "other".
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
// them (null when the server can't be reached). `ask(count)` shows the offer and resolves
// true ("sort"), false ("no thanks") or null (closed without an answer: ask next time).
// `write(listId, changes)` saves. Resolves with the changes made ({ id, catKey, from }),
// or null.
export async function recategorizeOnce(listId, items, write, ask) {
  if (!listId || done(listId) || running.has(listId)) return null;
  running.add(listId);
  try {
    if (typeof items === 'function') items = await items();
    if (!items?.length) return null; // offline, or nothing on the list yet: try next time
    const { LEGACY_WORDS, ORIGINAL_WORDS } = await import('./recategorize-legacy.js');
    const changes = plannedChanges(items, LEGACY_WORDS, ORIGINAL_WORDS);
    if (!changes.length) { markDone(listId); return null; }
    const answer = await ask(changes.length);
    if (answer === false) markDone(listId);
    if (answer !== true) return null;
    await write(listId, changes);
    markDone(listId);
    const was = new Map(items.map((i) => [i?.id, safeCategoryKey(i?.catKey)]));
    return changes.map((c) => ({ ...c, from: was.get(c.id) }));
  } catch (err) {
    console.error('Re-sorting the list failed (will try again next time):', err);
    return null;
  } finally {
    running.delete(listId);
  }
}
