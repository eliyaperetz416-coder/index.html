// Real-life shopping lists per language (tests/unit/category-corpus/*.json): at least 95%
// must land in the right department. Run `node tests/category-check.mjs <file>` to see misses.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import './_load-words.mjs';
import { guessCategoryKey } from '../../js/category.js';

const dir = new URL('./category-corpus/', import.meta.url);
for (const file of readdirSync(dir).filter((f) => f.endsWith('.json'))) {
  const lang = file.split(/[-.]/)[0];
  test(`${file}: at least 95% in the right department`, () => {
    const corpus = JSON.parse(readFileSync(new URL(file, dir), 'utf8'));
    assert.ok(corpus.length >= 150, `${file} is too short`);
    const misses = corpus.filter(([input, expected]) => guessCategoryKey(input, lang) !== expected);
    assert.ok(misses.length <= corpus.length * 0.05, `${misses.length} misses: ${misses.slice(0, 10).map(([i]) => i).join(', ')}`);
  });
}
