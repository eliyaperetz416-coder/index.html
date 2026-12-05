# quire: architecture and rules for feature threads

A private habit journal in paper and ink. Plain HTML + CSS + ES modules, no build step, no framework,
no server. All data stays on the device (localStorage key `habits.v1`). Personal use: no paywall, everything unlocked.

## Run and test

```
python3 -m http.server 8000        # from the repo root, then open http://localhost:8000/habits/
cd habits && npm test              # logic tests (node --test), ~1 s
node tests/e2e/phone.mjs           # phone-width (390x844) click-through + screenshots in /tmp/habits-shots
```
The e2e script needs `playwright` resolvable from `habits/node_modules` (a symlink to a global install is fine; `node_modules/` is git-ignored).
Add `?nosw` to the URL while developing to skip the service worker.

## Folder map

| Path | What | Owner |
|---|---|---|
| `js/core/dates.js` | day keys `YYYY-MM-DD`, Monday weeks, `today()` | core |
| `js/core/habits.js` | **pure** logic: schedule, done, streaks, mends, rest days, day summary | core |
| `js/core/store.js` | state, persistence, migrations, `ext()` bags, CRUD, logging | core |
| `js/core/registry.js` | extension points (tabs, routes, settings, card add-ons, editor, detail) | core |
| `js/core/brand.js` | app name (`APP_NAME`) | core |
| `js/ui/*` | icons + tally drawing, sheet, theme, DOM helpers | core |
| `js/views/*` | habits tab, habit page, editor, quantity sheet, settings | core |
| `js/features/<name>/` | one folder per feature thread | that thread |
| `js/features/index.js` | one import line per feature | shared, one line each |
| `css/tokens.css` | themes: appearance x ink x paper x texture | core |
| `css/app.css`, `css/habits.css` | shared components, habits tab | core |

## The data model (version 1)

```js
state = {
  version: 1,
  habits: [{ id, name, icon, note, kind: 'build'|'quit',
             schedule: { type: 'daily', days: [0..6] } | { type: 'weekly', times: n },   // 0 = Monday
             goal: { type: 'check' } | { type: 'quantity', target, unit },
             createdAt: 'YYYY-MM-DD', archivedAt: null|key, order }],
  logs: { [habitId]: { values: { [day]: number }, mended: { [day]: true }, rest: { [day]: true } } },
  mends: { balance: 0..3, awardedThrough: '<monday>' },
  settings: { appearance, ink, paper, texture },
  ext: { [featureName]: anything }      // your feature's private data
}
```
- A check habit stores `1` for a done day; a quantity habit stores the amount. `isDone()` decides.
- Weekly mends are keyed by the week's Monday in `mended`.
- Mends: start 3, +1 per full Mon-Sun week where every habit was kept, max 3, one balance for the journal.
  Spent by choice ("use a mend" on the card when yesterday was missed, or on any past day from the habit page).

## Rules for feature threads (so parallel work doesn't collide)

1. **Work only inside `js/features/<your-feature>/`** (plus your own css file there, linked from your `index.js`
   with a `<link>` you inject, or plain inline styles). Add one import line to `js/features/index.js`.
2. **Never edit core files** (`js/core`, `js/views`, `css/*`). If you truly need a new hook, add it to
   `registry.js` in a small, separate commit and say so in your PR/notes; don't refactor around it.
3. **Data:** keep your own data in `store.ext('yourFeature', defaults)` and change it only inside `store.update(fn, 'yourFeature')`.
   Read core data freely (`store.state.habits`, `store.log(id)`), and change it only through store methods
   (`setValue`, `setRest`, `useMend`, `saveHabit`...). Need a new field on a habit? Put it under `habit.ext?.yourFeature`
   (the editor keeps unknown fields).
4. **Logic in pure functions** you can test with `node --test` (see `tests/habits.test.js`). Put tests in `tests/<feature>.test.js`.
5. **Look:** use the CSS variables (`--paper --ink --accent --on-accent --ink-soft --line --card --card-2`), lowercase
   UI text in English, serif type, and the shared classes (`.card .screen .display .eyebrow .section-label .btn .seg .opt`).
   Check light, dark, and at least two inks.

## Extension points (`js/core/registry.js`)

```js
registerTab({ id, label, icon, order, render(el, ctx) })          // the shell re-calls render on every store change
registerRoute({ match: /^routine\/(.+)$/, render(el, ctx, m) })   // return a redraw fn to be called on store changes
registerSettingsSection({ id, order, title, hint, render(el, ctx) })
registerCardAddon({ id, order, render(habit, dayKey, ctx) => html })   // extra row on a habit card (e.g. "start routine")
registerDetailSection({ id, order, render(el, habit, ctx) })          // block on the habit page (e.g. consistency chart)
registerEditorSection({ id, order, title, render(el, draft, ctx), collect(el, draft) })  // fields in add/edit habit
onBoot(fn(ctx)); onDayChange(fn(ctx))
```
`ctx = { store, today(), navigate(path), sheet(openSheet opts), toast(text), icons, h(escape) }`.
Tab ids already used: `habits` (10), `plan` (20), `groups` (30), `stats` (40), `settings` (90).
Card add-on HTML can carry `data-action` buttons, but the habits tab only handles its own actions: bind yours with a
delegated listener in `onBoot` (e.g. `document.addEventListener('click', ...)` filtered by your own `data-` attribute).

## Planned feature threads

| Thread | Folder | Main hooks |
|---|---|---|
| Routines: steps, timer, stopwatch (flip clock) | `features/routines` | editor section (steps), card add-on ("start"), route `routine/<id>` |
| Plan: day (to scale, past hours shaded), week, month; tasks that can link to a habit | `features/plan` | replaces placeholder tab `plan`; `store.setValue` when a linked task is finished |
| Stats + year: this week %, consistency line, year in dots, week in words, share | `features/stats` | replaces placeholder tab `stats`; detail section (consistency on the habit page) |
| Quit habits: X per clean day, "slipped" logging, days-clean counter | `features/quit` | card add-on, detail section; uses `habit.kind === 'quit'` |
| Reminders: time + free-text cue ("after dinner"), quiet-day nudge, Sunday review | `features/reminders` | editor section, settings section, `onBoot`; needs push or local notifications |
| Groups | `features/groups` | placeholder; needs a server, out of scope for local-only |

Native-only (widgets, Apple Watch, Siri, Apple Calendar) are out of scope for the PWA.

## Releasing

Repo rule: push to `staging` first, check the preview, then fast-forward `main` (the live site). No PRs unless asked.
Bump `CACHE` in `sw.js` when you ship changes so phones pick them up quickly.
