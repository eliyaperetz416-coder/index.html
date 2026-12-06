// Reminders: a time per habit with a free-text cue ("after dinner"), an evening nudge on a quiet day,
// and a Sunday look back. Owner: reminders thread.
//
// How they ring: a web app can't wake itself up when it's closed (that needs a push server).
// So reminders ring as notifications while quire is open or recently in the background,
// and "add to my calendar" hands the same times to the phone's calendar, which always rings.
import { registerEditorSection, registerSettingsSection, registerCardAddon, registerDetailSection, registerRoute, onBoot, onDayChange } from '../../core/registry.js';
import { APP_NAME } from '../../core/brand.js';
import { REMINDER_DEFAULTS, habitReminder, dueReminders, markFired, remindersToICS, reminderText } from './logic.js';

const css = document.createElement('link');
css.rel = 'stylesheet';
css.href = new URL('./reminders.css', import.meta.url).href;
document.head.append(css);

const CUES = ['when i wake up', 'after coffee', 'after lunch', 'after dinner', 'before bed'];
const bell = '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15z"/><path d="M10 20.5a2 2 0 0 0 4 0"/></svg>';

const cfgOf = (store) => store.ext('reminders', REMINDER_DEFAULTS);
const supported = () => typeof Notification !== 'undefined';
const permission = () => (supported() ? Notification.permission : 'unsupported');

async function notify(ctx, n) {
  if (permission() === 'granted') {
    const opts = { body: n.body, tag: n.tag, icon: 'icons/icon-192.png', badge: 'icons/icon-192.png', data: { url: './#/habits', habitId: n.habitId || null } };
    try {
      const reg = await navigator.serviceWorker?.getRegistration?.();
      // "mark done" straight from the reminder (where the phone shows notification buttons)
      if (reg) { await reg.showNotification(n.title, n.habitId ? { ...opts, actions: [{ action: 'mark', title: 'mark done' }] } : opts); return; }
    } catch { /* fall through */ }
    try { new Notification(n.title, opts); return; } catch { /* fall through */ }
  }
  if (!document.hidden) ctx.toast(n.title);
}

function tick(ctx) {
  const { store } = ctx;
  const cfg = cfgOf(store);
  const todayKey = ctx.today();
  const due = dueReminders({ habits: store.state.habits, logs: store.state.logs, cfg, todayKey, now: new Date() });
  if (!due.length) return;
  store.update((s) => { s.ext.reminders = { ...cfg, fired: markFired(cfg.fired, due.map((d) => d.id), todayKey) }; }, 'reminders');
  due.forEach((n) => notify(ctx, n));
}

async function askPermission(ctx) {
  if (!supported()) { ctx.toast('this browser has no notifications'); return; }
  const r = await Notification.requestPermission();
  ctx.toast(r === 'granted' ? 'notifications on' : 'notifications stay off');
  ctx.store.update(() => {}, 'reminders'); // redraw
}

function downloadICS(ctx) {
  const ics = remindersToICS({ habits: ctx.store.state.habits, cfg: cfgOf(ctx.store), todayKey: ctx.today(), appName: APP_NAME });
  if (!/BEGIN:VEVENT/.test(ics)) { ctx.toast('no reminders to add yet'); return; }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([ics], { type: 'text/calendar' }));
  a.download = `${APP_NAME}-reminders.ics`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

// ---- add / edit habit: the reminder fields

