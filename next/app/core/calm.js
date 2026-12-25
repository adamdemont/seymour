// What a tool says while there is nothing to work from: one short sentence, and the one record to add. No drawing here.
// The tool's own answer stays whole as soon as a box is filled in, or when it has something real to say.
import { oneOf, severalOf } from './names.js';
import { addsFor, needs } from './adds.js';
import { isYours } from './yours.js';

const PROMPT = /^(?:Pick|Add|Type|Paste|Choose|Say|Log|Name|Look at|Search|Open|Follow|Link|Start|Plan|Save|Mark|Set|Enter|Write|Tell|Answer|Count|Tap|Bring in|Which|Where|What|Who|Rate|Finish|Finished|Watch|Share|Star|Make|Draw|Put|Take|Needs?|Pay|Print|Apply)\b/;
const NOTHING = /^(?:No|Nobody|Nothing|None|Not|Every|Everyone|0|\$0(?:\.00)?|Empty|Too (?:early|little))\b|\b(?:is|are) empty$|\b0 (?:of|people|days?|pounds|gifts|hours)\b|: 0 /;
const DASH = /^(?:\$?-?0(?:\.0+)?(?: ?%)?|none(?: .{0,24})?|nothing(?: .{0,24})?|no .{1,30}|0 .{1,24}|not .{1,24}|-|)$/i;
const blank = (x) => x === null || x === undefined || x === '' || x === false;
/** The lists a piece of work looked in and found empty, in order. */
function looked(store, f) {
  const out = new Set(); const note = (n, l) => { if (!l?.length && !store.all(n).length) out.add(n); return l; };
  const spy = new Proxy(store, { get: (o, k) => { const v = Reflect.get(o, k, o); if (typeof v !== 'function') return v; if (k === 'all' || k === 'where') return (n, ...a) => note(n, v.call(o, n, ...a)); if (k === 'one') return (n, ...a) => { const r = v.call(o, n, ...a); note(n, r ? [r] : []); return r; }; return v.bind(o); } });
  try { f(spy); } catch { /* only looking */ } return [...out];
}
/** Lists that outside checks fill: nobody types these in. */
const FILLED = new Set('WeatherForecasts WeatherAlerts WeatherObservations Storms Recalls RecallMatches BreachMatches AdvisoryMatches SecurityAdvisories SkyEvents'.split(' '));
const canAdd = (store, n) => { const t = n && !FILLED.has(n) && store.tables.get(n); return !!t && !t.meta.reference && !t.meta.partOf; };
/** Does a sentence name this kind of record: "Add your theater first" and a cinema don't match, "No quotes yet" and an insurance quote do. */
const says = (h, n) => { const one = oneOf(n).toLowerCase(); return [one, one.split(' ').at(-1)].some((w) => w.length > 2 && [w, `${w}s`, `${w}es`, w.replace(/y$/, 'ies')].some((x) => h.includes(` ${x} `))); };
const ASK_PICK = /^(?:Pick|Choose|Which|Who|Search|Open|Say|Rate|Finish|Mark)\b/; const TYPING = /^(?:Type|Paste|Write|Name|Answer|Look|Search|Enter|Count|Tap)\b/;
/** The first values a picker's own rules ask for: albums are works whose kind is Album. */
const setOf = (where) => Object.fromEntries((Array.isArray(where) ? where : []).filter((c) => Array.isArray(c) && /^(?:is|in)$/.test(c[1]) && /^\w+(?:Type|Kind|Species)$/.test(c[0])).map((c) => [c[0], [c[2]].flat()[0]]));
/** The list a person has to pick from here, while it is still empty: [table, first values]. */
function pickFrom(store, tool, fields, ctx) {
  for (const f of fields) {
    if (f.optional || !blank(f.default)) continue; if (f.type === 'row' && !f.rows.length && canAdd(store, f.table)) return [f.table, setOf(f.where)];
    if (f.type === 'select' && !(f.options ?? []).some((o) => !blank(o !== null && typeof o === 'object' ? o.value : o))) {
      if (/\b(?:child|kid)\b|youngest/i.test(f.label)) return ['FamilyMembers', { FamilyRole: 'Child', IsChild: 1 }]; const own = tool.fields.find((x) => x.key === f.key)?.options; const l = typeof own === 'function' ? looked(store, (s) => own({ ...ctx, store: s })).filter((n) => canAdd(store, n)) : []; if (l[0]) return [l[0], {}];
      if (/^(?:who|with|person|for|whose)\b|\bperson\b/i.test(f.label)) return ['People', {}];
    }
  }
  return null;
}
const low1 = (x) => x.replace(/^[A-Z](?=[a-z])/, (c) => c.toLowerCase()); const BY_KIND = new Set(['WorkType', 'FermentType', 'EventType', 'MailType']);
/** What the button and the sentence call it: "an album" when the kind is known, else "a title". */
export const nameOf = ([t, set]) => { if (set.IsChild) return 'child'; const k = Object.keys(set).find((x) => BY_KIND.has(x)); if (k) return low1(set[k]); if (/^(?:Book club|Study group)$/.test(set.GroupType)) return low1(set.GroupType); if (t === 'Accounts' && set.AccountType) return `${low1(set.AccountType)}${/^(?:Loan|Mortgage|Credit card)$/.test(set.AccountType) ? '' : ' account'}`; return oneOf(t); };
const several = (add) => { const one = nameOf(add); return one === oneOf(add[0]) ? severalOf(add[0]) : one === 'child' ? 'children' : /series$/.test(one) ? one : `${one}s`; };
/** What to add first, or null: the fixed list in adds.js, or the empty list the words name. */
function addsTo(store, tool, fields, ctx, head, pick, code) {
  const own = addsFor(code, tool.key); if (own) return own;
  const h = ` ${head.toLowerCase().replace(/[^a-z0-9]+/g, ' ')} `; if (pick && (says(h, pick[0]) || h.includes(nameOf(pick)))) return pick;
  const n = looked(store, (s) => tool.run(Object.fromEntries(fields.map((f) => [f.key, f.default])), { ...ctx, store: s })).filter((x) => canAdd(store, x)).find((x) => says(h, x)); return n ? [n, {}] : null;
}
/** Lists every library starts with: a tool that read only these had nothing of yours to go on. */
const START = new Set('People Homes Settings SavedPlaces Calendars ModuleSettings Lists'.split(' '));
const ZERO = /(?:^|[^\d.,:-])(?:\$0(?:\.00)?|0)(?= [a-z]|[.,]? ?$|,|\. )/; const zero = (l) => ZERO.test(`${l.value ?? ''}`) || (DASH.test(String(l.value ?? '').trim()) && ZERO.test(`${l.note ?? ''}`));
/** "0 allergies, 0 medicines" in a library with none is a count of nothing. Such lines go while every list the tool reads is empty. */
function noZeros(store, tool, v, r, ctx) {
  if (!r?.lines?.some(zero)) return r; const seen = new Set(); try { tool.run(v, { ...ctx, store: new Proxy(store, { get: (o, k) => { const f = Reflect.get(o, k, o); if (typeof f !== 'function') return f; return ['all', 'where', 'one'].includes(k) ? (n, ...a) => { seen.add(n); return f.call(o, n, ...a); } : f.bind(o); } }) }); } catch { return r; }
  const mine = [...seen].some((n) => !START.has(n) && !FILLED.has(n) && store.tables.get(n) && !store.t(n).meta.reference && store.all(n).some((x) => !x.IsBuiltIn && isYours(store, store.t(n), x))); return mine ? r : { ...r, lines: r.lines.filter((l) => !zero(l)) };
}
/** The answer as a person should see it now. `add` is [table, first values] for the one button under it. */
export function calm(store, code, tool, fields, v, r, ctx) { return noZeros(store, tool, v, answer(store, code, tool, fields, v, r, ctx), ctx); }
function answer(store, code, tool, fields, v, r, ctx) {
  const need = needs(store, code, tool.key); if (need) return { ...need, links: r?.links?.slice(0, 2) };
  if (tool.first && (!r?.warn || fields.every((f) => (v[f.key] ?? null) === (f.default ?? null))) && tool.first[0].split(' ').every((k) => blank(v[k]))) { const f = fields.find((x) => x.type === 'row' && tool.first[0].split(' ').includes(x.key)); const alone = f && !f.rows.some((x) => !x.IsMe); return { headline: tool.first[1], links: r?.links?.slice(0, 2), add: alone && canAdd(store, f.table) ? [f.table, {}] : null }; }
  const st = !r?.warn && fields.find((f) => f.type === 'select' && !f.optional && blank(v[f.key]) && f.options?.some((o) => o?.value === 'state:US-NY') && !f.options.some((o) => o?.value === '')); if (st) return { headline: /state/i.test(st.label) ? 'Pick your state' : 'Pick a state', add: store.all('SavedPlaces').length ? null : ['SavedPlaces', { Name: 'Home', PlaceType: 'Home', IsDefault: 1 }] };
  const head = String(r?.headline ?? ''); if (!head || /^Not checked yet|^No .+ (?:found on|as of) /.test(head) || r.warn || r.save || r.qr || r.file || r.chart?.items?.length || tool.urgent) return r;
  if (!fields.every((f) => (v[f.key] ?? null) === (f.default ?? null) || (blank(v[f.key]) && blank(f.default)))) return r;
  const ask = PROMPT.test(head); if (!ask && !NOTHING.test(head)) return r; const links = /birthday/i.test(head) && !r.links?.length && store.me() ? [{ label: 'Open your page to add it', to: `r-People--${store.me().ID}` }] : r.links?.slice(0, 2);
  const pick = TYPING.test(head) ? null : pickFrom(store, tool, fields, ctx); if (pick && ASK_PICK.test(head) && !r.picture && !r.text) { const add = addsFor(code, tool.key) ?? pick; return { headline: `No ${several(add)} ${/^(?:child|person)$/.test(nameOf(add)) ? 'here ' : ''}yet`, links, add }; }
  const add = TYPING.test(head) ? null : addsTo(store, tool, fields, ctx, head, pick, code); const said = /^(?:0|\$0(?:\.00)?)(?: |$)|\b0 of 0\b/.test(head) ? (add && !store.all(add[0]).length ? `No ${several(add)} yet` : 'Nothing here yet') : head; if (r.picture || r.text) return { ...r, headline: said, add }; if (ask) return { headline: head, links, add };
  if ((r.lines ?? []).some((l) => !DASH.test(String(l.value ?? '').trim())) || r.table?.rows?.length) return { ...r, headline: said, add };
  return { headline: said, steps: r.steps?.slice(0, 1), links, add };
}
