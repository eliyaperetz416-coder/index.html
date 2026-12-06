// Commitment + signature: pure helpers (no DOM), tested in tests/pledge.test.js.
// A pledge lives on the habit: habit.ext.pledge = { text, sig, signedOn }
//   text: "i will read 20 pages after dinner"
//   sig:  an SVG path ("M10 40L12 41...") in a 300 x 100 box, drawn with a finger
//   signedOn: 'YYYY-MM-DD'

export const SIG_W = 300;
export const SIG_H = 100;
const MAX_POINTS = 900;

export function pledgeOf(habit) {
  const p = habit?.ext?.pledge;
  return p && (p.text || p.sig) ? p : null;
}

/** Suggest a commitment line from the habit's own fields. */
export function suggestText(habit, cue = '') {
  const name = (habit?.name || '').trim();
  if (!name) return '';
  const when = cue ? ` ${cue}` : '';
  if (habit.kind === 'quit') return `i will keep away from ${name.replace(/^less /, '')}, one day at a time.`;
  const amount = habit.goal?.type === 'quantity' ? ` (${habit.goal.target} ${habit.goal.unit || ''})`.replace(' )', ')') : '';
  const often = habit.schedule?.type === 'weekly' ? `, ${habit.schedule.times} days a week` : '';
  return `i will ${name}${amount}${when}${often}.`;
}

/** Strokes ([[{x,y}...]...], already in the SIG box) -> compact SVG path. Drops near-duplicate points. */
export function strokesToPath(strokes) {
  let used = 0;
  const parts = [];
  for (const st of strokes || []) {
    if (!st?.length || used >= MAX_POINTS) continue;
    let last = null;
    const pts = [];
    for (const p of st) {
      const x = Math.round(Math.min(SIG_W, Math.max(0, p.x)));
      const y = Math.round(Math.min(SIG_H, Math.max(0, p.y)));
      if (last && Math.abs(last.x - x) + Math.abs(last.y - y) < 2) continue;
      pts.push({ x, y }); last = { x, y };
      if (++used >= MAX_POINTS) break;
    }
    if (pts.length === 1) pts.push({ x: pts[0].x + 1, y: pts[0].y }); // a dot
    parts.push('M' + pts.map((p) => `${p.x} ${p.y}`).join('L'));
  }
  return parts.join('');
}

/** Only accept paths made of our own M/L commands and numbers (it ends up inside an SVG). */
export function safePath(d) {
  return typeof d === 'string' && /^[ML0-9 .\-]*$/.test(d) && d.length < 12000 ? d : '';
}
