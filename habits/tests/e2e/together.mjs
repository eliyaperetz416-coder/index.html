// All features together at phone width (390x844): one session that touches every tab and
// every feature on the same data, checks they don't step on each other, survive a reload,
// and show no errors. Screenshots in SHOTS (default /tmp/together-shots).
// Run: node tests/e2e/together.mjs
import { chromium } from 'playwright';
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join } from 'node:path';
import { mkdirSync } from 'node:fs';

const root = new URL('../../', import.meta.url).pathname;
const SHOTS = process.env.SHOTS || '/tmp/together-shots';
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

await page.goto(base + '?nosw');
await page.click('text=fill with an example');
await page.waitForSelector('.habit');

// every tab renders with real data, nothing overflows
const tabs = await page.$$eval('.tabbar a', (as) => as.map((a) => a.getAttribute('href').slice(2)));
check(['habits', 'plan', 'groups', 'stats', 'settings'].every((t) => tabs.includes(t)), 'all five tabs in the bar: ' + tabs.join(', '));
for (const t of tabs) {
  await tab(t);
  check((await page.locator('main, #app').first().innerText()).trim().length > 10, `${t} tab has content`);
  await noOverflow(t);
  await shot(`tab-${t}`);
}

// a routine on a build habit, from its editor
await tab('habits');
const card = () => page.locator('.habit', { hasText: 'read a little' });
await card().locator('.habit-name').click();
await page.waitForSelector('.trio');
await page.click('[data-action="edit"]');
await page.click('.sheet [data-routine-new]');
await page.waitForSelector('#rt-title');
await page.fill('.rt-step >> nth=0 >> .rt-name', 'find the book');
await page.click('.sheet [data-action="save"]:has-text("save routine")');
await page.waitForSelector('.rt-editor-field b');
// and a reminder on the same habit
await page.click('.sheet [data-rem="on"]');
await page.click('.sheet [data-cue="before bed"]');
await page.fill('#rem-time', '21:30');
await page.click('.sheet [data-action="save"]');
await page.waitForTimeout(300);
const h = await page.evaluate(() => app.store.state.habits.find((x) => x.name === 'read a little'));
check(h.ext?.reminders?.on && h.ext.reminders.cue === 'before bed', 'reminder saved next to a routine');
check((await page.evaluate((id) => app.store.state.ext.routines.list.filter((r) => r.habitId === id).length, h.id)) === 1, 'routine linked to the same habit');

// habit page shows every feature's part, once each
await page.waitForSelector('.trio');
check(await page.locator('#detail-ext .st-line').count() === 1, 'habit page: stats line');
check(await page.locator('#detail-ext .st-year').count() === 1, 'habit page: year');
check((await page.locator('body').innerText()).includes('find the book') || await page.locator('[class*="rt-"]').count() > 0, 'habit page: routine block');
await noOverflow('habit page with everything');
await shot('habit-page-top');
await shot('habit-page-full', true);

// card on today shows routine start row and bell line together
await tab('habits');
check(await card().locator('.rt-card-row').count() === 1, 'card: routine start row');
check(/before bed/.test(await card().locator('.rem-line').innerText()), 'card: reminder line');
const quit = page.locator('.habit', { hasText: 'less scrolling' });
check(await quit.locator('.quit-row').count() === 1, 'card: quit habit still has its slip row');
await shot('today-all-features', true);

// run the routine to the end, the habit gets marked, stats sees it
await card().locator('[data-routine-start]').click();
await page.waitForSelector('.rt-run');
await page.click('[data-action="complete"]');
await page.waitForSelector('.rt-done');
console.log('  done page says:', (await page.locator('.rt-done').innerText()).replace(/\s+/g, ' ').slice(0, 160));
await shot('after-routine');
await page.click('[data-action="home"]');
await page.waitForSelector('.habit');
const today = await page.evaluate(() => app.today());
const v = await page.evaluate(([id, d]) => app.store.log(id).values[d], [h.id, today]);
check(!!v, 'finished routine marked the habit for today');

// plan: a task linked to the same habit
await tab('plan');
await page.fill('.plan-add input', 'read 22:00 for 20m');
await page.press('.plan-add input', 'Enter');
await page.waitForTimeout(200);
check((await page.evaluate(() => app.store.state.ext.plan.tasks.length)) === 1, 'plan task added');
await shot('plan-day');

// stats + year
await tab('stats');
await page.waitForSelector('.st-week');
check(await page.locator('.st-habits .opt').count() === await page.evaluate(() => app.store.state.habits.filter((x) => !x.archived).length), 'stats has a row per habit');
await page.click('[data-action="year"]');
await page.waitForSelector('.st-months');
check(await page.locator('.st-month').count() === 12, 'full year opens');
await noOverflow('year');

// a slip on the quit habit
await tab('habits');
await quit.locator('[data-quit-slip]').click();
await page.click('.sheet [data-action="log"]');
check(/slipped today/.test(await quit.locator('.quit-row').innerText()), 'slip logged');

// reload: everything is still there
await page.reload();
await page.waitForSelector('.habit');
const ext = await page.evaluate(() => Object.keys(app.store.state.ext));
check(['plan', 'routines', 'quit', 'reminders'].every((k) => ext.includes(k)), 'all feature data survives reload: ' + ext.join(', '));
check(await card().locator('.rt-card-row').count() === 1 && await card().locator('.rem-line').count() === 1, 'card parts survive reload');

// dark mode on every tab
await page.evaluate(() => { app.store.setSetting('appearance', 'dark'); app.store.setSetting('ink', 'indigo'); });
for (const t of tabs) { await tab(t); await noOverflow(`${t} dark`); await shot(`dark-${t}`); }

// export holds every feature's data
const exported = await page.evaluate(() => JSON.stringify(app.store.state));
check(['routines', 'plan', 'quit', 'reminders'].every((k) => exported.includes(`"${k}"`)), 'backup includes every feature');

await browser.close();
server.close();
console.log(`\nscreenshots: ${SHOTS}`);
if (errors.length) { console.log(`${errors.length} problem(s):\n` + errors.join('\n')); process.exit(1); }
console.log('all good');
