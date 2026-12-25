// A reminder that rings when Seymour is closed: a small calendar file with an alarm in it, opened in the calendar a phone already has. Not a module.
import { html, saveFile } from '../ui/base.js';
import { makeIcs } from './events.js';

/** items: [{ uid, title, at, place?, note? }], each with a time still ahead. */
export const phoneAlarm = (items, { name = 'Reminder', label = 'Add an alarm to my calendar app' } = {}) => {
  const l = items.filter((x) => x.at > Date.now()); if (!l.length) return null;
  return html`<div style="padding:.6rem .8rem;white-space:normal"><button type="button" onClick=${() => saveFile(`${name}.ics`, new Blob([makeIcs(l.map((x) => ({ ...x, end: x.at + 3e5, alarm: '0' })), name)], { type: 'text/calendar' }))}>${label}</button><p style="margin:.4rem 0;color:var(--muted)">Seymour is quiet while it is closed. Open the file this saves, add it to your calendar app, and that app can ring.</p></div>`;
};
