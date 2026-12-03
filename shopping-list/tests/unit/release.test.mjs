// Release checks (project rule 12): every release must reach people who have not updated
// yet. The service worker's version must change together with the app's, and it must
// carry every file the app needs; otherwise an installed app keeps an old or broken copy.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const sw = readFileSync(path.join(root, 'sw.js'), 'utf8');
const pwa = readFileSync(path.join(root, 'js/pwa.js'), 'utf8');
const listed = [...sw.matchAll(/^\s+'([^']+)',$/gm)].map((m) => m[1]);

test('the service worker and the app carry the same version', () => {
  const swVersion = sw.match(/const VERSION = '([^']+)'/)?.[1];
  const appVersion = pwa.match(/export const APP_VERSION = '([^']+)'/)?.[1];
  assert.ok(swVersion, 'sw.js has a VERSION');
  assert.equal(swVersion, appVersion);
});

test('every script, style and page of the app is in the offline copy', () => {
  const needed = [
    ...readdirSync(path.join(root, 'js')).filter((f) => f.endsWith('.js')).map((f) => `js/${f}`),
    ...readdirSync(path.join(root, 'css')).map((f) => `css/${f}`),
    ...readdirSync(root).filter((f) => f.endsWith('.html')),
    'i18n/he.js', 'manifest.json',
  ];
  const missing = needed.filter((f) => !listed.includes(f));
  assert.deepEqual(missing, []);
});

test('every file in the offline copy exists (one missing file would break the install)', () => {
  const absent = listed.filter((f) => f !== './' && !existsSync(path.join(root, f)));
  assert.deepEqual(absent, []);
});

test('the manifest names the app, starts it full screen and has the icons', () => {
  const manifest = JSON.parse(readFileSync(path.join(root, 'manifest.json'), 'utf8'));
  assert.equal(manifest.display, 'standalone');
  assert.equal(manifest.lang, 'he');
  assert.equal(manifest.dir, 'rtl');
  for (const icon of manifest.icons) assert.ok(existsSync(path.join(root, icon.src)), icon.src);
  assert.ok(manifest.icons.some((i) => i.sizes === '512x512'));
});
