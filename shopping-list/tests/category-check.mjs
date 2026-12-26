// Dev tool: how well the department guesser does on a language's real-life list.
//   node tests/category-check.mjs he          (prints every miss and the score)
//   node tests/category-check.mjs he-holdout  (a second list, written without seeing the words)
import { readFileSync } from 'node:fs';
import { guessCategoryKey, loadCategoryWords } from '../js/category.js';

const file = process.argv[2] || 'he';
const lang = file.split('-')[0];
await loadCategoryWords(lang);
const corpus = JSON.parse(readFileSync(new URL(`./unit/category-corpus/${file}.json`, import.meta.url), 'utf8'));
let ok = 0;
for (const [input, expected] of corpus) {
  const got = guessCategoryKey(input, lang);
  if (got === expected) ok++; else console.log(`MISS  ${input}  expected=${expected}  got=${got}`);
}
console.log(`${file}: ${ok}/${corpus.length} = ${(100 * ok / corpus.length).toFixed(1)}%`);
