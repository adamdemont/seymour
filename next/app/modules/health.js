// Small helpers the Health modules share: names, ages, money and the household. Not a module.
import { daysBetween, nice, today } from '../core/dates.js';
import { html } from '../vendor/preact.js';

export const usd = (n) => { const x = Math.round((Number(n) || 0) * 100) / 100; return `${x < 0 ? '-' : ''}$${Math.abs(x).toLocaleString('en-US', { minimumFractionDigits: Number.isInteger(x) ? 0 : 2, maximumFractionDigits: 2 })}`; };
export const num = (v, d = 0) => (Number.isFinite(Number(v)) && v !== null && v !== undefined && v !== '' ? Number(v) : d);
export const sh = (v) => nice(v, { short: true });
export const plural = (n, w, ws = `${w}s`) => `${n} ${n === 1 ? w : ws}`;
export const range = (a, b) => Array.from({ length: Math.abs(b - a) + 1 }, (_, i) => a + i * (Math.sign(b - a) || 1));
export const list = (l) => (l.length < 2 ? l.join('') : `${l.slice(0, -1).join(', ')} and ${l.at(-1)}`);
export const sum = (l, f = (x) => x) => l.reduce((a, x) => a + num(f(x)), 0);
export const meId = (s) => s.me()?.ID ?? null;
/** An empty person means me. A pet's row is never a person's: it would put dog ear drops on a dentist's list. */
export const mine = (s, id) => (r) => !r.PetID && (r.PersonID ?? meId(s)) === (id ?? meId(s));
/** What to store: my own rows leave the person empty. */
export const own = (s, id) => (!id || id === meId(s) ? null : id);
export const name = (s, id) => { const p = s.get('People', id ?? meId(s)); return p ? p.KnownBy ?? p.FirstName : 'You'; };
export const years = (s, id, day = today()) => { const b = s.get('People', id ?? meId(s))?.Birthdate; return b ? Math.floor(daysBetween(b, day) / 365.2425) : null; };
/** Big buttons that call or text, right under the warning. l: [[label, url, note]]. Spread into what a tool returns. */
export const callNow = (l) => ({ pictureName: 'Call or text for help', picture: html`<div class="btns" style="display:flex;flex-wrap:wrap;gap:.6rem">${l.map(([label, url, note], i) => html`<a class=${`btn ${i ? '' : 'primary'}`} style="min-height:56px;flex:1 1 9rem;flex-direction:column;gap:0;font-weight:700;text-align:center;text-decoration:none" href=${url}>${label}${note && html`<small style="font-weight:400;color:inherit">${note}</small>`}</a>`)}</div>` });
export const tel = (p) => `tel:${String(p).replace(/[^\d+]/g, '')}`;
export const C911 = ['Call 911', 'tel:911']; export const C988 = ['Call 988', 'tel:988', 'Crisis line, day or night']; export const T988 = ['Text 988', 'sms:988']; export const POISON = ['Call Poison Help', 'tel:18002221222', '1-800-222-1222, free, day or night'];
/** The household: me, then a partner, children and parents who have health lists of their own. */
export const family = (s) => { const me = meId(s); const out = [me]; for (const kind of ['Spouse', 'Child', 'Parent']) for (const r of s.where('PersonRelationships', { PersonID: me, RelationshipType: kind })) if (s.where('PreventiveCare', { PersonID: r.RelatedPersonID }).length || s.where('HealthProfiles', { PersonID: r.RelatedPersonID }).length) out.push(r.RelatedPersonID); return [...new Set(out)].filter(Boolean); };
/** A "who" picker. first: the Key of the person to start with. */
export const who = (label = 'Who', first = null) => ({ key: 'who', label, type: 'select', options: ({ store }) => family(store).map((id) => ({ value: id, label: name(store, id) })), ...(first ? { default: ({ store }) => store.byKey('People', first)?.ID ?? meId(store) } : {}) });
