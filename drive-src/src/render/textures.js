// Every texture is drawn at runtime on a canvas (no image files, no third-party art).

import { CanvasTexture, RepeatWrapping, SRGBColorSpace, LinearMipmapLinearFilter } from 'three';
import { rng } from '../city/layout.js';

function canvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')];
}

function tex(c, { repeat = false, srgb = true } = {}) {
  const t = new CanvasTexture(c);
  if (srgb) t.colorSpace = SRGBColorSpace;
  if (repeat) t.wrapS = t.wrapT = RepeatWrapping;
  t.minFilter = LinearMipmapLinearFilter;
  t.anisotropy = 4;
  return t;
}

export const WINDOW_CELLS = 16; // cells per texture side; one cell = one window (4 m x 3.5 m)

/**
 * Building facades. Returns { map, emissive }: `map` is the dark facade, `emissive` the lit windows.
 * style: 'warm' | 'cool' | 'mixed'
 */
export function windowTextures(seed, style) {
  const size = 512;
  const cell = size / WINDOW_CELLS;
  const [c1, g1] = canvas(size, size);
  const [c2, g2] = canvas(size, size);
  const r = rng(seed);
  g1.fillStyle = '#1a1530';
  g1.fillRect(0, 0, size, size);
  g2.fillStyle = '#000';
  g2.fillRect(0, 0, size, size);
  const palettes = {
    warm: ['#ffd58a', '#ffbf66', '#ffe3b0', '#ff9e5e'],
    cool: ['#bfe6ff', '#e6f4ff', '#9fd0ff', '#d6c8ff'],
    mixed: ['#ffd58a', '#bfe6ff', '#ffc7f0', '#e6f4ff', '#ffb070'],
  }[style];
  const litChance = style === 'cool' ? 0.42 : 0.36;
  for (let y = 0; y < WINDOW_CELLS; y++) {
    // Whole floors are sometimes dark or all lit, like real towers at night.
    const floor = r();
    for (let x = 0; x < WINDOW_CELLS; x++) {
      const px = x * cell;
      const py = y * cell;
      const pad = cell * 0.14;
      g1.fillStyle = '#2c2648';
      g1.fillRect(px + pad, py + pad * 1.4, cell - pad * 2, cell - pad * 2.6);
      let lit = r() < litChance;
      if (floor < 0.12) lit = false;
      if (floor > 0.9) lit = r() < 0.85;
      if (!lit) continue;
      const col = palettes[Math.floor(r() * palettes.length)];
      const b = 0.45 + r() * 0.55;
      g2.globalAlpha = b;
      g2.fillStyle = col;
      g2.fillRect(px + pad, py + pad * 1.4, cell - pad * 2, cell - pad * 2.6);
      g1.globalAlpha = 1;
      g1.fillStyle = col;
      g1.globalAlpha = 0.5;
      g1.fillRect(px + pad, py + pad * 1.4, cell - pad * 2, cell - pad * 2.6);
      g1.globalAlpha = 1;
    }
  }
  g2.globalAlpha = 1;
  return { map: tex(c1, { repeat: true }), emissive: tex(c2, { repeat: true }) };
}

/** Asphalt with a little grain. */
export function asphaltTexture() {
  const [c, g] = canvas(256, 256);
  const r = rng(42);
  g.fillStyle = '#3a3150';
  g.fillRect(0, 0, 256, 256);
  for (let k = 0; k < 5000; k++) {
    const v = Math.floor(40 + r() * 50);
    g.fillStyle = `rgba(${v},${v - 6},${v + 18},0.35)`;
    g.fillRect(r() * 256, r() * 256, 1 + r() * 2, 1 + r() * 2);
  }
  return tex(c, { repeat: true });
}

/** Soft round glow with a thin starburst (street lamp glare in the clip). */
export function glowTexture(star = true) {
  const s = 128;
  const [c, g] = canvas(s, s);
  const grd = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
  grd.addColorStop(0, 'rgba(255,255,255,1)');
  grd.addColorStop(0.12, 'rgba(255,255,255,0.85)');
  grd.addColorStop(0.35, 'rgba(255,255,255,0.22)');
  grd.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grd;
  g.fillRect(0, 0, s, s);
  if (star) {
    g.globalCompositeOperation = 'lighter';
    for (let k = 0; k < 6; k++) {
      g.save();
      g.translate(s / 2, s / 2);
      g.rotate((k * Math.PI) / 6 + 0.2);
      const lg = g.createLinearGradient(-s / 2, 0, s / 2, 0);
      lg.addColorStop(0, 'rgba(255,255,255,0)');
      lg.addColorStop(0.5, 'rgba(255,255,255,0.35)');
      lg.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = lg;
      g.fillRect(-s / 2, -0.8, s, 1.6);
      g.restore();
    }
  }
  return tex(c, { srgb: false });
}

