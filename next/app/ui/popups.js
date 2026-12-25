// Messages from this device while Seymour is open, even behind another window: what starts soon, and once a day how much needs you. Nothing is sent anywhere.
import { every, html, app, setting, saveSetting, toast } from './base.js';
import { current, listed } from '../core/reminders.js';
import { inQuiet } from '../core/quiet.js';
import { occurrences, niceTime } from '../modules/events.js';
import { today } from '../core/dates.js';

const LOGO = './logo.svg'; const LEAD = 15 * 6e4; const told = new Set();
/** What to say now. Locked and covered things are never named. */
export function due(s, now, { from = null, until = null, morning = null, privacy = false } = {}) {
  if (inQuiet(now, from, until)) return []; const out = []; const d = today();
  for (const x of occurrences(s, d, d)) { if (!x.at || x.at <= now || x.at - now > LEAD || ['Canceled', 'Cancelled'].includes(x.e.Status)) continue; const hide = privacy || s.isShut('CalendarEvents', x.e); out.push({ id: `${x.e.Key}|${x.at}`, title: hide ? 'Something on your calendar' : x.e.CoverTitle ?? x.title, body: `At ${niceTime(x.at)}` }); }
  if (morning !== d) { const n = current(s, { home: true, days: 1 }).filter((l) => listed(l) && l.date <= d).length; if (n) out.push({ id: `day|${d}`, day: d, title: n === 1 ? 'One thing needs you today' : `${n} things need you today`, body: 'Open Seymour to see.' }); }
  return out;
}
export const canPop = () => typeof globalThis.Notification === 'function' && window.isSecureContext;
const on = () => setting('popups') === 'on' && canPop() && Notification.permission === 'granted';
async function show(x) { const o = { body: x.body, tag: x.id, icon: LOGO }; try { const n = new Notification(x.title, o); n.onclick = () => { window.focus(); location.hash = 'x-reminders'; n.close(); }; } catch { const r = await navigator.serviceWorker?.ready; await r?.showNotification(x.title, o); } }
function look() { if (!app.store || !on()) return; const l = due(app.store, Date.now(), { from: setting('quiet-from', '22:00'), until: setting('quiet-until', '07:00'), morning: setting('popups-day'), privacy: app.ui.privacy }); for (const x of l) { if (told.has(x.id)) continue; told.add(x.id); if (x.day) saveSetting('popups-day', x.day); show(x).catch(() => {}); } }
export const startPopups = () => { every(60000, () => { try { look(); } catch (e) { console.error(e); } }); };
export function PopupSwitch() {
  if (!canPop()) return null; const is = on(); const flip = async () => { if (is) { saveSetting('popups', 'off'); app.redraw(); return; } const p = await Notification.requestPermission(); if (p !== 'granted') { toast('Your browser blocks messages from this page. Allow them in its settings first.'); return; } saveSetting('popups', 'on'); app.redraw(); };
  return html`<p class="bnote">${is ? 'This device shows a message when something is about to start. Only while Seymour is open.' : 'Want a message on this device when something is about to start? It works while Seymour is open.'} <button type="button" class="tiny" onClick=${flip}>${is ? 'Turn it off' : 'Turn it on'}</button></p>`;
}
