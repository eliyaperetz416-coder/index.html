// Hand-drawn-feel line icons (24x24, stroke = currentColor) and the tally-mark drawing.

const P = {
  // tabs
  habits: '<rect x="4" y="4" width="16" height="16" rx="3"/><path d="M8 12.5l2.5 2.5L16 9"/>',
  plan: '<path d="M4 6h3M10 6h10M4 12h3M10 12h10M4 18h3M10 18h10"/>',
  groups: '<circle cx="8" cy="9" r="3"/><circle cx="16.5" cy="9.5" r="2.5"/><path d="M3 19c.6-3 2.6-4.5 5-4.5s4.4 1.5 5 4.5M14 15c2.6-.4 5.2.8 6 4"/>',
  stats: '<path d="M5 20V11M10 20V6M15 20v-7M20 20V9"/>',
  settings: '<circle cx="12" cy="12" r="3"/><path d="M12 3v2.5M12 18.5V21M3 12h2.5M18.5 12H21M5.6 5.6l1.8 1.8M16.6 16.6l1.8 1.8M5.6 18.4l1.8-1.8M16.6 7.4l1.8-1.8"/>',
  // actions
  plus: '<path d="M12 5v14M5 12h14"/>',
  check: '<path d="M5.5 12.5l4 4L18.5 7.5"/>',
  back: '<path d="M14.5 5.5L8 12l6.5 6.5"/>',
  close: '<path d="M6 6l12 12M18 6L6 18"/>',
  up: '<path d="M6 14l6-6 6 6"/>',
  down: '<path d="M6 10l6 6 6-6"/>',
  minus: '<path d="M5 12h14"/>',
  share: '<path d="M12 4v11M8 8l4-4 4 4M6 13v6h12v-6"/>',
  mend: '<path d="M4 12c3-5 5 5 8 0s5 5 8 0"/><path d="M7 7l1.5 1.5M16.5 15.5L18 17"/>',
  // habit icons
  pen: '<path d="M15 4.5l4.5 4.5L9 19.5H4.5V15z"/><path d="M13 6.5l4.5 4.5"/>',
  book: '<path d="M12 6.5C10 5 7 4.5 4 5v13c3-.5 6 0 8 1.5 2-1.5 5-2 8-1.5V5c-3-.5-6 0-8 1.5z"/><path d="M12 6.5v13"/>',
  run: '<circle cx="14" cy="4.8" r="1.8"/><path d="M6 12l3-3.5h4l2.5 3.5 3 1M11 8.5l-1.5 5 3.5 2.5-1.5 5M9.5 13.5L6.5 20"/>',
  leaf: '<path d="M5 19c0-8 5-13 14-14 0 9-5 14-13 14z"/><path d="M5 19c3-4 6-6.5 9.5-8.5"/>',
  phone: '<rect x="7" y="3" width="10" height="18" rx="2.5"/><path d="M4 4l16 16"/>',
  drop: '<path d="M12 3.5c3 4 6 7.2 6 10.5a6 6 0 0 1-12 0c0-3.3 3-6.5 6-10.5z"/>',
  moon: '<path d="M19 14.5A7.5 7.5 0 0 1 9.5 5a7.5 7.5 0 1 0 9.5 9.5z"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4"/>',
  heart: '<path d="M12 19.5s-7.5-4.6-7.5-10A4 4 0 0 1 12 7.3a4 4 0 0 1 7.5 2.2c0 5.4-7.5 10-7.5 10z"/>',
  cup: '<path d="M5 8h11v5a5 5 0 0 1-5 5h-1a5 5 0 0 1-5-5zM16 9.5h1.5a2.5 2.5 0 0 1 0 5H16M8 3.5v2M11 3.5v2"/>',
  weight: '<path d="M3 12h18M6 8v8M18 8v8M3.5 10v4M20.5 10v4"/>',
  music: '<path d="M9 17V6l10-2v11"/><circle cx="6.5" cy="17" r="2.5"/><circle cx="16.5" cy="15" r="2.5"/>',
  bed: '<path d="M3 18V7M3 14h18v4M21 14v-2a3 3 0 0 0-3-3h-7v5"/><circle cx="7" cy="11" r="1.6"/>',
  brush: '<path d="M20 4l-8.5 8.5M10 12c-3 0-4 2-4 4s-1 3-2.5 3.5C9 21 12 18 12 14z"/>',
  money: '<rect x="3" y="6.5" width="18" height="11" rx="2"/><circle cx="12" cy="12" r="2.5"/>',
  apple: '<path d="M12 7.5c-2-1.5-7-1.5-7 4 0 4 2.5 8 4.5 8 1 0 1.5-.5 2.5-.5s1.5.5 2.5.5c2 0 4.5-4 4.5-8 0-5.5-5-5.5-7-4z"/><path d="M12 7.5c0-2 1-3.5 3-4"/>',
  code: '<path d="M8.5 7.5L4 12l4.5 4.5M15.5 7.5L20 12l-4.5 4.5"/>',
  smoke: '<path d="M3 15h14v3H3zM19 15v3M21 15v3M18 12c0-2 2-2 2-4M21 12c0-2-1-3 0-5"/>',
};

export const HABIT_ICONS = ['pen', 'book', 'run', 'leaf', 'phone', 'drop', 'moon', 'sun', 'heart', 'cup', 'weight', 'music', 'bed', 'brush', 'money', 'apple', 'code', 'smoke'];

export function icon(name, cls = '') {
  return `<svg class="ico ${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${P[name] || P.pen}</svg>`;
}

/**
 * Tally marks for `n`: groups of four strokes crossed by a fifth.
 * `max` caps how many strokes are drawn (the card shows the latest few).
 */
export function tally(n, { max = Infinity, cls = '', faint = 0 } = {}) {
  const count = Math.min(n, max);
  const groups = Math.floor(count / 5);
  const rest = count % 5;
  const gw = 22; // group width
  let x = 0;
  let out = '';
  const jitter = (i) => ((i * 37) % 7) / 10 - 0.3; // small hand-made wobble
  for (let g = 0; g < groups; g++) {
    for (let i = 0; i < 4; i++) {
      const sx = x + 2 + i * 4.2;
      out += `<path d="M${sx + jitter(g + i)} 3.5 L${sx - jitter(i)} 20.5"/>`;
    }
    out += `<path d="M${x - 0.5} 16 L${x + 17.5} 7.5"/>`;
    x += gw;
  }
  for (let i = 0; i < rest; i++) {
    const sx = x + 2 + i * 4.2;
    out += `<path d="M${sx + jitter(i)} 3.5 L${sx - jitter(i + 1)} 20.5"/>`;
  }
  for (let i = 0; i < faint; i++) {
    const sx = x + 2 + (rest + i) * 4.2;
    out += `<path class="faint" d="M${sx} 3.5 L${sx} 20.5"/>`;
  }
  const w = Math.max(x + (rest + faint) * 4.2 + 2, 4);
  return `<svg class="tally ${cls}" viewBox="-1 0 ${w + 1} 24" width="${w + 1}" height="24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true">${out}</svg>`;
}

/** The app mark: an ink square with four strokes and a cross stroke. */
export function logoMark(size = 26) {
  return `<svg class="logo-mark" width="${size}" height="${size}" viewBox="0 0 32 32" aria-hidden="true">
    <rect x="1" y="1" width="30" height="30" rx="8" fill="currentColor"/>
    <g stroke="var(--paper)" stroke-width="2.4" stroke-linecap="round">
      <path d="M9 9v14M13.5 9v14M18 9v14M22.5 9v14"/><path d="M6.5 20L25.5 12"/>
    </g></svg>`;
}
