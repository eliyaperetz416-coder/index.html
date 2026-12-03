// Guesses a grocery category from an item name.
//
// The original matcher used String.includes on the raw text, so short keywords
// matched inside unrelated words ("ei" in "Seife", "date" in "update", "sal" in
// "salsa"). This one matches whole words, with a few per-language rules for
// plurals and word forms, and picks the most specific match when several
// categories apply.

import he from './words/he.js';

// The word lists live in js/words/<lang>.js. Hebrew (the default) is bundled; the
// others are fetched with their language (see loadCategoryWords).
export const CATEGORY_KEYWORDS = { he };
export const WORD_LANGS = ['he', 'en', 'ar', 'es', 'fr', 'de', 'ru', 'pt', 'zh', 'hi'];

export function registerCategoryWords(lang, words) {
  CATEGORY_KEYWORDS[lang] = words;
}

// Resolves once the words of `lang` can be used (false for an unknown language).
export async function loadCategoryWords(lang) {
  if (CATEGORY_KEYWORDS[lang]) return true;
  if (!WORD_LANGS.includes(lang)) return false;
  try {
    registerCategoryWords(lang, (await import(`./words/${lang}.js`)).default);
    return true;
  } catch (err) {
    console.error(`Could not load the department words for "${lang}":`, err);
    return false;
  }
}

// Colours per category (what used to be inlined in guessCategory).
export const CATEGORY_COLORS = {
  dairy: 'var(--c-dairy)', bakery: 'var(--c-bakery)', veg: 'var(--c-veg)', fruit: 'var(--c-fruit)',
  meat: 'var(--c-meat)', clean: 'var(--c-clean)',
  frozen: 'var(--c-frozen)', snacks: 'var(--c-snacks)', drinks: 'var(--c-drinks)', baking: 'var(--c-baking)',
  pantry: 'var(--c-pantry)', care: 'var(--c-care)',
  other: 'var(--c-other)',
};

// The order categories appear in on the list.
export const CATEGORY_ORDER = ['dairy', 'bakery', 'veg', 'fruit', 'meat', 'frozen', 'pantry', 'baking', 'snacks', 'drinks', 'care', 'clean', 'other'];

// A category key read from Firestore is only trusted if it is one of ours
// ("constructor", "__proto__" or injected markup become "other").
export function safeCategoryKey(key) {
  return typeof key === 'string' && Object.hasOwn(CATEGORY_COLORS, key) ? key : 'other';
}

// The colour always comes from the key, never from a colour stored in the document.
export function categoryColor(key) {
  return CATEGORY_COLORS[safeCategoryKey(key)];
}

// Languages where the main noun comes first ("jugo de naranja", "מיץ תפוזים"), so an
// earlier match wins; elsewhere ("orange juice", "Orangensaft") the later one does.
const HEAD_FIRST = new Set(['he', 'ar', 'es', 'fr', 'pt']);
// Endings that still count as the same word (plurals).
const SUFFIXES = {
  en: ['s', 'es'], es: ['s', 'es'], pt: ['s', 'es'], fr: ['s', 'x', 'es'],
  de: ['e', 'en', 'n', 'er', 's'], he: ['ימ', 'ות'], ar: ['ات', 'ين', 'ون'],
};
const HEBREW_PREFIXES = 'הבלוכמש'; // the, in, to, and, like, from, that
const MIN_SUFFIX_LEN = 3;          // shorter keywords must match exactly
const MIN_COMPOUND_LEN = 4;        // German: keyword at the end of a compound word

// Lowercase, drop accents/niqqud/harakat so "azucar" matches "azúcar".
// (The breve, U+0306, is kept so Russian й survives.)
export function normalizeText(text) {
  return String(text ?? '')
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[̀-̅̇-֑ͯ-ׇً-ٰٟ]/g, '')
    .normalize('NFKC');
}

