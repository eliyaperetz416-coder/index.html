# Design: "Fresh market" (שוק טרי)

Chosen by eliya on 2026-12-03, with two extras only: the celebration when the last item
goes into the cart, and a small drawing for each category. Rejected and not to come back
without asking: the striped awning, the basket that fills up.

## Feel
A good market stall: warm paper, ink-dark text, leaf green for the one thing that matters
on each screen (ticking items, the progress bar), tomato for adding. Calm while you shop,
one small party at the end.

## Tokens (css/app.css `:root` and `html[data-theme="dark"]`)
| Role | Light | Dark |
|---|---|---|
| Background (paper) | `#fbf7ef` | `#121c16` |
| Surface | `#ffffff` | `#1b2820` |
| Text | `#1d2a1f` | `#f1eee5` |
| Dim text | `#566459` | `#a8b4aa` |
| Accent (green: tick, progress) | `#1d7f46` | `#5cc98a` |
| Add (tomato: add button) | `#c63f26` | `#ff8566` |
| Category colours | `--c-<key>` | lighter `--c-<key>` |

- Font: Rubik (self-hosted, `fonts/`, OFL licence), weights 300–800 from one variable file per script.
- One radius `--radius: 14px`; pills `999px`. Spacing in steps of 4/8.
- Touch targets at least 44×44px. Text never below 13px.
- The warm paper background is deliberate (it is the "market" in the name); the detector flags it as a cream default, and that is accepted.
- Theme: "automatic" (follows the phone) by default; light and dark can be chosen in Settings.

## Layout
- Header: list name, list picker, settings.
- Progress bar "3 of 7 in the cart" (the old stats line).
- Items grouped by category, each group headed by its drawing (`js/icons.js`) and colour.
  Urgent items first in their group with a "דחוף" tag (word, not colour only).
- Bought items gather at the bottom under "In the cart", with "Clear bought".
- The add bar is fixed at the bottom (thumb reach): templates, text field with suggestions
  opening upward, tomato add button.

## Motion
- Tick: short check pop; items move with a 200ms ease.
- Celebration (`js/celebrate.js`): only when the user's own tick empties the list. 24 drawn
  groceries rise and fade over ~2s, plus a status message. With "reduce motion": only a toast.
- No motion is needed to understand anything.

## Rules for future changes
- Category colour and name come only from `catKey` (never from stored text).
- No emoji in the interface; drawings live in `js/icons.js` and use `currentColor` or category colour.
- Check both themes and 390/768/1440 widths; run `impeccable detect` on `index.html css/ js/`.
