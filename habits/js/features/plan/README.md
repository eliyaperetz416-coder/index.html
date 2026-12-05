# plan (feature folder)

The plan tab: day view drawn to scale (1 hour = 60 px, past hours shaded, a "now" line), week view, and month view.

- `logic.js`: pure functions (one-line parsing like `run 7am 45m` / `dentist 9-10:30`, day layout with side-by-side
  overlaps, month grid). Tests: `tests/plan.test.js`.
- `index.js`: the tab, the add/edit sheet, and `toggleTask()`.
- `plan.css`: injected by `index.js`.
- Data: `store.ext('plan')` = `{ tasks: [{ id, day, title, start, duration, habitId, done, markedHabit, habitPrev }] }`.
- A task linked to a habit logs that habit for the task's day when finished (quantity habits get their target),
  and un-finishing restores the earlier value. Future-day tasks never log a habit.
- Phone check: `node tests/e2e/plan-phone.mjs` (screenshots in /tmp/plan-shots).