/** Pool of light on the road under a lamp. */
export function lightPoolTexture() {
  const s = 128;
  const [c, g] = canvas(s, s);
  const grd = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
  grd.addColorStop(0, 'rgba(255,255,255,0.75)');
  grd.addColorStop(0.4, 'rgba(255,255,255,0.3)');
  grd.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grd;
  g.fillRect(0, 0, s, s);
  return tex(c, { srgb: false });
}

/** Palm frond (alpha-tested leaf silhouette). */
export function frondTexture() {
  const [c, g] = canvas(256, 64);
  g.clearRect(0, 0, 256, 64);
  g.strokeStyle = '#fff';
  g.lineWidth = 3;
  g.beginPath();
  g.moveTo(4, 32);
  g.quadraticCurveTo(128, 26, 252, 34);
  g.stroke();
  g.fillStyle = '#fff';
  for (let x = 10; x < 250; x += 7) {
    const len = 26 * Math.sin((x / 256) * Math.PI) + 4;
    const y = 32 - (x / 256) * 3;
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x + 14, y - len);
    g.lineTo(x + 5, y);
    g.lineTo(x + 14, y + len);
    g.closePath();
    g.fill();
  }
  return tex(c, { srgb: false });
}

/** Overhead road sign: white text on blue-grey with a border. */
export function signTexture(lines, arrow) {
  const [c, g] = canvas(512, 256);
  g.fillStyle = '#3c5c78';
  g.fillRect(0, 0, 512, 256);
  g.strokeStyle = '#e8f0f6';
  g.lineWidth = 10;
  g.strokeRect(14, 14, 484, 228);
  g.fillStyle = '#f2f6fa';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.font = 'bold 58px system-ui, Arial, sans-serif';
  g.fillText(lines[0], 256, 84);
  g.font = '40px system-ui, Arial, sans-serif';
  if (lines[1]) g.fillText(lines[1], 256, 150);
  if (arrow) {
    g.font = 'bold 54px system-ui, Arial, sans-serif';
    g.fillText(arrow, 256, 205);
  }
  return tex(c);
}

/** Billboard / ad panel: our own made-up ads (OUR DESIGN), no real brands. */
export function billboardTexture(kind) {
  const [c, g] = canvas(512, 256);
  const ads = [
    ['#ff3fb4', '#3a0d6b', 'SUNSET FM', '97.3 · ALL NIGHT'],
    ['#3ff6ff', '#0d2a6b', 'PALM COAST', 'HOTEL · POOL · BAR'],
    ['#ffb03f', '#5b0d3a', 'NIGHT MARKET', 'OPEN TILL 4AM'],
    ['#b46bff', '#140d4a', 'ORBIT', 'ARCADE LOUNGE'],
  ];
  const [a, b, t1, t2] = ads[kind % ads.length];
  const grd = g.createLinearGradient(0, 0, 512, 256);
  grd.addColorStop(0, b);
  grd.addColorStop(1, a);
  g.fillStyle = grd;
  g.fillRect(0, 0, 512, 256);
  g.fillStyle = 'rgba(255,255,255,0.12)';
  for (let k = 0; k < 6; k++) g.fillRect(0, 30 + k * 40, 512, 8);
  g.fillStyle = '#fff';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.font = 'bold 76px system-ui, Arial, sans-serif';
  g.fillText(t1, 256, 108);
  g.font = 'bold 34px system-ui, Arial, sans-serif';
  g.fillText(t2, 256, 182);
  return tex(c);
}

/** LED tail-light strip: rows of small orange-red dots (as on the car in the clip). */
export function ledTexture() {
  const [c, g] = canvas(512, 32);
  g.fillStyle = '#2a0500';
  g.fillRect(0, 0, 512, 32);
  for (let x = 6; x < 512; x += 12) {
    if (x > 210 && x < 302) continue; // gap in the middle (plate)
    const grd = g.createRadialGradient(x, 16, 0, x, 16, 7);
    grd.addColorStop(0, '#fff2c0');
    grd.addColorStop(0.4, '#ff7a1a');
    grd.addColorStop(1, 'rgba(255,40,0,0.25)');
    g.fillStyle = grd;
    g.fillRect(x - 7, 4, 14, 24);
  }
  return tex(c);
}

/** Sky: deep blue at the top to violet-pink at the horizon, with a few stars. */
export function skyTexture() {
  const [c, g] = canvas(64, 512);
  const grd = g.createLinearGradient(0, 0, 0, 512);
  grd.addColorStop(0, '#05062a');
  grd.addColorStop(0.45, '#1c1260');
  grd.addColorStop(0.75, '#5a2a9a');
  grd.addColorStop(0.9, '#9a4ab8');
  grd.addColorStop(1, '#b05ab8');
  g.fillStyle = grd;
  g.fillRect(0, 0, 64, 512);
  return tex(c);
}
