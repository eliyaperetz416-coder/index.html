// Routines at phone width (390x844): build a routine from the habit editor, run it with a fake clock,
// check timer, stopwatch, pause, skip, finish, habit marking. Screenshots in SHOTS (default /tmp/routine-shots).
// Run: node tests/e2e/routines.mjs
import { chromium } from 'playwright';
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join } from 'node:path';
import { mkdirSync } from 'node:fs';

const root = new URL('../../', import.meta.url).pathname;
const SHOTS = process.env.SHOTS || '/tmp/routine-shots';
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
await page.clock.install();
let n = 0;
const shot = async (name) => { await page.clock.runFor(450); await page.waitForTimeout(100); return page.screenshot({ path: `${SHOTS}/${String(++n).padStart(2, '0')}-${name}.png` }); };
const check = (cond, msg) => { if (!cond) { errors.push('CHECK FAILED: ' + msg); console.log('✗', msg); } else console.log('✓', msg); };
const text = (sel) => page.locator(sel).first().innerText();
const flip = async () => (await page.locator('.flip .flip-half.top:not(.flap)').allInnerTexts()).join(':');

await page.goto(base + '?nosw');
await page.waitForSelector('.empty');

// 1) new habit with a routine, from the habit editor
await page.click('text=make your first mark');
await page.fill('#e-name', 'morning');
await page.click('[data-routine-new]');
await page.waitForSelector('#rt-title');
check(await page.inputValue('#rt-title') === 'morning', 'routine takes the habit name');
await page.fill('.rt-step >> nth=0 >> .rt-name', 'put the kettle on');
await page.fill('.rt-step >> nth=0 >> .rt-min', '1');
await page.fill('.rt-step >> nth=0 >> .rt-sec', '0');
await page.click('.rt-add');
await page.fill('.rt-step >> nth=1 >> .rt-name', 'stretch');
await page.click('.rt-step >> nth=1 >> [data-action="mode"][data-v="stopwatch"]');
await page.click('.rt-add');
await page.fill('.rt-step >> nth=2 >> .rt-name', 'write three lines');
await page.click('.rt-step >> nth=2 >> [data-action="mode"][data-v="plain"]');
await shot('routine-editor');
await page.click('.sheet [data-action="save"]:has-text("save routine")');
await page.waitForSelector('.rt-editor-field b');
check((await text('.rt-editor-field')).includes('3 steps'), 'habit editor shows the routine');
await shot('habit-editor-with-routine');
await page.click('.sheet [data-action="save"]');
check(await page.locator('.rt-card-row').count() === 1, 'start row on the habit card');
await shot('today-with-routine');

// 2) run it
await page.click('[data-routine-start]');
await page.waitForSelector('.rt-run');
check(await page.locator('.tabbar').isHidden(), 'tab bar hidden while running');
check((await text('.rt-run .eyebrow')) === 'step 1 of 3', 'step 1 of 3');
await page.clock.runFor(5_000);
check(await flip() === '00:55', 'timer counts down to 00:55 after 5 s (got ' + await flip() + ')');
check((await text('.rt-under')) === '1 min set', 'shows "1 min set"');
await shot('step-timer');
// pause for 20 s
await page.click('.rt-clock');
await page.clock.runFor(20_000);
check(await flip() === '00:55', 'paused clock holds');
check((await text('.rt-under')).startsWith('paused'), 'paused label');
await shot('step-paused');
await page.click('.rt-clock');
await page.clock.runFor(60_000);
check(await flip() === '00:00', 'timer stops at 00:00');
check((await text('.rt-under')).startsWith("time's up"), "time's up label");
await shot('step-times-up');
// survives a reload mid-step
await page.reload();
await page.waitForSelector('.rt-run');
check((await text('.rt-run .eyebrow')) === 'step 1 of 3', 'run survives a reload');
await page.click('[data-action="complete"]');
check((await text('.rt-run .eyebrow')) === 'step 2 of 3', 'complete step moves on');
await page.clock.runFor(12_000);
check(await flip() === '00:12', 'stopwatch counts up (got ' + await flip() + ')');
await shot('step-stopwatch');
await page.click('[data-action="skip"]');
check((await text('.rt-run .eyebrow')) === 'step 3 of 3', 'skip moves on');
check(await page.locator('.rt-clock').count() === 0, 'no clock on a plain step');
check((await text('[data-action="complete"]')) === 'complete routine', 'last step says complete routine');
await shot('step-plain');
await page.click('[data-action="complete"]');
await page.waitForSelector('.rt-done');
check((await text('.rt-done .eyebrow')) === 'routine done', 'done page');
check((await text('.rt-marked')).includes('marked'), 'habit marked message');
await shot('done');
await page.click('[data-action="home"]');
await page.waitForSelector('.habit .check');
check(await page.locator('.check.done').count() === 1, 'habit is marked done on the today page');
check(await page.locator('.tabbar').isVisible(), 'tab bar back');

// 3) habit page section + settings list
await page.click('.habit .habit-name');
await page.evaluate(() => window.scrollTo(0, 99999));
check((await text('#detail-ext')).includes('put the kettle on'), 'routine block on the habit page');
await shot('habit-page-routine');
await page.click('.tab[href="#/settings"]');
await page.click('a[href="#/settings/routines"]');
await page.click('text=new routine');
await page.fill('#rt-title', 'evening');
await page.fill('.rt-step >> nth=0 >> .rt-name', 'lights low');
await page.click('.sheet [data-action="save"]:has-text("save routine")');
check(await page.locator('.optlist a.opt[href^="#/routine/"]').count() === 2, 'settings lists both routines');
await page.evaluate(() => window.scrollTo(0, 99999));
await shot('settings-routines');

// 4) finish early: not marked, history says ended early
await page.click('a.opt:has-text("evening")');
await page.waitForSelector('.rt-intro');
await shot('intro');
await page.click('[data-action="begin"]');
await page.click('[data-action="finish"]');
check((await text('.rt-done .eyebrow')) === 'ended early', 'finish early');

// dark + oxblood look
await page.evaluate(() => { window.app.store.setSetting('appearance', 'dark'); window.app.store.setSetting('ink', 'oxblood'); });
await page.click('[data-action="again"]');
await page.click('[data-action="begin"]');
await page.clock.runFor(3_000);
await shot('dark-stopwatch-or-plain');
await page.goto(base + '?nosw#/habits');
await page.click('[data-routine-start]').catch(() => {});
await page.waitForSelector('.rt-intro, .rt-run');
await shot('dark-other-running');

const overflow = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth);
check(!overflow, 'no sideways scrolling at 390px');

await browser.close();
server.close();
console.log(`\nscreenshots: ${SHOTS}`);
if (errors.length) { console.log('ERRORS:\n' + errors.join('\n')); process.exit(1); }
console.log('all good');
