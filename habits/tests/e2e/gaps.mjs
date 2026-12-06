// What closed the gaps with the original: first run, weekly "days left", hexagon/X week marks, "all kept" share,
// promise + signature, reminder cue on the habit page, "mark done" route, stats card order, settings pages, dot grid.
// Screenshots in SHOTS (default /tmp/gaps-shots).
// Run: node tests/e2e/gaps.mjs
import { chromium } from 'playwright';
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join } from 'node:path';
import { mkdirSync } from 'node:fs';

const root = new URL('../../', import.meta.url).pathname;
const SHOTS = process.env.SHOTS || '/tmp/gaps-shots';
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
page.on('dialog', (d) => d.accept());
let n = 0;
const shot = async (name, full = false) => { await page.waitForTimeout(400); return page.screenshot({ path: `${SHOTS}/${String(++n).padStart(2, '0')}-${name}.png`, fullPage: full }); };
const check = (cond, msg) => { if (!cond) { errors.push('CHECK FAILED: ' + msg); console.log('✗', msg); } else console.log('✓', msg); };
const noOverflow = async (where) => check(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), `no sideways scrolling: ${where}`);
const tab = async (id) => { await page.click(`.tabbar a[href="#/${id}"]`); await page.waitForTimeout(250); };
const text = (sel) => page.locator(sel).first().innerText();

await page.goto(base + '?nosw');

// first run: the word, starters, and the two old ways in
await page.waitForSelector('.welcome');
check((await text('.welcome')).includes('noun'), 'first run shows what the word means');
check(await page.locator('.starter').count() === 6, 'six starter habits');
await shot('first-run');
await page.click('.starter:has-text("read a little")');
check(await page.inputValue('#e-name') === 'read a little', 'a starter fills the name');
check(await page.inputValue('#e-target') === '20', 'and the amount');

// a promise + a signature, written in the editor
await page.click('[data-pl-suggest]');
check((await page.inputValue('#pl-text')).startsWith('i will read a little'), 'write-it-for-me suggests a promise');
const pad = await page.locator('[data-pl-pad] svg').boundingBox();
await page.mouse.move(pad.x + 40, pad.y + 60);
await page.mouse.down();
for (let i = 0; i < 12; i++) await page.mouse.move(pad.x + 40 + i * 14, pad.y + 60 + (i % 2 ? -18 : 12));
await page.mouse.up();
check(((await page.locator('[data-pl-pad] path').getAttribute('d')) || '').length > 20, 'a signature is drawn');
await page.locator('[data-pl-pad]').scrollIntoViewIfNeeded();
await shot('editor-promise');
await page.click('.sheet [data-action="save"]');
await page.waitForSelector('.habit');
await page.click('.habit-name');
await page.waitForSelector('.pl-card');
check((await text('.pl-card')).includes('i will read a little'), 'habit page shows the promise');
check(await page.locator('.pl-card .sig path').count() === 1, 'and the signature');

// reminder from the habit page: turn on, change the cue, clear it
await page.click('[data-rem-on]');
await page.fill('[data-rem-dcue]', 'after dinner');
await page.press('[data-rem-dcue]', 'Enter');
await page.waitForTimeout(200);
check(await page.evaluate(() => app.store.state.habits[0].ext.reminders.cue) === 'after dinner', 'cue changed from the habit page');
await page.locator('.rem-detail').scrollIntoViewIfNeeded();
await shot('habit-page-promise-reminder');
await page.click('[data-rem-clear]');
check(await page.evaluate(() => app.store.state.habits[0].ext.reminders.cue) === '', 'cue cleared from the habit page');

// "mark done" from a reminder lands on #/mark/<id>
const id = await page.evaluate(() => app.store.state.habits[0].id);
await page.goto(base + '?nosw#/mark/' + id);
await page.waitForTimeout(400);
check(await page.evaluate((i) => app.store.state.logs[i].values[app.today()] === 20, id), 'mark route marks today with the full amount');
check(page.url().endsWith('#/habits'), 'and goes back to today');
check(await page.locator('.all-kept .ico').count() === 1, '"all kept" carries a share icon');
await shot('all-kept');

// example data: weekly "days left", hexagon days, X for clean quit days
await page.evaluate(() => { app.store.reset(); });
await page.click('text=fill with an example');
await page.waitForSelector('.habit');
check(await page.locator('.week-left').count() === 1, 'the weekly habit says how much of the week is left');
check(await page.locator('.wk.quit').count() === 1, 'the quit habit crosses off its days');
const hexClip = await page.evaluate(() => getComputedStyle(document.querySelector('.wk:not(.quit) .done i')).clipPath);
check(/polygon/.test(hexClip), 'kept days are hexagons');
await shot('today-example');
await page.locator('.habit:has-text("call home")').scrollIntoViewIfNeeded();
await shot('today-weekly');

// stats: arrange the cards
await tab('stats');
await page.click('[data-action="arrange"]');
await page.click('[data-action="move-card"][data-id="year"][data-d="-1"]');
const order = await page.$$eval('.st-block', (b) => b.map((x) => x.dataset.card));
check(order[1] === 'year', 'year card moved up: ' + order.join(','));
await shot('stats-arrange');
await page.click('[data-action="arrange"]');
await page.reload(); await tab('stats');
check((await page.$$eval('.st-block', (b) => b.map((x) => x.dataset.card)))[1] === 'year', 'card order survives a reload');

// settings: short pages
await tab('settings');
check(await page.locator('.set-index .opt').count() >= 5, 'settings index lists its pages');
await shot('settings-index');
await page.click('a[href="#/settings/stationery"]');
await page.click('[data-k="texture"][data-v="dots"]');
check(await page.evaluate(() => document.documentElement.dataset.texture) === 'dots', 'dot grid page');
await shot('settings-stationery-dots', true);
await page.click('a[href="#/settings"]');
await page.click('a[href="#/settings/data"]');
await page.waitForTimeout(300);
check(await page.locator('[data-action="export"]').count() === 1, 'your data page has the backup');
await noOverflow('settings data');
await page.evaluate(() => app.store.setSetting('appearance', 'dark'));
await tab('habits');
await shot('today-dark-dots');

await browser.close(); server.close();
console.log(errors.length ? `\n${errors.length} problem(s):\n${errors.join('\n')}` : '\nall good');
process.exit(errors.length ? 1 : 0);