// Hebrew is written with or without extra vowel letters ("עגבנייה" / "עגבניה"),
// and with or without the geresh ("קוטג׳" / "קוטג'" / "קוטג").
function spell(text, lang) {
  const n = normalizeText(text);
  if (lang !== 'he') return n;
  // Final letters become regular ones, so "לימון" also finds "לימונים" and "לימוני".
  return n.replace(/[׳״'"`]/g, '').replace(/יי/g, 'י').replace(/וו/g, 'ו').replace(/[ךםןףץ]/g, (c) => FINALS[c]);
}
const FINALS = { 'ך': 'כ', 'ם': 'מ', 'ן': 'נ', 'ף': 'פ', 'ץ': 'צ' };

// "Frozen" anywhere in the name ("אפונה קפואה", "frozen peas") puts food in the freezer.
const FROZEN_WORDS = {
  he: ['קפוא', 'קפואה', 'קפואים', 'קפואות'], en: ['frozen'], ar: ['مجمد', 'مجمدة', 'مثلج', 'مثلجة'],
  es: ['congelado', 'congelada', 'congelados', 'congeladas'], pt: ['congelado', 'congelada', 'congelados', 'congeladas'],
  fr: ['surgele', 'surgelee', 'surgeles', 'surgelees', 'congele', 'congelee', 'congeles', 'congelees'],
  zh: ['冷冻', '速冻', '冻'], hi: ['फ्रोज़न', 'फ्रोजन', 'जमा हुआ', 'जमे हुए'],
  de: ['tiefgekuhlt', 'tiefgekuhlte', 'tiefgekuhlter', 'gefroren', 'gefrorene'], ru: ['замороженный', 'замороженная', 'замороженные', 'заморож'],
};
// Words after which the rest of the name only describes the item (languages where the
// main noun usually comes last).
const JOINS = { de: ['mit', 'ohne', 'fur', 'aus', 'in'], ru: ['с', 'со', 'для', 'из', 'без', 'в'], en: ['with', 'for', 'without'] };
const FOOD = new Set(['dairy', 'bakery', 'veg', 'fruit', 'meat', 'pantry', 'snacks', 'other']);
function saysFrozen(name, lang) {
  const list = FROZEN_WORDS[lang];
  if (!list) return false;
  if (lang === 'zh' || lang === 'hi') { const text = spell(name, lang); return list.some((w) => text.includes(spell(w, lang))); }
  return tokenize(name, lang).some((w) => variants(w, lang).some((v) => list.includes(v)));
}

function tokenize(text, lang) {
  return spell(text, lang).split(/[^\p{L}\p{N}\p{M}]+/u).filter(Boolean);
}

const compiled = new WeakMap(); // word table -> prepared entries
function compile(sets, lang) {
  if (compiled.has(sets)) return compiled.get(sets);
  const entries = [];
  Object.keys(sets).forEach((cat, catIndex) => {
    for (const word of sets[cat]) {
      const tokens = lang === 'zh' ? null : tokenize(word, lang);
      entries.push({ cat, catIndex, text: spell(word, lang), tokens });
    }
  });
  compiled.set(sets, entries);
  return entries;
}

// Spellings of a token we should also try: Hebrew with leading prefix letters
// removed ("והחלב" -> "החלב" -> "חלב"), Arabic without "ال".
function variants(token, lang) {
  const out = [token];
  if (lang === 'he') {
    let t = token;
    for (let i = 0; i < 2; i++) {
      if (t.length > 2 && HEBREW_PREFIXES.includes(t[0])) { t = t.slice(1); out.push(t); } else break;
    }
  } else if (lang === 'ar' && token.startsWith('ال') && token.length > 4) {
    out.push(token.slice(2));
  }
  return out;
}

const EXACT = 2;
const INFLECTED = 1;

// Hebrew forms of a listed word: "גלידה" -> "גלידת" (as in "גלידת וניל"), "עגבניה" ->
// "עגבניות", "תפוחים" -> "תפוחי" (as in "תפוחי עץ"). Words arrive with final letters already made regular (see spell).
function hebrewForm(v, kw) {
  if (kw.length < 3) return false;
  if (kw.endsWith('ה')) { const stem = kw.slice(0, -1); return v === `${stem}ת` || v === `${stem}ות`; }
  if (kw.endsWith('ימ') || kw.endsWith('ות')) return v === `${kw.slice(0, -2)}י`;
  return v === `${kw}י`; // "תפוח" -> "תפוחי"

}

// How does one typed word match one keyword word? 0 = no match.
function wordMatch(word, kw, lang, rules) {
  for (const v of variants(word, lang)) {
    if (v === kw) return EXACT;
    if (lang === 'he' && rules.hebrewForms && hebrewForm(v, kw)) return INFLECTED;
    if (kw.length >= MIN_SUFFIX_LEN && v.startsWith(kw) && (SUFFIXES[lang] || []).includes(v.slice(kw.length))) return INFLECTED;
    if (lang === 'de' && kw.length >= MIN_COMPOUND_LEN && v.length - kw.length >= 4 && v.endsWith(kw)) return INFLECTED;
    if (lang === 'ru' && kw.length >= 4) {
      const stem = kw.length >= 5 && /[аяоеуюы]$/.test(kw) ? kw.slice(0, -1) : kw;
      if (v.startsWith(stem) && v.length - stem.length <= 3) return INFLECTED;
    }
  }
  return 0;
}

// Every keyword found in the text: { cat, words, kind, start, end, len }.
function findMatches(text, lang, sets, rules) {
  const entries = compile(sets, lang);
  const found = [];
  if (lang === 'zh') {
    const hay = spell(text, lang);
    for (const e of entries) {
      let from = 0;
      for (;;) {
        const at = hay.indexOf(e.text, from);
        if (at === -1) break;
        found.push({ cat: e.cat, catIndex: e.catIndex, words: e.text.length, kind: EXACT, start: at, end: at + e.text.length, len: e.text.length });
        from = at + 1;
      }
    }
    return found;
  }
  const words = tokenize(text, lang);
  for (const e of entries) {
    const m = e.tokens.length;
    for (let i = 0; i + m <= words.length; i++) {
      let kind = EXACT;
      let ok = true;
      for (let j = 0; j < m; j++) {
        const k = wordMatch(words[i + j], e.tokens[j], lang, rules);
        if (!k) { ok = false; break; }
        kind = Math.min(kind, k);
      }
      if (ok) found.push({ cat: e.cat, catIndex: e.catIndex, words: m, kind, start: i, end: i + m, len: e.text.length });
    }
  }
  return found;
}

// Most specific match wins: more words, then exact over inflected, then the
// position that holds the main noun, then the longer keyword.
function better(a, b, headFirst) {
  if (a.words !== b.words) return a.words > b.words;
  // The word holding the main noun decides, even in a changed form: the first one where
  // it comes first ("גלידת וניל"), the last one elsewhere ("blueberry muffins").
  if (headFirst && a.start !== b.start) return a.start < b.start;
  if (!headFirst && a.end !== b.end) return a.end > b.end;
  if (a.kind !== b.kind) return a.kind > b.kind;
  if (a.len !== b.len) return a.len > b.len;
  return a.catIndex < b.catIndex;
}

// Guess with any word table (the old one is kept to tell which items were never moved
// by hand, see recategorize.js). `rules.hebrewForms` turns the Hebrew word forms on.
export function guessWith(sets, name, lang, rules = { hebrewForms: true }) {
  let matches = findMatches(name, lang, sets, rules);
  // "Joghurt mit Erdbeeren", "йогурт с клубникой": what follows "with" only describes.
  const joins = JOINS[lang];
  if (joins && lang !== 'zh') {
    const at = tokenize(name, lang).findIndex((w, i) => i > 0 && joins.includes(w));
    if (at > 0 && matches.some((m) => m.start < at)) matches = matches.filter((m) => m.start < at);
  }
  let best = null;
  const headFirst = HEAD_FIRST.has(lang);
  for (const m of matches) if (!best || better(m, best, headFirst)) best = m;
  const cat = best ? best.cat : 'other';
  if (rules.frozenWords !== false && cat !== 'frozen' && FOOD.has(cat) && best && saysFrozen(name, lang)) return 'frozen';
  return cat;
}

// The department for an item name in a language whose words are loaded (English, then
// Hebrew, when they are not).
export function guessCategoryKey(name, lang = 'en') {
  const known = CATEGORY_KEYWORDS[lang] ? lang : (CATEGORY_KEYWORDS.en ? 'en' : 'he');
  return guessWith(CATEGORY_KEYWORDS[known], name, known);
}
