// Phone-width check for quit habits, reminders and themes (390x844). Saves screenshots.
// Run: node tests/e2e/quit-reminders.mjs   (SHOTS=/some/dir to choose where screenshots go)
import { chromium } from 'playwright';
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join } from 'node:path';
import { mkdirSync } from 'node:fs';

const root = new URL('../../', import.meta.url).pathname;
const SHOTS = process.env.SHOTS || '/tmp/quit-shots';
mkdirSync(SHOTS, { recursive: true });
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
const server = http.createServer(async (req, res) => {
  const p = join(root, decodeURIComponent(new URL(req.url, 'http://x').pathname).replace(/\/$/, '/index.html'));
  try { res.writeHead(200, { 'content-type': types[extname(p)] || 'application/octet-stream' }); res.end(await readFile(p)); }
  catch { res.writeHead(404); res.end(); }
}).listen(0);
const base = `http://localhost:${server.address().port}/`;

const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
const page = await context.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => { if (m.type() === 'error' && !/fonts\.g/.test(m.text())) errors.push(m.text()); });
let n = 0;
const shot = async (name, opts = {}) => { await page.waitForTimeout(450); return page.screenshot({ path: `${SHOTS}/${String(++n).padStart(2, '0')}-${name}.png`, ...opts }); };
const check = (cond, msg) => { if (!cond) { errors.push('CHECK FAILED: ' + msg); console.log('✗', msg); } else console.log('✓', msg); };
const quitCard = () => page.locator('.habit', { hasText: 'less scrolling' });

await page.goto(base + '?nosw');
await page.click('text=fill with an example');
await page.waitForSelector('.habit');

// ---- quit
check(await quitCard().locator('.quit-row').count() === 1, 'quit card has the slip row');
check(await page.locator('.habit', { hasText: 'read a little' }).locator('.quit-row').count() === 0, 'build card has no slip row');
check(/40 days clean/.test(await quitCard().locator('.quit-row').innerText()), 'days clean counted from the start');
await quitCard().scrollIntoViewIfNeeded();
await shot('quit-card');
await quitCard().locator('[data-quit-slip]').click();
await page.fill('#slip-note', 'long day');
await shot('slip-sheet');
await page.click('.sheet [data-action="log"]');
check(/slipped today/.test(await quitCard().locator('.quit-row').innerText()), 'card says slipped today');
check(await quitCard().locator('.check.done').count() === 0, 'slip day is not marked clean');
await quitCard().locator('.habit-name').click();
await page.waitForSelector('.quit-since');
check(await page.locator('.quit-slip').count() === 1, 'slip listed on the habit page');
check(/long day/.test(await page.locator('.quit-list').innerText()), 'slip note shown');
check(/^40$/.test((await page.locator('.trio').nth(1).locator('.num').first().innerText()).trim()), 'longest clean = 40');
await page.locator('.quit-since').scrollIntoViewIfNeeded();
await shot('quit-page');
await page.click('[data-quit-undo]');
check(await page.locator('.quit-slip').count() === 0, 'slip can be removed');

// ---- reminder on a habit, with a cue
await page.click('[data-action="edit"]');
await page.click('[data-rem="on"]');
await page.click('[data-cue="before bed"]');
const now = new Date();
const hm = (d) => `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
const past = new Date(now.getTime() - 60_000);
await page.fill('#rem-time', hm(past));
await page.locator('[data-section="reminders"]').scrollIntoViewIfNeeded();
await shot('editor-reminder');
await page.click('.sheet [data-action="save"]');
const saved = await page.evaluate(() => app.store.state.habits.find((h) => h.name === 'less scrolling').ext.reminders);
check(saved.on && saved.cue === 'before bed' && saved.time, 'reminder saved on the habit');
await page.click('.tabbar a[href="#/habits"]');
await page.waitForSelector('.habit');
check(/before bed/.test(await quitCard().locator('.rem-line').innerText()), 'bell line on the card');

// it rings (as a toast when notifications aren't allowed) once its time has passed
await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
await page.waitForTimeout(300);
check(/before bed, stay clear: less scrolling/.test(await page.locator('#toast').innerText()), 'due reminder rings with its cue');
const fired = await page.evaluate(() => app.store.state.ext.reminders.fired);
check(Object.keys(fired).some((k) => k.startsWith('habit:')), 'marked as fired so it rings once');

// ---- settings
await page.click('.tabbar a[href="#/settings"]');
await page.click('a[href="#/settings/reminders"]');
await page.click('[data-rem-toggle="nudge"]');
check(await page.locator('[data-rem-time="nudge"]').count() === 1, 'nudge switch shows its time');
await page.locator('.rem-card').scrollIntoViewIfNeeded();
await shot('settings-reminders');
const [dl] = await Promise.all([page.waitForEvent('download'), page.click('[data-rem-ics]')]);
const ics = await (await dl.createReadStream()).toArray().then((c) => Buffer.concat(c).toString());
check(/BEGIN:VEVENT/.test(ics) && /before bed/.test(ics), 'calendar file downloads with the reminder');

// ---- themes: today in every ink and paper
const combos = [
  ['light', 'ink', 'cream', 'hex'], ['light', 'sepia', 'parchment', 'lined'], ['light', 'indigo', 'slate', 'hex'],
  ['light', 'oxblood', 'sage', 'plain'], ['light', 'ink', 'charcoal', 'hex'], ['dark', 'indigo', 'cream', 'hex'],
  ['dark', 'oxblood', 'parchment', 'lined'], ['dark', 'sepia', 'sage', 'plain'],
];
await page.click('.tabbar a[href="#/habits"]');
for (const [appearance, ink, paper, texture] of combos) {
  await page.evaluate((s) => { for (const [k, v] of Object.entries(s)) app.store.setSetting(k, v); }, { appearance, ink, paper, texture });
  await page.evaluate(() => scrollTo(0, 0));
  await shot(`theme-${appearance}-${ink}-${paper}-${texture}`);
}
await page.click('.tabbar a[href="#/settings"]');
await shot('settings-dark');

console.log(errors.length ? `\n${errors.length} problem(s):\n${errors.join('\n')}` : '\nall good');
await browser.close();
server.close();
process.exit(errors.length ? 1 : 0);
