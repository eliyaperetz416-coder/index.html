// Screenshots of a few spots (intersection with traffic, a turn, the night skyline) for a visual check.
// Usage: npx vite build && node tests/e2e/views.mjs
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import { mkdirSync } from 'node:fs';

const shots = new URL('./shots/', import.meta.url).pathname;
mkdirSync(shots, { recursive: true });
const server = spawn('npx', ['vite', 'preview', '--port', '4320', '--strictPort'], { stdio: 'pipe' });
await new Promise((res) => { server.stdout.on('data', (d) => d.toString().includes('4320') && res()); setTimeout(res, 6000); });
const browser = await chromium.launch({ executablePath: process.env.CHROME || '/opt/pw-browsers/chromium', args: ['--use-gl=angle', '--use-angle=swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 1152, height: 500 } });
page.on('pageerror', (e) => { console.error(e.message); process.exitCode = 1; });
await page.goto('http://localhost:4320/?quality=high');
await page.waitForSelector('.menu .big');
await page.click('[data-act="drive"]');
const spots = [
  ['intersection', 3, 2, 0, 70],
  ['crossroad', 2, 3, 1, 40],
  ['avenue', 4, 4, 2, 90],
];
for (const [name, i, j, d, back] of spots) {
  await page.evaluate(([i, j, d, back]) => {
    const w = window.__game.world;
    const L = w.layout;
    const h = (d * Math.PI) / 2;
    const fx = Math.sin(h), fz = Math.cos(h), rx = -Math.cos(h), rz = Math.sin(h);
    const off = L.cfg.median + L.cfg.laneWidth * 1.5;
    Object.assign(w.car, { x: L.coords[i] - fx * back + rx * off, z: L.coords[j] - fz * back + rz * off, heading: h, vx: fx * 20, vz: fz * 20 });
  }, [i, j, d, back]);
  await page.keyboard.down('KeyW');
  await page.waitForTimeout(1200);
  await page.keyboard.up('KeyW');
  await page.screenshot({ path: `${shots}view-${name}.png` });
  console.log('shot', name);
}
await browser.close();
server.kill();
console.log('views done');
process.exit();
