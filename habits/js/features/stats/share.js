// "share your progress": draws a paper card (week %, the year in dots) to a PNG and hands it to the
// share sheet. Falls back to sharing text, then to downloading the picture.
import { APP_NAME } from '../../core/brand.js';
import { weekStats, yearDots, weekInWords, deltaLabel, shareText } from './logic.js';

/** Resolve a CSS colour expression (var(), color-mix()) to something canvas understands. */
function color(expr) {
  const el = document.createElement('i');
  el.style.color = expr;
  el.style.display = 'none';
  document.body.append(el);
  const c = getComputedStyle(el).color;
  el.remove();
  return c;
}

export function drawCard(habits, logs, todayKey) {
  const W = 1080, H = 1350;
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const g = c.getContext('2d');
  const paper = color('var(--paper)'), ink = color('var(--ink)'), soft = color('var(--ink-soft)');
  const faint = color('var(--line)'), part = color('color-mix(in oklab, var(--accent) 45%, var(--paper))');
  const accent = color('var(--accent)');
  const serif = '"Newsreader", "Iowan Old Style", Georgia, serif';
  g.fillStyle = paper; g.fillRect(0, 0, W, H);

  const w = weekStats(habits, logs, todayKey);
  const y = yearDots(habits, logs, Number(todayKey.slice(0, 4)), todayKey);
  const words = weekInWords(habits, logs, todayKey);

  g.fillStyle = soft; g.font = `italic 34px ${serif}`;
  g.fillText(`${APP_NAME} · the record`, 90, 120);
  g.fillStyle = ink; g.font = `700 76px ${serif}`;
  g.fillText(words.headline, 90, 220, W - 180);
  g.font = `700 150px ${serif}`;
  g.fillText(w.now == null ? '—' : `${w.now}%`, 90, 400);
  g.fillStyle = soft; g.font = `italic 38px ${serif}`;
  g.fillText(`kept this week${w.delta != null ? ' · ' + deltaLabel(w.delta) : ''}`, 92, 460);

  // the year in dots
  const cols = 21, gap = 40, r = 14, x0 = 100 + r, y0 = 530;
  y.dots.forEach((d, i) => {
    const cx = x0 + (i % cols) * gap, cy = y0 + Math.floor(i / cols) * gap;
    g.beginPath(); g.arc(cx, cy, d.state === 'future' || d.state === 'none' ? r * 0.45 : r, 0, Math.PI * 2);
    if (d.state === 'kept') { g.fillStyle = accent; g.fill(); }
    else if (d.state === 'part') { g.fillStyle = part; g.fill(); }
    else if (d.state === 'mended') { g.strokeStyle = accent; g.lineWidth = 5; g.stroke(); }
    else if (d.state === 'missed') { g.strokeStyle = faint; g.lineWidth = 4; g.stroke(); }
    else { g.fillStyle = faint; g.fill(); }
  });
  g.fillStyle = soft; g.font = `italic 34px ${serif}`;
  g.fillText(`${y.year} · ${y.showing} days · ${y.strokes} strokes · ${y.ahead} still blank`, 90, H - 70);
  return c;
}

export async function shareProgress(ctx) {
  const { habits, logs } = ctx.store.state;
  const todayKey = ctx.today();
  const text = shareText(APP_NAME, habits, logs, todayKey);
  try {
    const canvas = drawCard(habits, logs, todayKey);
    const blob = await new Promise((res) => canvas.toBlob(res, 'image/png'));
    const file = blob && new File([blob], `${APP_NAME}-progress.png`, { type: 'image/png' });
    if (file && navigator.canShare?.({ files: [file] })) { await navigator.share({ files: [file], text }); return; }
    if (navigator.share) { await navigator.share({ text }); return; }
    if (blob) {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob); a.download = file.name; a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 5000);
      ctx.toast('picture saved.');
      return;
    }
  } catch (e) {
    if (e?.name === 'AbortError') return; // closed the share sheet
  }
  shareWords(ctx, text);
}

export async function shareWords(ctx, text) {
  try {
    if (navigator.share) { await navigator.share({ text }); return; }
    await navigator.clipboard.writeText(text);
    ctx.toast('copied. paste it anywhere.');
  } catch (e) {
    if (e?.name !== 'AbortError') ctx.toast('could not share from here.');
  }
}
