// The one place app data lives. Local only: localStorage key 'habits.v1'.
//
// Shape (version 1):
// {
//   version: 1,
//   habits: Habit[],                       // see habits.js
//   logs: { [habitId]: { values: {}, mended: {} } },
//   mends: { balance: 3, awardedThrough: 'YYYY-MM-DD' (a Monday) },
//   settings: { appearance, ink, paper, texture },
//   ext: { [featureName]: any }            // each feature owns ONLY its own key here
// }
//
// Rules for features: read with store.state, change ONLY through store.update(),
// keep your own data in store.ext('yourFeature'). Never rename core fields; if the
// core shape must change, add a migration below and bump VERSION.

import { emptyLog, MENDS_START, settleMends, newHabit } from './habits.js';
import { today, addDays } from './dates.js';

export const STORAGE_KEY = 'habits.v1';
export const VERSION = 1;

export const DEFAULT_SETTINGS = {
  appearance: 'light', // 'light' | 'dark' | 'system'
  ink: 'ink',          // 'ink' | 'sepia' | 'indigo' | 'oxblood'
  paper: 'cream',      // 'cream' | 'parchment' | 'slate' | 'sage' | 'charcoal'
  texture: 'hex',      // 'plain' | 'hex' | 'lined'
};

function freshState() {
  return {
    version: VERSION,
    habits: [],
    logs: {},
    mends: { balance: MENDS_START, awardedThrough: null },
    settings: { ...DEFAULT_SETTINGS },
    ext: {},
  };
}

// Migrations: index i upgrades version i -> i+1. Version 0 = anything unrecognised.
const MIGRATIONS = [
  (s) => ({ ...freshState(), ...s, version: 1 }),
];

export function migrate(raw) {
  let s = raw && typeof raw === 'object' ? raw : freshState();
  let v = Number(s.version) || 0;
  while (v < VERSION) { s = MIGRATIONS[v](s); v = s.version; }
  s.settings = { ...DEFAULT_SETTINGS, ...(s.settings || {}) };
  s.logs = s.logs || {};
  s.ext = s.ext || {};
  s.habits = Array.isArray(s.habits) ? s.habits : [];
  for (const h of s.habits) s.logs[h.id] = { ...emptyLog(), ...(s.logs[h.id] || {}) };
  return s;
}

