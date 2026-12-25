// What a person searched for, carried into the tool they open, so it starts on their question. A field starts on a match or stays as it was, never on a guess.
import { stem } from './find.js';
import { kin as kinIn } from './add.js';

const LITTLE = new Set('a an the my our your his her their its this that is it are was were be am i im me we you he she they them do does did done can cant could should would will wont how what when where which who why to of in on at for with from by and or if not no any all some one get got have has had need want about out up off new old go going make made use using help find show tell check start plan day days today time week month year thing things kind type other none every just more most less yes sure back into over'.split(' '));
const words = (x) => String(x ?? '').toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace(/['’`]s\b/g, '').replace(/['’`]/g, '').replace(/k-9/g, 'k9').split(/[^a-z0-9]+/).filter(Boolean);
const main = (x) => [...new Set(words(x).filter((w) => !LITTLE.has(w) && (w.length > 2 || /\d/.test(w))).map(stem))];
const valueOf = (o) => (o !== null && typeof o === 'object' ? o.value : o); const labelOf = (o) => (o !== null && typeof o === 'object' ? o.label : o);
// A choice that turns a thing around, or that says what the person did, has to be said in full: "car recall" is not "Not our car", "eviction" is not "I was evicted".
const TURNS = /\b(?:not|no|never|new|old|less|more|than|without|other|next|first|second|third|last)\b/g; const DEED = /^(?:i|we|yes|no|my|he|she|they)\b/i;
// Two words that are one thing.
const ONE = (x) => String(x ?? '').toLowerCase().replace(/\bpoison[ -](ivy|oak|sumac)\b/g, 'poison$1').replace(/\bwork(?:ing)?[ -]?outs?\b/g, 'exercise').replace(/\b(?:not|stopped|quit|isn'?t|won'?t|doesn'?t) (?:be )?work(?:ing)?\b/g, '').replace(/\bsecond opinions?\b/g, '').replace(/\b(?:how|too) (many|much)\b.*?(?:weeks?|days?|hours?)/g, '');
/** The one choice whose every telling word was said. Two that fit equally well means none. */
export function choiceIn(options, said) {
  const t = ONE(said); const has = new Set(main(t)); if (!has.size) return undefined; const all = new Set(words(t)); const fit = (options ?? []).map((o) => { const l = ONE(labelOf(o)); const m = DEED.test(l) || (l.match(TURNS) ?? []).some((w) => !all.has(w)) ? [] : main(l.replace(/\([^)]*\)/g, '')); return { o, n: m.length && m.every((w) => has.has(w)) ? m.length : 0 }; }).filter((x) => x.n).sort((a, b) => b.n - a.n);
  return fit.length && (fit.length === 1 || fit[0].n > fit[1].n) ? valueOf(fit[0].o) : undefined;
}
const NAMES = ['Nickname', 'KnownBy', 'FirstName', 'Name'];
/** The one record named in the words: "Ecto oil change" is Ecto, "Mom's pills" is Mom. */
export function rowIn(store, f, said) {
  const rows = f.rows ?? []; if (!rows.length) return undefined; if (f.table === 'People') { const k = kinIn(store, said)?.person; if (k && rows.some((r) => r.ID === k.ID)) return k.ID; }
  const q = ` ${words(said).join(' ')} `; const hit = rows.map((r) => ({ r, n: Math.max(0, ...NAMES.map((c) => r[c]).concat(store.title(f.table, r)).filter((x) => typeof x === 'string' && x.length > 1).map((x) => words(x).join(' ')).filter((x) => x.length > 1 && !LITTLE.has(x) && q.includes(` ${x} `)).map((x) => x.length)) })).filter((x) => x.n).sort((a, b) => b.n - a.n);
  return hit.length && (hit.length === 1 || hit[0].n > hit[1].n) ? hit[0].r.ID : undefined;
}
/** { key: value } for the fields these words answer. Each field's own hears comes first; `blank: true` empties the box when words were said that it does not know, so another problem's answer never shows. */
export function heard(store, fields, said, ctx) {
  const out = {}; if (!String(said ?? '').trim()) return out;
  for (const f of fields) {
    let v; try { v = f.hears ? f.hears(said, ctx) : undefined; } catch { v = undefined; }
    if (f.hears && (v === null || v === undefined || v === '')) { if (f.blank && main(said).length) out[f.key] = null; continue; }
    if (v === undefined && !f.deaf && !/^(?:how did|did |how was|what happened with|how it went)/i.test(f.label ?? '')) { if (f.type === 'select') v = choiceIn(f.options, said); else if (f.type === 'row') v = rowIn(store, f, said); }
    if (v === undefined || v === null) continue; if (f.type === 'select' && !(f.options ?? []).some((o) => String(valueOf(o)) === String(v))) continue; if (f.type === 'row' && !(f.rows ?? []).some((r) => r.ID === v) && f.rows) continue; out[f.key] = v;
  }
  return out;
}
