# Shopping list app: how to work here

The project rules are in `PROJECT_INSTRUCTIONS.md` and in the project's own instructions
(short plan with one recommendation, simple Hebrew to eliya, test copy before the real app,
save usage). They win over any skill's process.

## Skills for this app (decided with eliya, 2026-12-04)

Use:
- `impeccable` and `anti-ai-design` for design and polish (check the screen at phone width).
- `security-hardening` after changes to sign-in, the Firestore rules or anything users write.
- `launch-readiness` and `israeli-legal-compliance` before an upload to the real app.
- `webapp-testing` for looking at the running app; `systematic-debugging` for bugs;
  `verification-before-completion` before saying something is done.

Do not use here:
- Landing-page / marketing style skills (big hero animations, brutalist or "taste" styles):
  this is a small everyday app with its own design ("שוק טרי", see `DESIGN.md`).
- `react-best-practices`: the app has no React (plain ES modules, no build).
- The Superpowers flow (`using-superpowers`, `brainstorming`, `writing-plans`, subagents)
  is not loaded automatically any more: its long process clashes with "a short plan with
  one recommendation" and with saving usage. Use one of its skills only when a task needs it.