function createStore(storage) {
  let state;
  try { state = migrate(JSON.parse(storage?.getItem(STORAGE_KEY) || 'null')); }
  catch { state = freshState(); }

  const listeners = new Set();

  function save() {
    try { storage?.setItem(STORAGE_KEY, JSON.stringify(state)); } catch (e) { console.warn('habits: save failed', e); }
  }

  const store = {
    get state() { return state; },

    /** Mutate state inside fn, then save and notify. `reason` helps listeners filter. */
    update(fn, reason = 'change') {
      fn(state);
      save();
      listeners.forEach((l) => l(state, reason));
    },

    subscribe(fn) { listeners.add(fn); return () => listeners.delete(fn); },

    /** A feature's private, persisted bag. Creates it on first use. */
    ext(name, defaults = {}) {
      if (!state.ext[name]) { state.ext[name] = structuredClone(defaults); save(); }
      return state.ext[name];
    },

    log(habitId) { return state.logs[habitId] || emptyLog(); },

    habit(id) { return state.habits.find((h) => h.id === id); },

    activeHabits() {
      return state.habits.filter((h) => !h.archivedAt).sort((a, b) => a.order - b.order);
    },

    // ---- habit CRUD
    addHabit(fields) {
      const h = newHabit({ createdAt: today(), ...fields });
      h.order = Math.max(-1, ...state.habits.map((x) => x.order)) + 1;
      store.update((s) => { s.habits.push(h); s.logs[h.id] = emptyLog(); }, 'habits');
      return h;
    },
    saveHabit(h) {
      store.update((s) => {
        const i = s.habits.findIndex((x) => x.id === h.id);
        if (i >= 0) s.habits[i] = h; else s.habits.push(h);
        if (!s.logs[h.id]) s.logs[h.id] = emptyLog();
      }, 'habits');
    },
    archiveHabit(id) {
      store.update((s) => { const h = s.habits.find((x) => x.id === id); if (h) h.archivedAt = today(); }, 'habits');
    },
    deleteHabit(id) {
      store.update((s) => { s.habits = s.habits.filter((x) => x.id !== id); delete s.logs[id]; }, 'habits');
    },
    moveHabit(id, delta) {
      store.update((s) => {
        const list = s.habits.filter((h) => !h.archivedAt).sort((a, b) => a.order - b.order);
        const i = list.findIndex((h) => h.id === id);
        const j = i + delta;
        if (i < 0 || j < 0 || j >= list.length) return;
        [list[i], list[j]] = [list[j], list[i]];
        list.forEach((h, n) => { h.order = n; });
      }, 'habits');
    },

    // ---- logging
    setValue(habitId, key, value) {
      store.update((s) => {
        const log = s.logs[habitId] || (s.logs[habitId] = emptyLog());
        if (value > 0) log.values[key] = value; else delete log.values[key];
      }, 'log');
    },

    /** Mark or unmark a planned day off. */
    setRest(habitId, key, on) {
      store.update((s) => {
        const log = s.logs[habitId] || (s.logs[habitId] = emptyLog());
        log.rest = log.rest || {};
        if (on) log.rest[key] = true; else delete log.rest[key];
      }, 'log');
    },

    /** Spend one mend on a missed day (or a missed week, keyed by its Monday). */
    useMend(habitId, key) {
      if (state.mends.balance < 1) return false;
      store.update((s) => {
        const log = s.logs[habitId] || (s.logs[habitId] = emptyLog());
        log.mended[key] = true;
        s.mends.balance -= 1;
      }, 'mends');
      return true;
    },

    /** Award any mends earned by weeks that ended. Call on boot and when the day changes. */
    settleMends() {
      const next = settleMends(state.mends, state.habits, state.logs, today());
      if (next.balance !== state.mends.balance || next.awardedThrough !== state.mends.awardedThrough) {
        store.update((s) => { s.mends = next; }, 'mends');
      }
    },

    setSetting(name, value) {
      store.update((s) => { s.settings[name] = value; }, 'settings');
    },

    // ---- backup
    exportJSON() { return JSON.stringify(state, null, 2); },
    importJSON(text) {
      const next = migrate(JSON.parse(text));
      store.update((s) => { Object.keys(s).forEach((k) => delete s[k]); Object.assign(s, next); }, 'import');
    },
    reset() {
      store.update((s) => { Object.keys(s).forEach((k) => delete s[k]); Object.assign(s, freshState()); }, 'import');
    },

    /** Fill with sample habits and ~5 weeks of history. Used by the empty state and tests. */
    seedSample() {
      const t = today();
      const start = addDays(t, -40);
      const samples = [
        { name: 'less scrolling', icon: 'phone', kind: 'quit' },
        { name: 'read a little', icon: 'book', goal: { type: 'quantity', target: 20, unit: 'pages' } },
        { name: 'move my body', icon: 'run', goal: { type: 'quantity', target: 30, unit: 'minutes' } },
        { name: 'a quiet moment', icon: 'leaf', goal: { type: 'quantity', target: 10, unit: 'minutes' } },
        { name: 'call home', icon: 'heart', schedule: { type: 'weekly', times: 2 } },
      ];
      store.update((s) => {
        samples.forEach((f, i) => {
          const h = newHabit({ createdAt: start, order: s.habits.length + i, ...f });
          const log = emptyLog();
          for (let d = start, n = 0; d < t; d = addDays(d, 1), n++) {
            const skip = (n * 7 + i * 3) % 11 === 0 && n < 25;
            const missedYesterday = i === 3 && d === addDays(t, -1); // shows the 'use a mend' offer
            if (skip || missedYesterday || (h.schedule.type === 'weekly' && n % 3)) continue;
            log.values[d] = h.goal.type === 'quantity' ? h.goal.target : 1;
          }
          s.habits.push(h);
          s.logs[h.id] = log;
        });
      }, 'habits');
    },
  };
  return store;
}

const memoryStorage = () => {
  const m = new Map();
  return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)) };
};

export const store = createStore(typeof localStorage !== 'undefined' ? localStorage : memoryStorage());
export { createStore, memoryStorage };
