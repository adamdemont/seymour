// The lock, between the screens and the encrypted library (library/library.js). Your rows are saved a moment after each change.
// The ready-made lists come with the app, so only what you add or change is kept.
import { app, closeDown, redraw } from './base.js';
import { applyRows, cleanCopy, compareCopy, keepBefore, matchCopy, openCopy, plainRow } from '../core/backup.js';
import { Library } from '../../library/library.js';
import { openIdb } from '../../library/idb.js';
import { newCode, openFile, sealFile } from '../../library/crypt.js';
import { isSample, setSample } from '../core/starter.js';

export { newCode };
export const NAME = 'seymour-library'; const SAMPLE = isSample(); const WAIT = 80; const AGAIN = 8000;
let lib = null; let opening = null;
/** The library on this device. Opening it needs no password; reading it does. */
export const library = () => (opening ??= openIdb(NAME).then((d) => { lib = new Library(d, { channel: globalThis.BroadcastChannel ? new BroadcastChannel(NAME) : null }); lib.onOther = other; lib.onStale = stale; return lib; }).catch((e) => { opening = null; throw e; }));
export const hasLock = async () => (await library()).exists();
export async function setup(password, code) { await (await library()).create(password, code); navigator.storage?.persist?.().catch(() => { /* the browser decides */ }); } // Firefox asks the person, so nothing waits for the answer.
export const unlock = async (secret) => (await library()).unlock(secret);
/** Is this your password (or recovery code)? */
export const check = async (secret) => (SAMPLE ? true : (await library()).check(secret));
export const stay = async (hours = 8) => (await library()).stay(hours * 36e5);
export const stayUntil = async () => (SAMPLE ? Infinity : (await library()).stayUntil());
export const stayed = async () => (await library()).stayed();
export const changePassword = async (old, next) => (await library()).change(old, { password: next });
export const changeCode = async (secret, code) => (await library()).change(secret, { code });
/** Forgets the key without loading the page again. */
export async function shut() { try { await flush(); } finally { closeDown(); clearTimeout(timer); app.store = null; known = new Set(); if (lib) await lib.forget(); } }
/** Locks. What could not be saved is never dropped without asking. */
export async function lock() { if (SAMPLE) { setSample(false); location.hash = ''; location.reload(); return; } await flush(); if (app.ui.unsaved) { redraw(); return; } closeDown(); await lib.forget(); location.reload(); }
export async function erase() { closeDown(); dirty.clear(); app.store = null; await (await library()).erase(); await leftovers(); }
/** What lies outside the library: episodes saved as they are, the folder picked for papers, and when this device was last used. */
async function leftovers() { try { await (await navigator.storage.getDirectory()).removeEntry('seymour-sound', { recursive: true }); } catch { /* none here */ } try { indexedDB.deleteDatabase('seymour-folder'); localStorage.removeItem('seymour-seen'); } catch { /* none here */ } try { await (await import('../../../sync/folder.js')).forgetFolder('next'); } catch { /* none here */ } }
/** What people pick first, and what is tried first. Each counts for little, however long it is. */
const FIRST = /password|passwort|seymour|iloveyou|letmein|welcome|qwerty?(?:uiop)?|asdf(?:ghjkl)?|zxcv(?:bnm)?|1q2w3e4r(?:5t)?|admin|login|master|monkey|dragon|shadow|football|baseball|basketball|soccer|hockey|sunshine|princess|superman|batman|starwars|pokemon|michael|jessica|jordan|charlie|summer|winter|spring|autumn|january|february|march|april|june|july|august|september|october|november|december|monday|friday|sunday|(?:19|20)\d\d/g;
const runs = (t) => { let out = ''; for (let i = 0, j; i < t.length; i = j) { j = i + 1; const d = t.charCodeAt(j) - t.charCodeAt(i); if (Math.abs(d) <= 1) while (j < t.length && t.charCodeAt(j) - t.charCodeAt(j - 1) === d) j++; if (j - i < 3) j = i + 1; out += t[i]; } return out; };
/** How many things there are to guess: each well-known word or run (1234, abcd, aaaa) counts as three letters, once. */
const worth = (p) => { const t = p.toLowerCase(); const l = (x) => { const hit = new Set(); const rest = x.replace(FIRST, (m) => { hit.add(m); return ''; }); return hit.size * 3 + new Set(runs(rest)).size; }; return Math.min(l(t), l(t.replace(/@/g, 'a').replace(/0/g, 'o').replace(/3/g, 'e').replace(/[$5]/g, 's').replace(/[1!]/g, 'i'))); };
export const SHORTEST = 12;
export const strength = (p) => { if (!p) return [0, '']; if (p.length < SHORTEST) return [1, `At least ${SHORTEST} characters. Four words in a row work well`]; if (worth(p) < 9) return [1, 'Too easy to guess']; let n = Math.log2((/[a-z]/.test(p) ? 26 : 0) + (/[A-Z]/.test(p) ? 26 : 0) + (/\d/.test(p) ? 10 : 0) + (/[^\w]/.test(p) ? 20 : 0) || 1) * new Set(p).size; return n < 35 ? [1, 'Too easy to guess'] : n < 55 ? [2, 'Fair. Longer is better'] : n < 75 ? [3, 'Good'] : [4, 'Strong']; };

