// Minimal static file server for the app (what Firebase Hosting does in production).
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = process.env.APP_ROOT || path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };

// Test hook (pwa.spec.mjs): /__test/release?on=1 makes the server act as if a new
// version had been published (sw.js and js/pwa.js carry a newer version number).
let newRelease = false;

// The pages get the same Content-Security-Policy as on Firebase Hosting (firebase.json),
// plus the local emulators, so a page that breaks the policy fails the tests here first.
const hosting = JSON.parse(await readFile(path.join(root, 'firebase.json'), 'utf8')).hosting;
const CSP = hosting.headers.flatMap((h) => h.headers).find((h) => h.key === 'Content-Security-Policy').value
  .replace('connect-src ', 'connect-src http://127.0.0.1:8080 http://127.0.0.1:9099 ws://127.0.0.1:8080 ');
const bump = (text) => text.replace(/'(\d{4}\.\d{2}\.\d{2}-\d+)'/, "'$1-next'");

createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x');
  if (url.pathname === '/__test/release') { newRelease = url.searchParams.get('on') === '1'; res.writeHead(204).end(); return; }
  let rel = decodeURIComponent(url.pathname);
  if (rel.endsWith('/')) rel += 'index.html';
  const file = path.join(root, rel);
  if (!file.startsWith(root) || rel.includes('/node_modules/') || rel.includes('/tests/')) { res.writeHead(404).end('not found'); return; }
  try {
    let body = await readFile(file);
    if (newRelease && (rel === '/sw.js' || rel === '/js/pwa.js')) body = bump(body.toString('utf8'));
    const headers = { 'content-type': TYPES[path.extname(file)] || 'application/octet-stream', 'cache-control': 'no-store' };
    if (path.extname(file) === '.html') headers['content-security-policy'] = CSP;
    res.writeHead(200, headers).end(body);
  } catch {
    res.writeHead(404).end('not found');
  }
}).listen(5173, '127.0.0.1');
