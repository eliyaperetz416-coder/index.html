// Date helpers. Every day in the app is a local "day key": 'YYYY-MM-DD'.
// Weeks start on Monday. weekday(): 0 = Monday ... 6 = Sunday.

const pad = (n) => String(n).padStart(2, '0');

export function dayKey(date = new Date()) {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function parseKey(key) {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d, 12); // noon avoids DST edge cases
}

export function addDays(key, n) {
  const d = parseKey(key);
  d.setDate(d.getDate() + n);
  return dayKey(d);
}

export function weekday(key) {
  return (parseKey(key).getDay() + 6) % 7;
}

export function weekStart(key) {
  return addDays(key, -weekday(key));
}

export function daysBetween(a, b) {
  return Math.round((parseKey(b) - parseKey(a)) / 86400000);
}

export function weekDays(key) {
  const start = weekStart(key);
  return Array.from({ length: 7 }, (_, i) => addDays(start, i));
}

export const WEEKDAY_LETTERS = ['m', 't', 'w', 't', 'f', 's', 's'];
export const WEEKDAY_NAMES = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'];
export const MONTH_NAMES = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];

export function longDate(key) {
  const d = parseKey(key);
  return `${d.getDate()} ${MONTH_NAMES[d.getMonth()]}`;
}

// The app's notion of "today". Tests and the Plan tab can override it.
let todayOverride = null;
export function today() { return todayOverride || dayKey(); }
export function setToday(key) { todayOverride = key; }
