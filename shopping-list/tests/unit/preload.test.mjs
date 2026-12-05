// index.html asks for every module of the first screen at once (eliya, 2026-12-04:
// "smoother and faster"). Without it the phone finds them one layer at a time, and
// Firebase starts loading only at the very end.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { pageModules } from './_module-graph.mjs';

const html = readFileSync(new URL('../../index.html', import.meta.url), 'utf8');
const preloaded = [...html.matchAll(/<link rel="modulepreload" href="([^"]+)"/g)].map((m) => m[1]);

test('every module of the first screen is preloaded, and nothing else', () => {
  const { local, external } = pageModules();
  assert.deepEqual([...preloaded].sort(), [...local, ...external].sort());
});

test('every preloaded local file is in the offline list', () => {
  const sw = readFileSync(new URL('../../sw.js', import.meta.url), 'utf8');
  for (const file of preloaded.filter((f) => !f.startsWith('http'))) assert.ok(sw.includes(`'${file}'`), file);
});
