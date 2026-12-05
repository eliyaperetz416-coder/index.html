// Plan tab at phone width (390x844): add tasks in one line, link a habit, week + month views, past days.
// Run: node tests/e2e/plan-phone.mjs   (SHOTS=/some/dir for screenshots, default /tmp/plan-shots)
import { chromium } from 'playwright';
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join } from 'node:path';
import { mkdirSync } from 'node:fs';

const root = new URL('../../', import.meta.url).pathname;
const SHOTS = process.env.SHOTS || '/tmp/plan-shots';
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
const shot = async (name) => { await page.waitForTimeout(400); return page.screenshot({ path: `${SHOTS}/${String(++n).padStart(2, '0')}-${name}.png` }); };
const check = (cond, msg) => { if (!cond) { errors.push('CHECK FAILED: ' + msg); console.log('✗', msg); } else console.log('✓', msg); };
const tasks = () => page.evaluate(() => window.app.store.state.ext.plan?.tasks || []);

await page.goto(base + '?nosw');
await page.evaluate(() => window.app.store.seedSample());
await page.click('.tab[href="#/plan"]');
await page.waitForSelector('#plan-screen .tl');
check(await page.locator('.tl-hour').count() === 24, '24 hour rows');
await shot('day-empty');

// one-line add
const add = async (line) => { await page.fill('.plan-add input', line); await page.press('.plan-add input', 'Enter'); await page.waitForTimeout(80); };
await add('run 7am 45m');
await add('deep work 9-11');
await add('call mom at 9:30');
await add('buy stamps');
await add('read 21:00 for 30m');
let t = await tasks();
check(t.length === 5, 'five tasks added by typing');
check(t.find((x) => x.title === 'deep work')?.duration === 120, 'range 9-11 = 2 hours');
check(await page.locator('.tl-task').count() === 4, 'four timed blocks on the timeline');
check(await page.locator('.p-loose .p-row').count() === 1, 'one anytime task');
const cols = await page.evaluate(() => [...document.querySelectorAll('.tl-task')].map((e) => e.style.getPropertyValue('--cols')));
check(cols.filter((c) => c === '2').length === 2, 'overlapping tasks sit side by side');

// link a habit through the edit sheet
await page.locator('.tl-task .tl-body', { hasText: 'read' }).click();
await page.waitForSelector('.sheet #p-habit');
const readId = await page.evaluate(() => window.app.store.state.habits.find((x) => x.name === 'read a little').id);
await page.selectOption('#p-habit', readId);
await shot('edit-sheet');
await page.click('.sheet [data-p="save"]');
t = await tasks();
check(t.find((x) => x.title === 'read').habitId === readId, 'task linked to a habit');

// finishing the linked task logs the habit for today
const today = await page.evaluate(() => window.app.today());
await page.evaluate(([id, d]) => window.app.store.setValue(id, d, 0), [readId, today]);
await page.locator('.tl-task', { hasText: 'read' }).locator('.p-check').click();
let v = await page.evaluate(([id, d]) => window.app.store.log(id).values[d], [readId, today]);
check(v === 20, 'finishing linked task logs the habit (20 pages)');
await page.locator('.tl-task', { hasText: 'read' }).locator('.p-check').click();
v = await page.evaluate(([id, d]) => window.app.store.log(id).values[d], [readId, today]);
check(!v, 'un-finishing undoes the habit log');
await page.locator('.tl-task', { hasText: 'run' }).locator('.p-check').click();
check((await tasks()).find((x) => x.title === 'run').done, 'plain task finished');

// tap an empty hour to add
await page.evaluate(() => window.scrollTo(0, 0));
await page.locator('.tl-hour[data-min="840"]').click();
await page.fill('#p-title', 'groceries');
await page.click('.sheet [data-p="save"]');
check((await tasks()).find((x) => x.title === 'groceries')?.start === 840, 'tap on 14:00 adds a task at 14:00');
await page.evaluate(() => window.scrollTo(0, 0));
await shot('day-top');
await page.evaluate(() => { const r = document.querySelector('.tl').getBoundingClientRect(); window.scrollTo(0, r.top + scrollY + 6.5 * 60 - 120); });
await shot('day-morning');

// past day: browse back, add something there
await page.click('[data-action="prev"]');
check(await page.locator('.tl-past').evaluate((e) => parseFloat(e.style.height)) >= 24 * 60 - 1, 'yesterday is fully shaded');
await add('yesterday thing 10am');
await page.click('[data-action="prev"]');
await add('older thing');
await page.evaluate(() => window.scrollTo(0, 0));
await shot('past-day');
await page.click('[data-action="today"]');
check(await page.locator('.tl-now').count() === 1, 'back to today shows the now line');

// week
await page.click('[data-action="mode"][data-m="week"]');
check(await page.locator('.p-wday').count() === 7, 'week view has 7 days');
await shot('week');
await page.locator('.p-wday.today').click();
check(await page.locator('#plan-screen .tl').count() === 1, 'tapping a day in the week opens it');

// month via the title
await page.click('[data-action="title"]');
check(await page.locator('.p-mday').count() >= 28, 'month grid shown by tapping the date');
check(await page.locator('.p-mday.today .dots i').count() >= 5, 'today shows task marks');
await shot('month');
await page.click('[data-action="prev"]');
await shot('month-prev');
await page.click('[data-action="today"]');

// themes
await page.evaluate(() => { window.app.store.setSetting('appearance', 'dark'); window.app.store.setSetting('ink', 'indigo'); });
await page.click('[data-action="mode"][data-m="day"]');
await shot('day-dark');
await page.click('[data-action="mode"][data-m="month"]');
await shot('month-dark');
await page.evaluate(() => { window.app.store.setSetting('appearance', 'light'); window.app.store.setSetting('ink', 'oxblood'); });
await page.click('[data-action="mode"][data-m="week"]');
await shot('week-oxblood');

// survives reload; no sideways scroll
await page.reload();
await page.waitForSelector('#plan-screen');
check((await tasks()).length === 8, 'tasks survive reload');
for (const m of ['day', 'week', 'month']) {
  await page.click(`[data-action="mode"][data-m="${m}"]`);
  check(!(await page.evaluate(() => document.documentElement.scrollWidth > innerWidth)), `no sideways scrolling in ${m} view`);
}
// delete
await page.click('[data-action="mode"][data-m="day"]');
await page.locator('.p-row-body', { hasText: 'buy stamps' }).click();
await page.click('.sheet [data-p="delete"]');
check(!(await tasks()).some((x) => x.title === 'buy stamps'), 'task deleted');

await browser.close();
server.close();
console.log(`\nscreenshots: ${SHOTS}`);
if (errors.length) { console.log('ERRORS:\n' + errors.join('\n')); process.exit(1); }
console.log('all good');
