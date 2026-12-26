// Add anything: the words that say where something goes, and what Seymour learns when you move it somewhere else.
import { clock } from './dates.js';
import { hideSecrets } from './secrets.js';

const esc = (x) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
export const wordsOf = (h) => String(h.Words ?? '').split('\n').map((x) => x.trim().toLowerCase()).filter(Boolean);
/** Full card, bank and Social Security numbers are cut to the last four before anything is kept, and passwords and codes are left out. */
export const maskNumbers = (t) => (typeof t === 'string' ? hideSecrets(t.replace(/\b\d{3}[- ]\d{2}[- ](\d{4})\b/g, 'ending in $1').replace(/\b(?:\d[ -]?){9,}\d{4}\b/g, (m) => (m.replace(/\D/g, '').length >= 13 ? `ending in ${m.replace(/\D/g, '').slice(-4)}` : m))) : t);
/** The hints whose words are in the text: { hint, word, preset, sure }. Longest word first. */
export function hintsFor(store, q) {
  const out = []; for (const h of store.all('CaptureHints')) {
    if (!h.IsOn || !store.tables.has(h.TargetTable)) continue; const word = wordsOf(h).sort((a, b) => b.length - a.length).find((w) => new RegExp(`(^|\\W)${esc(w)}(s|es)?(\\W|$)`, 'i').test(q)); if (!word) continue;
    const t = store.t(h.TargetTable); let preset = {}; try { preset = JSON.parse(h.FieldValues || '{}'); } catch { preset = {}; } if (h.ListID) preset.ListID = h.ListID; if (h.CategoryID) preset.CategoryID = h.CategoryID;
    if (h.EntityType && h.EntityKey) { const x = store.byKey(h.EntityType, h.EntityKey); const c = t.columns.find((k) => k.references === h.EntityType); if (x && t.byName.has('EntityKey')) Object.assign(preset, { EntityType: h.EntityType, EntityKey: h.EntityKey }); else if (x && c && preset[c.name] === undefined) preset[c.name] = x.ID; }
    for (const [k, v] of Object.entries(preset)) { const c = t.byName.get(k); if (!c) delete preset[k]; else if (c.references && typeof v === 'string') { const x = store.byKey(c.references, v); if (x) preset[k] = x.ID; else delete preset[k]; } } out.push({ hint: h, word, preset, sure: h.TimesCorrected < 3 });
  }
  return out.sort((a, b) => b.word.length - a.word.length);
}
const DULL = new Set('about after again before could every from have into just like need next that them then there they this today tomorrow tonight week what when will with would your buy call pick'.split(' '));
/** Keeps what you typed, counts the hint it used, and learns the word when you chose another place. */
export function learn(store, { text, table, key, hint = null, first = null, batch = null }) {
  const rec = store.recording; store.recording = false;
  try {
    const moved = first && first !== table; let used = moved ? null : hint;
    if (hint) store.save('CaptureHints', { TimesUsed: hint.TimesUsed + 1, LastUsedAt: clock.now(), ...(moved ? { TimesCorrected: hint.TimesCorrected + 1 } : {}) }, { id: hint.ID });
    if (moved) { const row = store.byKey(table, key); const w = text.toLowerCase().replace(/https?:\S+/g, ' ').match(/[a-z][a-z'-]{3,}/g)?.filter((x) => !DULL.has(x) && !/day$/.test(x)).sort((a, b) => b.length - a.length)[0]; if (w && !store.all('CaptureHints').some((h) => h.TargetTable === table && wordsOf(h).includes(w))) used = store.save('CaptureHints', { Words: w, TargetTable: table, ListID: row?.ListID ?? null, LearnedFrom: 'Your corrections', TimesUsed: 1, LastUsedAt: clock.now() }); }
    return store.save('Captures', { CaptureType: /^https?:\/\//.test(text) ? 'Link' : 'Typed', RawText: maskNumbers(text), Status: 'Filed', FiledAt: clock.now(), GuessTable: first ?? table, EntityType: table, EntityKey: key, ChangeBatchID: batch, CaptureHintID: used?.ID ?? null });
  } finally { store.recording = rec; }
}
