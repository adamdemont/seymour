// Three things that go on while Seymour is open: the screen going dark at bedtime, your own limit on Feeds, and one key that hides Mental Health. Only in your own library. Not a module.
import { html, app, SheetHead, openSheet, closeSheet, go, setting } from '../ui/base.js';
import { canLeave, escCloses, leaveNow, twice } from '../ui/gate.js';
import { clock, today } from '../core/dates.js';
import { isSample } from './live-fun.js';
import { mine } from './health.js';

const DAY = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']; const mins = (t) => { const m = /^(\d{1,2}):(\d\d)/.exec(t ?? ''); return m ? Number(m[1]) * 60 + Number(m[2]) : null; };
const within = (a, b, n) => (a <= b ? n >= a && n < b : n >= a || n < b); const onDay = (text, d) => !text || new RegExp(DAY[d], 'i').test(text) || !DAY.some((x) => new RegExp(x, 'i').test(text));
/** The sleep schedule whose night it is now, if night mode is on for it. A night belongs to the day it starts. */
export function nightNow(s, now = clock.now()) {
  const d = new Date(now); const n = d.getHours() * 60 + d.getMinutes(); const day = today();
  return s.where('SleepSchedules', (x) => mine(s, null)(x) && x.IsActive !== 0 && (!x.FromDate || x.FromDate <= day) && (!x.UntilDate || x.UntilDate >= day)).find((x) => { const a = mins(x.BedTimeText); const b = mins(x.WakeTimeText); return x.NightModeOn && a !== null && b !== null && within(a, b, n) && onDay(x.DaysText, a > b && n < b ? (d.getDay() + 6) % 7 : d.getDay()); }) ?? null;
}
/** What should stop Feeds right now: a used-up limit, or hours you closed. */
export function enoughNow(s, now = clock.now()) {
  const d = new Date(now); const n = d.getHours() * 60 + d.getMinutes(); const used = s.where('DigitalUseDays', { UseDate: today(), ModuleCode: 'K01' })[0]?.Minutes ?? 0;
  for (const l of s.where('DigitalLimits', (x) => x.IsOn !== 0 && (!x.ModuleCode || x.ModuleCode === 'K01'))) { const a = mins(l.FromTimeText); const b = mins(l.UntilTimeText); if (l.ModuleCode && l.MinutesPerDay && used >= l.MinutesPerDay) return { l, why: `You have spent ${used} minutes here today. Your limit is ${l.MinutesPerDay}.` }; if (a !== null && b !== null && within(a, b, n) && onDay(l.DaysText, a > b && n < b ? (d.getDay() + 6) % 7 : d.getDay())) return { l, why: `You closed Feeds from ${l.FromTimeText} to ${l.UntilTimeText}.` }; } return null;
}
const inFeeds = () => /^#(?:[mt]-K01)/.test(location.hash); let let1 = 0; let showing = false; let five = null;
const count = (s, set) => { const had = s.where('DigitalUseDays', { UseDate: today(), ModuleCode: 'K01' })[0]; const was = s.recording; s.recording = false; try { s.save('DigitalUseDays', { UseDate: today(), ModuleCode: 'K01', Minutes: (had?.Minutes ?? 0) + (set.min ?? 0), ItemsSeen: had?.ItemsSeen ?? 0, StopsShown: (had?.StopsShown ?? 0) + (set.shown ?? 0), StopsKept: (had?.StopsKept ?? 0) + (set.kept ?? 0) }, had ? { id: had.ID } : {}); } finally { s.recording = was; } };
function stop(s, head, why, more, strict) {
  if (showing) return; showing = true; count(s, { shown: 1 }); const leave = () => { showing = false; count(s, { kept: 1 }); closeSheet(); go('home'); };
  openSheet(() => html`<${SheetHead} title=${head} /><div class="sbody"><p>${why}</p>${more && html`<p>Instead: ${more}</p>`}<div class="saves"><button type="button" class="primary" data-first onClick=${leave}>Leave Feeds</button>${!strict && html`<button type="button" onClick=${() => { showing = false; let1 = Date.now() + (strict === null ? 5 : 15) * 6e4; closeSheet(); }}>${strict === null ? 'Five more minutes' : 'Fifteen more minutes'}</button>`}</div></div>`);
}
function check() {
  const s = app.store; if (!s || isSample(s)) return; const n = nightNow(s); if (!!n !== !!app.ui.night) { app.ui.night = n ? setting('theme', 'auto') : null; app.restyle?.(); } if (!inFeeds() || document.visibilityState !== 'visible') { if (!inFeeds()) showing = false; return; } if (showing || Date.now() < let1) return;
  if (n?.HideFeedsAtNight) { const once = five === today(); five = today(); stop(s, 'Feeds are closed for the night', `Night mode is on until ${n.WakeTimeText}.`, null, once ? true : null); return; } const x = enoughNow(s); if (x) stop(s, x.l.EnoughText ?? 'That is enough for today', x.why, s.get('CopingTools', x.l.InsteadCopingToolID)?.Name ?? null, !!x.l.IsStrict);
}
/** A minute on Feeds counts only while you can see it, and only if you set a limit. */
const minute = () => { const s = app.store; if (!s || isSample(s) || !inFeeds() || document.visibilityState !== 'visible' || !s.where('DigitalLimits', (x) => x.IsOn !== 0 && x.ModuleCode === 'K01').length) return; count(s, { min: 1 }); check(); };
if (typeof window !== 'undefined' && typeof document !== 'undefined' && window.addEventListener) {
  setInterval(check, 20000); setInterval(minute, 60000); window.addEventListener('hashchange', () => setTimeout(check, 300)); const both = twice();
  window.addEventListener('keydown', (e) => { if (e.key !== 'Escape' || e.repeat || !app.store) return; const h = location.hash.slice(1); if (both(Date.now(), escCloses()) && (canLeave(h) || /^[mt]-F06/.test(h))) leaveNow(); }, true); // Looked at first, while what it is about to close is still open.
}
