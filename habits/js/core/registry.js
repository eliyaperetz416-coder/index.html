// Extension points. Features register themselves here; the core shell renders them.
// A feature never edits another feature's files or the core views — it registers.
//
//   registerTab({ id, label, icon, order, render(el, ctx) })      a bottom tab
//   registerRoute({ match: /^habit\/(.+)$/, render(el, ctx, m) }) a pushed screen (#/...)
//   registerSettingsSection({ id, order, title, hint, render(el, ctx) })
//   registerCardAddon({ id, order, render(habit, dayKey, ctx) => html|'' })   extra row on a habit card
//   registerDetailSection({ id, order, render(el, habit, ctx) })              block on the habit page
//   registerEditorSection({ id, order, title, render(el, draft, ctx), collect(el, draft) })
//   onBoot(fn(ctx)) / onDayChange(fn(ctx))
//
// ctx = { store, today(), navigate(path), sheet, toast, icons, h (html escape) }

const lists = { tabs: [], routes: [], settings: [], cardAddons: [], detail: [], editor: [], boot: [], dayChange: [] };
const byOrder = (a, b) => (a.order ?? 50) - (b.order ?? 50);

function upsert(list, item) {
  const i = list.findIndex((x) => x.id && x.id === item.id);
  if (i >= 0) list[i] = item; else list.push(item);
  list.sort(byOrder);
}

export const registerTab = (t) => upsert(lists.tabs, t);
export const registerRoute = (r) => lists.routes.push(r);
export const registerSettingsSection = (s) => upsert(lists.settings, s);
export const registerCardAddon = (a) => upsert(lists.cardAddons, a);
export const registerDetailSection = (d) => upsert(lists.detail, d);
export const registerEditorSection = (e) => upsert(lists.editor, e);
export const onBoot = (fn) => lists.boot.push(fn);
export const onDayChange = (fn) => lists.dayChange.push(fn);

export const registry = lists;
