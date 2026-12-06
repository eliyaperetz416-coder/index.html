// Phone-width smoke test (390x844). Serves the repo root, clicks through the app, saves screenshots.
// Run: node tests/e2e/phone.mjs   (SHOTS=/some/dir to choose where screenshots go)
import { chromium } from 'playwright';
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join } from 'node:path';
import { mkdirSync } from 'node:fs';

const root = new URL('../../', import.meta.url).pathname;
const SHOTS = process.env.SHOTS || '/tmp/habits-shots';
mkdirSync(SHOTS, { recursive: true });
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
const server = http.createServer(async (req, res) => {
  const p = join(root, decodeURIComponent(new URL(req.url, 'http://x').pathname).replace(/\/$/, '/index.html'));
  try { res.writeHead(200, { 'content-type': types[extname(p)] || 'application/octet-stream' }); res.end(await readFile(p)); }
  catch { res.writeHead(404); res.end(); }
}).listen(0);
const base = `http://localhost:${server.address().port}/`;

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => { if (m.type() === 'error' && !/fonts\.g/.test(m.text())) errors.push(m.text()); });
let n = 0;
const shot = async (name) => { await page.waitForTimeout(450); return page.screenshot({ path: `${SHOTS}/${String(++n).padStart(2, '0')}-${name}.png` }); };
const check = (cond, msg) => { if (!cond) { errors.push('CHECK FAILED: ' + msg); console.log('✗', msg); } else console.log('✓', msg); };

await page.goto(base + '?nosw');
await page.waitForSelector('.empty');
check(await page.locator('.tabbar .tab').count() === 5, 'five tabs');
await shot('empty');

// add a habit by hand
await page.click('text=make your first mark');
await page.fill('#e-name', 'drink water');
await page.click('[data-action="goal"][data-v="quantity"]');
await page.fill('#e-target', '8');
await page.fill('#e-unit', 'glasses');
await shot('editor');
await page.click('[data-action="save"]');
check(await page.locator('.habit').count() === 1, 'habit added');

// quantity logging
await page.click('.habit .check');
await page.click('[data-action="add"][data-n="8"]');
await page.click('.sheet [data-action="save"]');
check(await page.locator('.check.done').count() === 1, 'quantity habit done after logging 8');
check(await page.locator('.all-kept').count() === 1, 'all kept shown');

// sample data
await page.evaluate(() => window.app.store.seedSample());
await page.waitForTimeout(200);
check(await page.locator('.habit').count() >= 5, 'sample habits shown');
await shot('today');
await page.evaluate(() => window.scrollTo(0, 99999));
await shot('today-scrolled');
await page.evaluate(() => window.scrollTo(0, 0));

// one-tap check toggles
const plainCheck = page.locator('.habit:not(.inverse) .check').nth(0);
const firstCheck = page.locator('.habit.inverse .check').first();
const before = await firstCheck.getAttribute('class');
await firstCheck.click();
check((await page.locator('.habit.inverse .check').first().getAttribute('class')) !== before, 'one tap toggles a check habit');

// mend offer, if any
const mends = await page.locator('[data-action="mend"]').count();
check(mends >= 1, 'mend offer shown for a missed yesterday');
if (mends) {
  const bal = await page.evaluate(() => window.app.store.state.mends.balance);
  await page.locator('[data-action="mend"]').first().click();
  check(await page.evaluate(() => window.app.store.state.mends.balance) === bal - 1, 'using a mend spends one');
}

// habit page
await page.locator('.habit .habit-name').nth(1).click();
await page.waitForSelector('.trio');
await shot('habit-page');
await page.evaluate(() => window.scrollTo(0, 99999));
await shot('habit-page-month');
await page.click('[data-action="back"]');

// edit mode
await page.click('[data-action="toggle-edit"]');
await shot('edit-mode');
await page.click('[data-action="toggle-edit"]');

// settings + themes
await page.click('.tab[href="#/settings"]');
await shot('settings');
for (const [k, v, name] of [['ink', 'indigo', 'indigo'], ['paper', 'parchment', 'parchment'], ['ink', 'oxblood', 'oxblood'], ['appearance', 'dark', 'dark'], ['texture', 'lined', 'lined']]) {
  await page.click(`a[href="#/settings/${k === 'appearance' ? 'appearance' : 'stationery'}"]`);
  await page.click(`[data-action="set"][data-k="${k}"][data-v="${v}"]`);
  if (name === 'oxblood' || name === 'dark') { await page.click('.tab[href="#/habits"]'); await shot('today-' + name); }
  await page.click('.tab[href="#/settings"]');
}
check(await page.evaluate(() => document.documentElement.dataset.mode) === 'dark', 'dark mode applied');
await page.reload();
check(await page.evaluate(() => document.documentElement.dataset.ink) === 'oxblood', 'theme survives reload');
for (const t of ['plan', 'groups', 'stats']) { await page.click(`.tab[href="#/${t}"]`); }
await shot('stats-placeholder');

// horizontal overflow check
await page.click('.tab[href="#/habits"]');
const overflow = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth);
check(!overflow, 'no sideways scrolling at 390px');

await browser.close();
server.close();
console.log(`\nscreenshots: ${SHOTS}`);
if (errors.length) { console.log('ERRORS:\n' + errors.join('\n')); process.exit(1); }
console.log('all good');