registerEditorSection({
  id: 'reminders', order: 30, title: 'reminder',
  render(el, draft, ctx) {
    const r = { on: false, time: '20:00', cue: '', ...(habitReminder(draft) || {}) };
    const draw = () => {
      el.innerHTML = `<div class="seg">
          <button type="button" data-rem="off" aria-pressed="${!r.on}">none</button>
          <button type="button" data-rem="on" aria-pressed="${r.on}">remind me</button></div>
        ${r.on ? `<div class="rem-fields">
          <label class="rem-time"><span class="small muted">at</span><input class="input" type="time" id="rem-time" value="${ctx.h(r.time)}"></label>
          <label class="rem-cue"><span class="small muted">a cue, in your words</span>
            <input class="input" id="rem-cue" maxlength="40" placeholder="after dinner" value="${ctx.h(r.cue)}" autocomplete="off"></label>
          <div class="rem-chips">${CUES.map((c) => `<button type="button" data-cue="${c}" aria-pressed="${r.cue === c}">${c}</button>`).join('')}</div>
        </div>` : ''}`;
    };
    const read = () => {
      const t = el.querySelector('#rem-time');
      const c = el.querySelector('#rem-cue');
      if (t && t.value) r.time = t.value;
      if (c) r.cue = c.value.trim();
    };
    el._rem = { r, read };
    draw();
    el.addEventListener('click', (e) => {
      const b = e.target.closest('[data-rem],[data-cue]');
      if (!b) return;
      e.preventDefault();
      read();
      if (b.dataset.rem) r.on = b.dataset.rem === 'on';
      if (b.dataset.cue) r.cue = r.cue === b.dataset.cue ? '' : b.dataset.cue;
      draw();
      if (r.on && b.dataset.rem === 'on' && permission() === 'default') askPermission(ctx);
    });
  },
  collect(el, draft) {
    if (!el?._rem) return;
    el._rem.read();
    const { r } = el._rem;
    draft.ext = { ...(draft.ext || {}), reminders: { on: r.on, time: r.time, cue: r.cue } };
  },
});

// ---- a quiet line on the card

registerCardAddon({
  id: 'reminders', order: 40,
  render(habit, day, ctx) {
    const r = habitReminder(habit);
    if (!r || !r.on) return '';
    return `<div class="rem-line">${bell}<span>${ctx.h(r.time)}${r.cue ? ` · ${ctx.h(r.cue)}` : ''}</span></div>`;
  },
});

// ---- the habit's page: change or clear the cue without opening the editor

function saveReminder(ctx, habit, patch) {
  const cur = { on: false, time: '20:00', cue: '', ...(habitReminder(habit) || {}) };
  ctx.store.saveHabit({ ...habit, ext: { ...(habit.ext || {}), reminders: { ...cur, ...patch } } });
}

registerDetailSection({
  id: 'reminders', order: 20,
  render(el, habit, ctx) {
    const r = habitReminder(habit);
    if (!r?.on) {
      el.innerHTML = `<div class="section-label">reminder</div>
        <div class="card rem-detail"><span class="grow muted italic">no reminder for this habit.</span>
        <button type="button" class="link" data-rem-on>remind me</button></div>`;
    } else {
      el.innerHTML = `<div class="section-label">reminder</div>
        <div class="card rem-detail">
          ${bell}<input class="input" type="time" data-rem-dtime value="${ctx.h(r.time)}" aria-label="reminder time">
          <input class="input grow" data-rem-dcue maxlength="40" placeholder="add a cue, like after dinner" value="${ctx.h(r.cue)}" aria-label="cue" autocomplete="off">
          ${r.cue ? '<button type="button" class="rem-x" data-rem-clear aria-label="clear the cue">×</button>' : ''}
        </div>
        <button type="button" class="small muted rem-off" data-rem-off>turn the reminder off</button>`;
    }
    el.onchange = (e) => {
      const fresh = ctx.store.habit(habit.id);
      if (e.target.matches('[data-rem-dtime]') && e.target.value) saveReminder(ctx, fresh, { time: e.target.value });
      if (e.target.matches('[data-rem-dcue]')) { saveReminder(ctx, fresh, { cue: e.target.value.trim() }); ctx.toast(e.target.value.trim() ? 'cue changed' : 'cue cleared'); }
    };
    el.onkeydown = (e) => { if (e.key === 'Enter' && e.target.matches('[data-rem-dcue]')) e.target.blur(); };
    el.onclick = (e) => {
      const fresh = ctx.store.habit(habit.id);
      if (e.target.closest('[data-rem-clear]')) { saveReminder(ctx, fresh, { cue: '' }); ctx.toast('cue cleared'); }
      if (e.target.closest('[data-rem-off]')) saveReminder(ctx, fresh, { on: false });
      if (e.target.closest('[data-rem-on]')) { saveReminder(ctx, fresh, { on: true }); if (permission() === 'default') askPermission(ctx); }
    };
  },
});

// "mark done" from a reminder opens #/mark/<habitId>: mark today (quantity habits get their target), then go home.
registerRoute({
  match: /^mark\/([\w-]+)$/,
  render(el, ctx, [, id]) {
    const hb = ctx.store.habit(id);
    if (hb) {
      const day = ctx.today();
      ctx.store.setValue(hb.id, day, hb.goal.type === 'quantity' ? hb.goal.target : 1);
      setTimeout(() => ctx.toast(`${hb.name} · kept, in ink.`), 50);
    }
    setTimeout(() => location.replace('#/habits'), 0);
    el.innerHTML = '';
    return () => {};
  },
});

