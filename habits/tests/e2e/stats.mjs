// Phone-width (390x844) check of the stats tab, the full year and the habit-page section.
// Run: node tests/e2e/stats.mjs   (SHOTS=/some/dir to choose where screenshots go)
import { chromium } from 'playwright';
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join } from 'node:path';
import { mkdirSync } from 'node:fs';

const root = new URL('../../', import.meta.url).pathname;
const SHOTS = process.env.SHOTS || '/tmp/habits-shots/stats';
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
const shot = async (name, full = false) => { await page.waitForTimeout(400); return page.screenshot({ path: `${SHOTS}/${name}.png`, fullPage: full }); };
const check = (cond, msg) => { if (!cond) { errors.push('CHECK FAILED: ' + msg); console.log('✗', msg); } else console.log('✓', msg); };
const noOverflow = async (where) => check(!(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)), `no sideways scrolling: ${where}`);

// empty journal
await page.goto(base + '?nosw#/stats');
await page.waitForSelector('.st-head');
check(await page.locator('.empty').count() === 1, 'empty stats says there is no ink yet');
await shot('01-stats-empty');

// sample data
await page.evaluate(() => window.app.store.seedSample());
await page.waitForSelector('.st-week');
check(/\d+%|—/.test(await page.locator('.st-week .st-big').innerText()), 'this week shows a percent');
check(await page.locator('.st-bar').count() === 7, 'seven weekday bars');
check(await page.locator('.st-year .d').count() >= 365, 'a dot for every day of the year');
check(await page.locator('.st-year .d.kept').count() > 10, 'kept days are inked');
check(await page.locator('.st-habits .opt').count() === 5, 'one row per habit');
check((await page.locator('.st-headline').innerText()).length > 3, 'week in words has a headline');
await shot('02-stats-top');
await shot('03-stats-full', true);
await noOverflow('stats');

// read back the line
const svg = page.locator('.st-cons svg').first();
const box = await svg.boundingBox();
await page.mouse.move(box.x + box.width * 0.6, box.y + box.height / 2);
await page.mouse.down();
check(await page.locator('.st-read:not([hidden])').count() === 1, 'holding the line reads a value');
check(/kept|nothing asked/.test(await page.locator('.st-read').first().innerText()), 'read-back shows a % or nothing asked');
await shot('04-line-readback');
await page.mouse.up();

// range switch
await page.click('[data-action="range"][data-d="90"]');
check(/90 days/.test(await page.locator('.st-cons .st-cardhead').innerText()), 'switch to 90 days');

// full year
await page.click('[data-action="year"]');
await page.waitForSelector('.st-months');
check(await page.locator('.st-month').count() === 12, 'twelve months');
check(await page.locator('.tab[aria-current="page"]').getAttribute('href') === '#/stats', 'stats tab stays lit on the year');
await shot('05-year', true);
await noOverflow('full year');
await page.locator('.st-chip').nth(2).click();
await page.waitForFunction(() => /stats\/year\/h_/.test(location.hash));
await page.waitForSelector('.st-months');
check(await page.locator('.st-chip[aria-pressed="true"]').count() === 1, 'filter by one habit');
await shot('06-year-one-habit', true);
await page.locator('.st-mgrid .d.kept').first().click();
check(/kept/.test(await page.locator('#toast').innerText()), 'tapping a day reads it');

// habit page section
await page.goto(base + '?nosw#/habits');
await page.waitForSelector('.habit');
await page.locator('.habit .habit-name').nth(1).click();
await page.waitForSelector('.trio');
check(await page.locator('#detail-ext .st-line').count() === 1, 'habit page has its consistency line');
check(await page.locator('#detail-ext .st-year .d').count() >= 365, 'habit page has its year');
await page.locator('#detail-ext [data-st-range="365"]').click();
check(/past year/.test(await page.locator('#detail-ext .st-cardhead').innerText()), 'habit range switch works');
await page.locator('#detail-ext .st-cons').scrollIntoViewIfNeeded();
await shot('07-habit-page-stats');
await noOverflow('habit page');

// themes: dark + oxblood
await page.evaluate(() => { window.app.store.setSetting('appearance', 'dark'); });
await page.goto(base + '?nosw#/stats');
await page.waitForSelector('.st-week');
await shot('08-stats-dark');
await page.evaluate(() => { window.app.store.setSetting('appearance', 'light'); window.app.store.setSetting('ink', 'oxblood'); });
await page.waitForTimeout(200);
await shot('09-stats-oxblood');

// the share picture draws
const ok = await page.evaluate(async () => {
  const m = await import('./js/features/stats/share.js');
  const c = m.drawCard(window.app.store.state.habits, window.app.store.state.logs, window.app.today());
  return c.width === 1080 && c.toDataURL('image/png').length > 5000 ? c.toDataURL('image/png') : null;
});
check(!!ok, 'share picture draws');
if (ok) { const { writeFile } = await import('node:fs/promises'); await writeFile(`${SHOTS}/10-share-card.png`, Buffer.from(ok.split(',')[1], 'base64')); }

await browser.close();
server.close();
console.log(`\nscreenshots: ${SHOTS}`);
if (errors.length) { console.log('ERRORS:\n' + errors.join('\n')); process.exit(1); }
console.log('all good');
