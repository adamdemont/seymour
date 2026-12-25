// The card for words that may mean danger: the number as a big button, one line, and the page with the steps. It sits above everything else.
import { Safe, html, app, Icon } from './base.js';
import { dangerIn } from '../core/danger.js';
import { LeaveButton } from './gate.js';

/** What the words call for, with this family's animals, emergency vet and gas company. */
export function dangerOf(q) {
  const s = app.store; const all = (t) => (s.tables.has(t) ? s.all(t) : []); const vets = all('Establishments').filter((e) => /vet/i.test(e.EstablishmentType ?? '') && e.Phone && !e.IsClosedForGood); const vet = vets.find((e) => /emergency/i.test(e.Name)) ?? vets[0]; const gas = all('HelpLines').find((h) => h.NumberKind === 'Gas leak' && h.Phone);
  const folks = new Set(all('People').flatMap((p) => [p.FirstName, p.Nickname, p.KnownBy]).filter(Boolean).map((x) => x.toLowerCase())); return dangerIn(q, { pets: all('Pets').filter((p) => p.Name && !p.DeathDate && !folks.has(p.Name.toLowerCase())).map((p) => p.Name), people: [...folks], vet: vet ? { name: vet.Name, phone: vet.Phone } : null, gas: gas ? { label: gas.Label, phone: gas.Phone } : null });
}
/** r: what dangerOf found. onGo: runs when a page is opened, such as closing the sheet. */
function Danger0({ r, q, onGo }) {
  if (!r) return null; const { lead } = r; const [first, ...rest] = lead ? [null, ...r.call] : r.call; const places = r.places.filter((p) => p.to !== lead?.to); const open = (p) => { if (p.key) app.ui.preTool = { key: p.key, set: p.set }; app.ui.hand = { q, to: p.to }; onGo?.(); };
  return html`<section class=${`danger1 ${r.level}`} role="alert" aria-label="Get help">${lead ? html`<a class="dcall" href=${`#${lead.to}`} onClick=${() => open(lead)}><${Icon} name="heart-pulse" size=${28} /><span><b>${lead.name}</b><small>${lead.why}</small></span></a>` : html`<a class="dcall" href=${first.to}><${Icon} name=${first.to.startsWith('sms') ? 'message-circle' : 'phone'} size=${28} /><span><b>${first.label}</b>${first.note && html`<small>${first.note}</small>`}</span></a>`}<p>${r.line}</p>${rest.length > 0 && html`<div class="dmore">${rest.map((c) => html`<a class="btn" href=${c.to} title=${c.note}><${Icon} name=${c.to.startsWith('sms') ? 'message-circle' : 'phone'} size=${18} /><span>${c.label}${c.note && html`<small>${c.note}</small>`}</span></a>`)}</div>`}${places.length > 0 && html`<ul class="rows">${places.map((p) => html`<li class="row"><a class="rmain" href=${`#${p.to}`} onClick=${() => open(p)}><span class="rt">${p.name}</span>${p.why && html`<span class="rs"><span>${p.why}</span></span>`}</a><${Icon} name="chevron-right" size=${18} /></li>`)}</ul>`}${r.kind === 'violence' && html`<div class="dleave"><${LeaveButton} /></div>`}</section>`;
}
export const Danger = (p) => html`<${Safe} what="This card (in danger, call 911)" on=${p.q}><${Danger0} ...${p} /><//>`;
