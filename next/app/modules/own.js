// Small helpers the journal, lists, files and contacts modules share. Not a module itself.
import { addTo, asDay, daysBetween, nice, today } from '../core/dates.js';
import { plain } from './entertainment.js';

export { usd, r1, pl, and, mins, cap, sum, by, tally, name, age, plain, findPerson, readCsv, toCsv, clockAt, atTime, agoText } from './entertainment.js';
export { addTo, asDay, daysBetween, nice, today };

export const sh = (v) => nice(v, { short: true });
export const wd = (v) => nice(v, { weekday: true });
export const cut = (t, n = 90) => { const x = String(t ?? '').replace(/\s+/g, ' ').trim(); return x.length > n ? `${x.slice(0, n - 1).replace(/\s+\S*$/, '')}...` : x; };
export const low = (t) => String(t ?? '').toLowerCase();
export const lines = (t) => String(t ?? '').split('\n').map((x) => x.trim()).filter(Boolean);
export const json = (t, or = {}) => { try { return JSON.parse(t) ?? or; } catch { return or; } };
export const uniq = (l) => [...new Set(l)];
export const meId = (s) => s.me()?.ID ?? null;
export const mine = (s, r) => !r.PersonID || r.PersonID === meId(s);
export const full = (s, id) => { const p = s.get('People', id); return p ? [p.Prefix, p.FirstName, p.LastName].filter(Boolean).join(' ') || p.KnownBy || s.title('People', p) : 'Someone'; };
export const short = (s, id) => { const p = s.get('People', id); return p ? p.KnownBy ?? p.FirstName ?? full(s, id) : 'Someone'; };
export const byKey = (table, key) => ({ store }) => store.byKey(table, key)?.ID ?? null;
export const secs = (ms) => Math.round(ms / 1000);
export const size = (b) => (!b ? 'Not known' : b >= 1e9 ? `${(b / 1e9).toFixed(1)} GB` : b >= 1e6 ? `${(b / 1e6).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1e3))} KB`);
export const wordsOf = (t) => plain(t).split(' ').filter(Boolean);
/** Lines without empty notes or empty values, so nothing prints as blank. */
export const tidy = (l) => l.filter((x) => x && x.value !== null && x.value !== undefined && x.value !== '').map((x) => (x.note ? x : { label: x.label, value: x.value }));
/** Privacy mode is a saved setting, so a tool can keep private words off the screen too. */
export const covered = (s) => s.one('Settings', { SettingKey: 'privacy' })?.SettingValue === '1';
const COVER = { headline: 'Covered while Privacy mode is on', lines: [{ label: 'To see it', value: 'Press the eye at the top of the page' }] };
/** Wraps a tool that shows private words: with Privacy mode on it shows none of them. */
export const quiet = (run) => (v, ctx) => (covered(ctx.store) ? COVER : run(v, ctx));
export const markFor = (s, table, key, set) => ({ table: 'RecordMarks', id: s.one('RecordMarks', { EntityType: table, EntityKey: key })?.ID ?? null, set: { EntityType: table, EntityKey: key, ...set } });
/** The ten digits of a phone number, however it was typed. */
export const PHONE = (t) => { const d = String(t ?? '').replace(/\D/g, ''); return d.length === 11 && d[0] === '1' ? d.slice(1) : d; };
/** Text that looks like a password, a full card or ID number. Those are never kept. */
export function looksSecret(label, value) {
  const l = low(label); const v = String(value ?? '').trim(); const d = v.replace(/[\s-]/g, '');
  if (/pass ?word|pass ?code|\bpin\b|secret|recovery|security code|\bcvv\b|combination|\blogin code/.test(l)) return 'That sounds like a password or code. Keep it in a password manager, never here.';
  if (/^\d{3}-?\d{2}-?\d{4}$/.test(v) && !/phone/.test(l)) return 'That looks like a full Social Security number. Keep the last four only.';
  if (/^\d{13,19}$/.test(d)) return 'That looks like a full card or account number. Keep the last four only.';
  if (!/\s/.test(v) && v.length >= 10 && /[a-z]/.test(v) && /[A-Z]/.test(v) && /\d/.test(v) && /[^A-Za-z0-9]/.test(v) && !/^https?:|@/.test(v)) return 'That looks like a password. Keep it in a password manager, never here.';
  return null;
}
