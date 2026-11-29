// Browser smoke test: builds nothing, runs against `vite preview` (or URL env) and checks that
// the menu shows, a drive starts, the car moves, the GPS card fills in, no errors are thrown.
// Screenshots go to tests/e2e/shots/.
// Usage: npx vite build && node tests/e2e/smoke.mjs   (or URL=http://... node tests/e2e/smoke.mjs)

import { chromium, devices } from 'playwright';
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';

const shots = new URL('./shots/', import.meta.url).pathname;
mkdirSync(shots, { recursive: true });

let server;
let url = process.env.URL;
if (!url) {
  server = spawn('npx', ['vite', 'preview', '--port', '4319', '--strictPort'], { stdio: 'pipe' });
  url = 'http://localhost:4319/';
  await new Promise((res) => {
    server.stdout.on('data', (d) => d.toString().includes('4319') && res());
    setTimeout(res, 6000);
  });
}

const fail = (msg) => {
  console.error('FAIL:', msg);
  process.exitCode = 1;
};

const browser = await chromium.launch({ executablePath: process.env.CHROME || '/opt/pw-browsers/chromium', args: ['--use-gl=angle', '--use-angle=swiftshader', '--ignore-gpu-blocklist'] });
const errors = [];

async function run(name, ctxOpts, q) {
  const ctx = await browser.newContext(ctxOpts);
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(`${name}: ${e.message}`));
  page.on('console', (m) => m.type() === 'error' && errors.push(`${name}: ${m.text()}`));
  await page.goto(`${url}?quality=${q}${ctxOpts.hasTouch ? '' : ''}`);
  await page.waitForSelector('.menu .big', { timeout: 30000 });
  await page.waitForTimeout(1500);
  await page.screenshot({ path: `${shots}${name}-menu.png` });
  await page.click('[data-act="drive"]');
  await page.waitForTimeout(300);
  if ((await page.evaluate(() => window.__game.mode)) !== 'drive') fail(`${name}: drive did not start`);
  const start = await page.evaluate(() => ({ x: window.__game.world.car.x, z: window.__game.world.car.z }));
  if (ctxOpts.hasTouch) {
    const gas = await page.locator('.pedal.gas').boundingBox();
    await page.dispatchEvent('.pedal.gas', 'pointerdown', { pointerId: 7 });
    await page.waitForTimeout(4000);
    await page.dispatchEvent('.pedal.gas', 'pointerup', { pointerId: 7 });
    if (!gas) fail(`${name}: no gas button`);
  } else {
    await page.keyboard.down('KeyW');
    await page.waitForTimeout(4000);
  }
  await page.screenshot({ path: `${shots}${name}-drive.png` });
  if (!ctxOpts.hasTouch) await page.keyboard.up('KeyW');
  const end = await page.evaluate(() => ({ x: window.__game.world.car.x, z: window.__game.world.car.z, t: window.__game.world.time, nav: document.querySelector('.nav-text b').textContent }));
  const moved = Math.hypot(end.x - start.x, end.z - start.z);
  // The headless software renderer is slow, so judge by simulated time, not wall time.
  console.log(`${name}: moved ${moved.toFixed(1)} m in ${end.t.toFixed(1)} s of game time, GPS says "${end.nav}"`);
  if (moved < end.t * 2) fail(`${name}: car did not move`);
  if (!end.nav) fail(`${name}: GPS card empty`);
  await page.keyboard.press('Escape');
  await page.waitForTimeout(200);
  if ((await page.evaluate(() => window.__game.mode)) !== 'paused' && !ctxOpts.hasTouch) fail(`${name}: pause did not open`);
  await ctx.close();
}

await run('desktop', { viewport: { width: 1280, height: 720 } }, process.env.Q || 'high');
await run('phone', { ...devices['iPhone 13 landscape'] }, 'medium');

await browser.close();
server?.kill();
if (errors.length) {
  for (const e of errors) console.error(e);
  fail(`${errors.length} page errors`);
}
if (!process.exitCode) console.log('e2e ok');
process.exit();