const cut = (id) => { const i = id.indexOf('|'); return [id.slice(0, i), id.slice(i + 1)]; };
/** What is saved for one row: its fields, links as keys, and its number here, so addresses keep working. */
const rowFor = (id) => { const [t, k] = cut(id); const r = plainRow(app.store, t, k); return r && { ...r, ID: app.store.byKey(t, k).ID }; };
const mark = (on) => { document.documentElement.dataset.saved = on ? 'yes' : 'no'; };
let dirty = new Set(); let flying = new Set(); let known = new Set(); let timer = null; let going = null;
export function watch() {
  if (SAMPLE) return; app.store.touched = (t, k) => { dirty.add(`${t}|${k}`); if (shared) recent.add(`${t}|${k}`); mark(false); clearTimeout(timer); timer = setTimeout(flush, WAIT); };
  addEventListener('beforeunload', (e) => { if (app.ui.unsaved) e.preventDefault(); });
}
/** Saves what is waiting. One at a time; what changes meanwhile goes in the next one. When it fails, the changes stay in line and app.ui.unsaved says why. */
export function flush() { clearTimeout(timer); return (going ??= save().finally(() => { going = null; })); }
async function save() {
  while (lib?.key && app.store && dirty.size) {
    flying = dirty; dirty = new Set();
    try {
      await lib.write(() => { const o = {}; for (const id of flying) { const r = rowFor(id); if (r || known.has(id)) o[id] = r; } return o; }, null, shared ? async (got) => ({ 'sync-touched': [...new Set([...((await lib.kept('sync-touched')) ?? []), ...Object.keys(got)])] }) : null);
      for (const id of flying) if (app.store?.byKey(...cut(id))) known.add(id); else known.delete(id); flying = new Set(); app.ui.savedAt = Date.now(); if (!dirty.size) mark(true); if (app.ui.unsaved) { app.ui.unsaved = null; redraw(); }
    } catch (e) {
      dirty = new Set([...flying, ...dirty]); flying = new Set();
      if (e.name === 'Stale' && !app.ui.unsaved) { await again(); continue; }
      console.error(e); app.ui.unsaved = e.name === 'Full' ? 'This device is out of room.' : 'The browser would not save it.'; redraw(); timer = setTimeout(flush, AGAIN); return;
    }
  }
}
/** Rows another window saved. What is being changed here right now wins, because it is saved after. */
function other(rows) { if (!app.store) return; const mine = Object.fromEntries(Object.entries(rows).filter(([id]) => !flying.has(id) && !dirty.has(id))); applyRows(app.store, mine); for (const [id, r] of Object.entries(rows)) { if (r) known.add(id); else known.delete(id); if (shared) recent.add(id); } app.store.changed(null); }
/** This window slept while another moved on: read everything again. */
async function again() { const rows = await lib.load(); const o = Object.fromEntries(rows); for (const id of known) if (!rows.has(id)) o[id] = null; other(o); }
async function stale(why) { if (why === 'folded') return; if (why === 'locked') await flush().catch(() => {}); if (!app.ui.unsaved) { console.info(`Opening again: another window said ${why}.`); location.reload(); } }

export const isOpen = () => !!lib?.key;
/* Keeping your devices in step (ui/devices.js). What was written here is noted in the same step as the write, so stopping anywhere forgets nothing. */
let shared = false; let recent = new Set(); export const share = (on) => { shared = on; };
/** Everything written here since the last time, in any window: a Set of "Table|Key". It is asked for again until told() says it was sent on. */
export async function touched() { await flush(); const l = new Set(await lib.shift('sync-touched', 'sync-moving')); return l; }
export const justNow = () => { const r = recent; recent = new Set(); return r; }; export const told = () => lib.keep('sync-moving', null);
/** Saves rows that came from another device, which are nothing to tell it. */
export async function putIn(ids) { if (!ids.length) return; await lib.write(() => Object.fromEntries(ids.map((id) => [id, rowFor(id)]).filter(([id, r]) => r || known.has(id)))); for (const id of ids) if (app.store?.byKey(...cut(id))) known.add(id); else known.delete(id); app.store?.changed(null); }
/** Opens a library one of your other devices keeps in a folder or a cloud. False when the password is wrong. */
export async function join(file, secret) { const ok = await (await library()).join(file, secret); if (ok) navigator.storage?.persist?.().catch(() => { /* the browser decides */ }); return ok; }

/** Puts your rows on top of the ready-made ones. Returns { count, damaged }. */
export async function restore() {
  if (SAMPLE) return { count: 0, damaged: [] }; const rows = await lib.load(); const o = Object.fromEntries(rows); const m = matchCopy(app.store, o).rows; known = new Set(rows.keys());
  // A list that now comes with the app under another name: keep yours under the new one.
  const moved = {}; for (const id of rows.keys()) if (!(id in m)) moved[id] = null; for (const id of Object.keys(m)) if (!rows.has(id)) moved[id] = m[id];
  const count = applyRows(app.store, m); if (Object.keys(moved).length) { await lib.write(moved); for (const [id, r] of Object.entries(moved)) if (r) known.add(id); else known.delete(id); } return { count, damaged: lib.damaged };
}
/** How much room it takes and how much is left, as the browser tells it. */
export async function room() { const e = await navigator.storage?.estimate?.(); return { used: e?.usage ?? null, left: e?.quota ? e.quota - e.usage : null, kept: await navigator.storage?.persisted?.() ?? null }; }

