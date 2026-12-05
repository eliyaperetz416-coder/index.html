// Renders icons/icon*.svg to PNGs with Playwright. Run: node tests/e2e/make-icons.mjs
import { chromium } from 'playwright';
import { readFileSync, writeFileSync } from 'node:fs';
const dir = new URL('../../icons/', import.meta.url);
const browser = await chromium.launch();
const page = await browser.newPage();
for (const [src, out, size] of [['icon.svg', 'icon-192.png', 192], ['icon.svg', 'icon-512.png', 512], ['icon.svg', 'icon-180.png', 180], ['icon-maskable.svg', 'icon-maskable-512.png', 512]]) {
  const svg = readFileSync(new URL(src, dir), 'utf8');
  await page.setViewportSize({ width: size, height: size });
  await page.setContent(`<style>*{margin:0}svg{display:block;width:${size}px;height:${size}px}</style>${svg}`);
  writeFileSync(new URL(out, dir), await page.screenshot({ omitBackground: true }));
}
await browser.close();
console.log('icons written');