// ---- settings

registerSettingsSection({
  id: 'reminders', order: 20, title: 'reminders',
  hint: 'a nudge at the time you choose. set one per habit when you add or edit it.',
  summary(ctx) {
    const n = ctx.store.activeHabits().filter((hb) => habitReminder(hb)?.on).length;
    const cfg = cfgOf(ctx.store);
    return [`${n} ${n === 1 ? 'habit' : 'habits'}`, cfg.nudge?.on ? 'quiet-day nudge' : '', cfg.review?.on ? 'sunday review' : ''].filter(Boolean).join(' · ');
  },
  render(el, ctx) {
    const cfg = cfgOf(ctx.store);
    const p = permission();
    const withReminders = ctx.store.activeHabits().filter((hb) => habitReminder(hb)?.on);
    const row = (key, title, hint) => `<div class="rem-set">
        <div class="grow"><div class="t">${title}</div><div class="s">${hint}</div></div>
        ${cfg[key].on ? `<input class="input" type="time" data-rem-time="${key}" value="${ctx.h(cfg[key].time)}">` : ''}
        <button type="button" class="rem-switch" data-rem-toggle="${key}" role="switch" aria-checked="${cfg[key].on}" aria-label="${title}"><i></i></button>
      </div>`;
    el.innerHTML = `<div class="card rem-card">
        <div class="rem-status">${bell}<span class="grow">${
          p === 'granted' ? 'notifications are on.'
          : p === 'denied' ? 'notifications are blocked. allow them for this site in your browser or phone settings.'
          : p === 'unsupported' ? 'this browser can\'t show notifications. on an iphone, add quire to the home screen first.'
          : 'notifications are off.'}</span>
          ${p === 'default' ? '<button type="button" class="link" data-rem-allow>allow</button>' : ''}
        </div>
        ${row('nudge', 'quiet-day nudge', 'in the evening, only if nothing is marked yet')}
        ${row('review', 'sunday review', 'a look back at the week, on sundays')}
        <div class="rem-habits small muted italic">${withReminders.length
          ? withReminders.map((hb) => `${ctx.h(hb.name)} · ${ctx.h(habitReminder(hb).time)}`).join('<br>')
          : 'no habit has its own reminder yet.'}</div>
      </div>
      <div class="stack" style="margin-top:var(--gap)">
        <button type="button" class="btn quiet" data-rem-test>send a test</button>
        <button type="button" class="btn quiet" data-rem-ics>add reminders to my calendar</button>
      </div>
      <p class="section-hint" style="margin-top:10px">a web app can only ring while it's open or was opened recently. for a ring that never misses, add them to your calendar too.</p>`;

    el.addEventListener('change', (e) => {
      const t = e.target.closest('[data-rem-time]');
      if (!t || !t.value) return;
      const key = t.dataset.remTime;
      ctx.store.update((s) => { s.ext.reminders = { ...cfgOf(ctx.store), [key]: { ...cfgOf(ctx.store)[key], time: t.value } }; }, 'reminders');
    });
    el.addEventListener('click', (e) => {
      const tg = e.target.closest('[data-rem-toggle]');
      if (tg) {
        const key = tg.dataset.remToggle;
        const cur = cfgOf(ctx.store);
        ctx.store.update((s) => { s.ext.reminders = { ...cur, [key]: { ...cur[key], on: !cur[key].on } }; }, 'reminders');
        if (!cur[key].on && permission() === 'default') askPermission(ctx);
        return;
      }
      if (e.target.closest('[data-rem-allow]')) askPermission(ctx);
      if (e.target.closest('[data-rem-ics]')) downloadICS(ctx);
      if (e.target.closest('[data-rem-test]')) {
        const hb = withReminders[0] || ctx.store.activeHabits()[0];
        notify(ctx, hb ? { tag: 'test', ...reminderText(hb) } : { tag: 'test', title: 'a test from quire', body: 'this is how a reminder looks.' });
      }
    });
  },
});

// ---- the clock

onBoot((ctx) => {
  tick(ctx);
  setInterval(() => tick(ctx), 30_000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) tick(ctx); });
});
onDayChange((ctx) => tick(ctx));
