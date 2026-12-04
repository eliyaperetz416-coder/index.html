// Quantity pickers in the item sheet (eliya, 2026-12-04): a minus/plus counter for units and
// a weight wheel in steps of 50 grams, so adding an item needs no keyboard.
// Pure helpers; the sheet keeps the quantity as plain text, as items always stored it.

export const WEIGHT_STEP = 50;
export const WEIGHT_MAX = 5000;
export const COUNT_MAX = 99;

export function weightSteps() {
  const out = [];
  for (let g = WEIGHT_STEP; g <= WEIGHT_MAX; g += WEIGHT_STEP) out.push(g);
  return out;
}

export function formatWeight(grams, dict) {
  if (grams < 1000) return `${grams} ${dict.gramUnit}`;
  return `${Number((grams / 1000).toFixed(2))} ${dict.kgUnit}`;
}

// The counter's number for a quantity text: "3" -> 3; empty or anything else -> 0.
export function countOf(text) {
  const value = String(text ?? '').trim();
  return /^\d{1,2}$/.test(value) ? Number(value) : 0;
}

// One step of the counter; 0 means "no quantity" (empty text).
export function stepCount(text, delta) {
  const next = Math.min(COUNT_MAX, Math.max(0, countOf(text) + delta));
  return next ? String(next) : '';
}

// The grams on the wheel that a quantity text shows, or 0 when it is not one of them.
export function weightOf(text, dict) {
  const value = String(text ?? '').trim();
  return weightSteps().find((g) => formatWeight(g, dict) === value) || 0;
}
