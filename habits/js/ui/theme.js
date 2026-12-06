// Applies settings (appearance, ink, paper, texture) to <html> as data attributes.
// All colours live in css/tokens.css; JS only flips attributes.

export const INKS = [
  { id: 'ink', label: 'ink', swatch: '#23211e' },
  { id: 'sepia', label: 'sepia', swatch: '#5b3a24' },
  { id: 'indigo', label: 'indigo', swatch: '#2a3266' },
  { id: 'oxblood', label: 'oxblood', swatch: '#5e1b20' },
];
export const PAPERS = [
  { id: 'cream', label: 'cream', swatch: '#f4f0e7' },
  { id: 'parchment', label: 'parchment', swatch: '#efe2c6' },
  { id: 'slate', label: 'slate', swatch: '#dcdfe3' },
  { id: 'sage', label: 'sage', swatch: '#dbe2d4' },
  { id: 'charcoal', label: 'charcoal', swatch: '#2e2e30' },
];
export const TEXTURES = [
  { id: 'plain', label: 'plain', hint: 'nothing behind the writing' },
  { id: 'hex', label: 'hex grid', hint: 'a quiet field of hexagons' },
  { id: 'lined', label: 'lined page', hint: 'ruled like a notebook' },
  { id: 'dots', label: 'dot grid', hint: 'a dot every few millimetres' },
];
export const APPEARANCES = [
  { id: 'light', label: 'light', hint: 'the paper stays light, day or night' },
  { id: 'dark', label: 'dark', hint: 'the page turns down after dark' },
  { id: 'system', label: 'system', hint: "follows your phone's setting" },
];

const mq = typeof matchMedia !== 'undefined' ? matchMedia('(prefers-color-scheme: dark)') : null;

export function applyTheme(settings) {
  const root = document.documentElement;
  const dark = settings.appearance === 'dark' || (settings.appearance === 'system' && mq?.matches) || settings.paper === 'charcoal';
  root.dataset.mode = dark ? 'dark' : 'light';
  root.dataset.ink = settings.ink;
  root.dataset.paper = settings.paper;
  root.dataset.texture = settings.texture;
  const bg = getComputedStyle(root).getPropertyValue('--paper').trim();
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', bg || '#f4f0e7');
}

export function watchSystemTheme(getSettings) {
  mq?.addEventListener?.('change', () => applyTheme(getSettings()));
}
