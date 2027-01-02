// Locks inside the open app: a module's own lock, a lock on one record, and the way out in a hurry.
import { html, hides, render, useState, app, redraw, Icon, Badge, modName, oneOf } from './base.js';
import * as vault from './vault.js';
import { isSample } from '../core/starter.js';

const ask = (lock) => (lock.table ? 'A locked record' : `${modName(lock.code)} has its own lock`);
/** What still stands in the way: the module's lock first, then the record's. Null when it's open. */
function standing(code, table, id) {
  const st = app.store.one('ModuleSettings', { ModuleCode: code }); if (st?.LockLevel && st.LockLevel !== 'None' && !(app.ui.opened?.[code] > Date.now())) return { code, minutes: st.AskAgainMinutes ?? 10 };
  const row = table && app.store.get(table, id); return row && app.store.isShut(table, row) ? { code, table, key: app.store.lockOf(table, row), minutes: 10 } : null;
}
/** A module or a record with its own lock asks for the password again. */
export function Gate({ code, open, table = null, id = null, children }) {
  const [p, setP] = useState(''); const [bad, setBad] = useState(false); const lock = open ? null : standing(code, table, id); if (!lock) return children;
  const go = async (e) => { e.preventDefault(); if (!(await vault.check(p))) { setBad(true); return; } const until = Date.now() + lock.minutes * 6e4; app.ui.opened = { ...app.ui.opened, [code]: until }; const row = table && app.store.get(table, id); const key = row && app.store.lockOf(table, row); if (key) app.store.opened = { ...app.store.opened, [key]: until }; setP(''); redraw(); };
  return html`<form class="gate" onSubmit=${go}><${Badge} code=${code} size=${54} /><h1>${ask(lock)}</h1>${isSample() ? html`<p>In your own Seymour, this asks for your password. This made-up family has none, so just open it.</p>` : html`<p>Enter your Seymour password to open ${lock.table ? 'this one' : 'it'} for ${lock.minutes} minutes.</p><label class="fld"><span>Password</span><input type="password" autocomplete="current-password" value=${p} aria-invalid=${bad ? 'true' : undefined} onInput=${(e) => { setP(e.target.value); setBad(false); }} /></label>`}${bad && html`<p class="err" role="alert">That isn't it. Try again.</p>`}<button type="submit" class="primary">Open</button>${/^F0[56]$/.test(code) && html`<p>In a crisis, call or text <a href="tel:988">988</a>. In danger, call <a href="tel:911">911</a>. Took or swallowed too much? Poison Help is <a href="tel:18002221222">1-800-222-1222</a>.${app.mods[code]?.tabs?.some((t) => t.id === 'help') && html` <a href=${`#m-${code}--help`}>Help now</a> opens without the password.`}</p>`}</form>`;
}
/** Shown in place of a tool's answer when the record it's about is locked. */
export const LockedNote = ({ table, id }) => html`<p class="warn"><${Icon} name="lock" size=${18} />That ${oneOf(table)} is locked. <a href=${`#r-${table}-${id}`}>Open it with your password</a> first.</p>`;

// Pages someone may need to get off the screen at once. A module can ask for the button on its own tab or tool with leave: true.
const LEAVE = /^(x-emergency|m-H02--(private|help)|t-H02--(hide|order|safe|find-help|new-name)|m-F06--(help|calm)|t-F06--(help-now|safety-plan|low-day|find-support|loved-one|calm)|r-(ProtectiveOrders|ProtectiveOrderReports|CrisisPlans|FamilySafetyPlans|LovedOneSupport)-\d+|l-(ProtectiveOrders|ProtectiveOrderReports|CrisisPlans))$/;
export function canLeave(route) {
  if (LEAVE.test(route)) return true; let m;
  if ((m = /^m-([A-Z]\d\d)(?:--(.+))?$/.exec(route))) return !!app.mods[m[1]]?.tabs?.find((t) => t.id === m[2])?.leave;
  if ((m = /^t-([A-Z]\d\d|X)--(.+)$/.exec(route))) return !!app.mods[m[1]]?.tools?.find((t) => t.key === m[2])?.leave;
  if ((m = /^r-(\w+)-(\d+)$/.exec(route)) && app.store.tables.has(m[1])) return !!app.store.lockOf(m[1], app.store.get(m[1], Number(m[2])));
  return false;
}
const QUIET = /^(?:F0[14567]|H0[23])$/;
/** Pages whose address stays out of the browser's history: every page above, and all of health and legal matters. */
export const isHidden = (route) => { if (!app.store || !app.mods) return false; if (canLeave(route)) return true; const m = /^[mt]-([A-Z]\d\d)/.exec(route); if (m) return QUIET.test(m[1]); const t = /^[rl]-(\w+?)(?:-|$)/.exec(route)?.[1]; return !!t && app.store.tables.has(t) && QUIET.test(app.store.t(t).meta.home ?? ''); };
hides.is = isHidden;
/** Escape twice on a private page leaves it. An Escape that closed something (a form, a list, a menu) never counts, and neither does one within a second after it. */
export const twice = () => { let last = 0; let shut = -1e9; return (now, closes) => { if (closes) { shut = now; last = 0; return false; } if (now - shut < 1000) return false; const both = now - last < 600; last = both ? 0 : now; return both; }; };
/** Is something open that Escape closes, or a box where the key means something else? */
export const escCloses = (el = document.activeElement) => !!document.querySelector('.sheet,.drawer,[role=menu],[role=listbox],[role=dialog],.pick ul,.wall-screen') || !!document.fullscreenElement || /^(?:SELECT)$/.test(el?.tagName ?? '') || (el?.tagName === 'INPUT' && /^(?:search|date|time|month|datetime-local)$/.test(el.type)) || el?.getAttribute?.('role') === 'combobox';
const LIST = 'Groceries\n\nMilk\nEggs\nBread\nCoffee\nBananas\nPaper towels\n';
/** Takes everything off the screen, shows an ordinary page of notes, then locks. Seymour's name isn't on it. "Open" on that page, or loading it again, comes back to the password. */
export function leaveNow() {
  render(null, document.getElementById('app')); document.title = 'Notes'; const icon = document.querySelector('link[rel=icon]'); if (icon) icon.href = 'data:,';
  const el = (n, o, ...kids) => { const x = Object.assign(document.createElement(n), o); x.append(...kids); return x; }; const note = el('textarea', { ariaLabel: 'Note', autocomplete: 'off', spellcheck: false, value: LIST }); const btn = (textContent, onclick) => el('button', { type: 'button', textContent, onclick });
  const bar = el('div', { className: 'notebar' }, el('h1', { textContent: 'Notes' }), btn('New', () => { note.value = ''; note.focus(); }), btn('Open', () => location.reload())); const day = el('p', { textContent: new Date().toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' }) }); const page = el('main', { className: 'blanknote' }, bar, day, note);
  const tidy = () => history.replaceState(null, '', location.pathname + location.search); tidy(); addEventListener('hashchange', tidy); delete window.seymour;
  document.body.replaceChildren(page); document.documentElement.classList.add('noted'); note.focus(); note.setSelectionRange(note.value.length, note.value.length); scrollTo(0, 0); vault.shut();
}
export const LeaveButton = () => html`<button class="leaveb" onClick=${leaveNow} aria-describedby="leavehow"><${Icon} name="log-out" size=${18} />Leave quickly<small id="leavehow">or press Esc twice</small></button>`;