/* Your own recordings and papers too big for a row: sealed one by one in the library's file store (ui/files.js). In the sample family nothing is kept, so they wait in memory. */
const pretend = new Map();
export async function putFile(id, bytes) { if (SAMPLE) { pretend.set(id, bytes); return; } if (!lib?.key) throw new Error('Your library is locked.'); try { await lib.putFile(id, bytes); } catch (e) { throw e.name === 'Full' ? new Error('This device is out of room.') : e; } }
export async function getFile(id) { return SAMPLE ? pretend.get(id) ?? null : lib?.key ? lib.getFile(id) : null; }
export async function dropFile(id) { if (SAMPLE) pretend.delete(id); else if (lib?.key) await lib.dropFile(id); }
export async function fileIds() { return SAMPLE ? [...pretend.keys()] : lib?.key ? lib.fileIds() : []; }
/** Files go in a copy as text, so together they may not be larger than this. */
const FILE = '_files|'; const COPY_MOST = 250e6; const b64 = async (u) => { const l = []; for (let i = 0; i < u.length; i += 24576) l.push(btoa(String.fromCharCode(...u.subarray(i, i + 24576)))); return l.join(''); }; const un64 = (t) => Uint8Array.from(atob(t), (c) => c.charCodeAt(0));
/** What the last copy held besides rows: { files, left }. left did not fit. */
export let copyHeld = { files: 0, left: 0 };

/** One encrypted file with everything, opened only by the password you pick for it. */
export async function exportFile(password) { const s = app.store; const all = {}; for (const [n, d] of s.data) for (const r of d.rows.values()) all[`${n}|${r.Key}`] = plainRow(s, n, r.Key); const rows = Object.keys(all).length; let size = 0; copyHeld = { files: 0, left: 0 }; for (const id of await fileIds()) { const f = await getFile(id).catch(() => null); if (!f || size + f.length > COPY_MOST) { copyHeld.left++; continue; } size += f.length; copyHeld.files++; all[FILE + id] = await b64(f); } return sealFile(password, { rows, savedAt: Date.now() }, all); }
/** Opens a copy to look at it. Nothing changes here yet: { rows, savedAt, plan } says what it would do. */
export async function readExport(text, password) { const { head, body: all } = await openFile(password, text); heldFiles = {}; for (const [k, v] of Object.entries(all ?? {})) if (k.startsWith(FILE) && typeof v === 'string') heldFiles[k.slice(FILE.length)] = v; const body = cleanCopy(all); if (!Object.keys(body).length && Object.keys(all ?? {}).length) throw new Error('That copy holds nothing Seymour can read. Nothing here was touched.'); return { rows: body, savedAt: Number.isFinite(head.savedAt) ? head.savedAt : null, plan: compareCopy(app.store, body), other: (keep) => compareCopy(app.store, body, { keep }) }; }
let heldFiles = {}; let held = null; // the same step in the sample library, where nothing is kept
const keepOwn = async (n, v) => { if (SAMPLE) held = { ...held, [n]: v }; else await lib.keep(n, v); }; const kept = async (n) => (SAMPLE ? held?.[n] ?? null : lib?.key ? lib.kept(n) : null);
/** Puts it in place. What was here is kept first, locked with your key, so it can come back even after a restart. */
export async function putBack(plan, label) {
  await keepOwn('before', { at: Date.now(), label, rows: keepBefore(app.store, plan) }); if (!(await kept('before'))) throw new Error('Seymour could not keep what is here first, so nothing was changed.');
  const batch = openCopy(app.store, plan, label); await keepOwn('before-step', batch ? app.store.get('ChangeBatches', batch)?.Key ?? null : null); await flush();
  const have = new Set(await fileIds()); let no = 0; for (const [id, t] of Object.entries(heldFiles)) if (!have.has(id)) try { await putFile(id, un64(t)); } catch { no++; } heldFiles = {}; if (no) throw new Error(`The records are in place, but ${no} of the recordings did not fit on this device.`); return batch;
}
/** The last time a copy was opened: { at, label, count }, or null. */
export async function lastOpened() { try { const x = await kept('before'); if (!x) return null; const step = await kept('before-step'); if (step && app.store.byKey('ChangeBatches', step)?.UndoneAt) return null; return { at: x.at, label: x.label, count: Object.keys(x.rows).length }; } catch { return null; } }
/** Everything the copy wrote over goes back to how it was before. What the copy added goes away again. */
export async function takeBack() { const x = await kept('before'); if (!x) return 0; applyRows(app.store, x.rows); for (const id of Object.keys(x.rows)) dirty.add(id); await keepOwn('before', null); await flush(); app.store.changed(null); return Object.keys(x.rows).length; }
