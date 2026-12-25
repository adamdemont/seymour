// The lock. Your changes are kept on this device, encrypted with a key only your password (or recovery code) can open.
// PBKDF2-SHA256 turns the password into a key that unwraps a random library key; AES-GCM encrypts the changes.
import { app } from './base.js';
import { applyRows, compareCopy, keepBefore, matchCopy, openCopy, plainRow } from '../core/backup.js';

const DB = 'seymour-prototype'; const ROUNDS = 600000; const enc = new TextEncoder(); const dec = new TextDecoder(); let mem = {}; let idb = null;
const open = () => (idb ??= new Promise((ok) => { try { const r = indexedDB.open(DB, 1); r.onupgradeneeded = () => r.result.createObjectStore('kv'); r.onsuccess = () => ok(r.result); r.onerror = () => ok(null); } catch { ok(null); } }));
const tx = async (mode, f) => { const d = await open(); if (!d) return null; return new Promise((ok) => { try { const t = d.transaction('kv', mode); const r = f(t.objectStore('kv')); t.oncomplete = () => ok(r?.result ?? null); t.onerror = () => ok(null); } catch { ok(null); } }); };
export const get = async (k) => (await tx('readonly', (s) => s.get(k))) ?? mem[k] ?? null;
export const put = async (k, v) => { mem[k] = v; await tx('readwrite', (s) => s.put(v, k)); };
export const wipe = async () => { mem = {}; await tx('readwrite', (s) => s.clear()); };
const rnd = (n) => crypto.getRandomValues(new Uint8Array(n));
async function keyFrom(secret, salt) { const base = await crypto.subtle.importKey('raw', enc.encode(secret.normalize('NFKC')), 'PBKDF2', false, ['deriveKey']); return crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: ROUNDS }, base, { name: 'AES-GCM', length: 256 }, false, ['wrapKey', 'unwrapKey', 'encrypt', 'decrypt']); }
const wrap = async (lib, secret) => { const salt = rnd(16); const iv = rnd(12); return { salt, iv, key: await crypto.subtle.wrapKey('raw', lib, await keyFrom(secret, salt), { name: 'AES-GCM', iv }) }; };
const unwrap = async (w, secret, keep = false) => crypto.subtle.unwrapKey('raw', w.key, await keyFrom(secret, w.salt), { name: 'AES-GCM', iv: w.iv }, { name: 'AES-GCM' }, keep, ['encrypt', 'decrypt']);
export const newCode = () => { const a = '23456789ABCDEFGHJKMNPQRSTUVWXYZ'; const l = []; while (l.length < 24) { const b = rnd(1)[0]; if (b < 248) l.push(a[b % 31]); } return l.join('').replace(/(.{4})(?=.)/g, '$1-'); };
const tidy = (c) => c.toUpperCase().replace(/[^0-9A-Z]/g, '').replace(/(.{4})(?=.)/g, '$1-');
let key = null;
export const hasLock = async () => !!(await get('lock'));
export async function setup(password, code) { const lib = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, true, ['encrypt', 'decrypt']); await put('lock', { v: 1, pass: await wrap(lib, password), code: await wrap(lib, code), at: Date.now() }); await put('data', null); key = await crypto.subtle.importKey('raw', await crypto.subtle.exportKey('raw', lib), 'AES-GCM', false, ['encrypt', 'decrypt']); }
export async function unlock(secret, stay = false) { const l = await get('lock'); for (const [w, s] of [[l.pass, secret], [l.code, tidy(secret)]]) { try { key = await unwrap(w, s); if (stay) await put('stay', { key, until: Date.now() + 8 * 36e5 }); return true; } catch { /* not this one */ } } return false; }
/** When "stay open for 8 hours" runs out, or 0 when it wasn't asked for. */
export const stayUntil = async () => (await get('stay'))?.until ?? 0;
export async function stayed() { const s = await get('stay'); if (s?.key && s.until > Date.now()) { key = s.key; return true; } return false; }
export async function changePassword(old, next) { const l = await get('lock'); let lib; try { lib = await unwrap(l.pass, old, true); } catch { return false; } await put('lock', { ...l, pass: await wrap(lib, next) }); return true; }
/** Locks without reloading: saves what's waiting, then forgets the key. */
export async function shut() { await put('stay', null); try { await flush(); } finally { key = null; app.store = null; saved = {}; } }
export async function lock() { await flush(); await put('stay', null); key = null; location.reload(); }
export const strength = (p) => { if (!p) return [0, '']; let n = Math.log2((/[a-z]/.test(p) ? 26 : 0) + (/[A-Z]/.test(p) ? 26 : 0) + (/\d/.test(p) ? 10 : 0) + (/[^\w]/.test(p) ? 20 : 0) || 1) * new Set(p).size; if (/^(password|seymour|12345|qwerty|letmein)/i.test(p)) n = 5; return n < 35 ? [1, 'Too easy to guess'] : n < 55 ? [2, 'Fair. Longer is better'] : n < 75 ? [3, 'Good'] : [4, 'Strong']; };

const seal = async (k, text) => { const iv = rnd(12); return { iv, data: await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, k, enc.encode(text)) }; };
const unseal = async (k, b) => dec.decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b.iv }, k, b.data));
// Only rows you changed are saved, with links written as keys, so a new version of the sample family never breaks yours.
let dirty = new Map(); let timer = null;
const plain = (table, k) => plainRow(app.store, table, k);
export function watch() { app.store.touched = (t, k) => { dirty.set(`${t}|${k}`, [t, k]); clearTimeout(timer); timer = setTimeout(flush, 600); }; }
let saved = {};
export async function flush() { clearTimeout(timer); if (!key || !dirty.size) return; for (const [id, [t, k]] of dirty) saved[id] = plain(t, k); dirty = new Map(); await put('data', await seal(key, JSON.stringify(saved))); app.ui.savedAt = Date.now(); }
export async function restore() { const b = await get('data'); if (!b || !key) return 0; try { saved = JSON.parse(await unseal(key, b)); } catch { return -1; } return apply(saved); }
export const apply = (o) => applyRows(app.store, matchCopy(app.store, o).rows);
const b64 = (b) => { let s = ''; const u = new Uint8Array(b); for (let i = 0; i < u.length; i += 8192) s += String.fromCharCode(...u.subarray(i, i + 8192)); return btoa(s); }; const un64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
/** One encrypted file with everything, opened only by the password you pick for it. */
export async function exportFile(password) { const s = app.store; const salt = rnd(16); const k = await keyFrom(password, salt); const all = {}; for (const [n, d] of s.data) for (const r of d.rows.values()) all[`${n}|${r.Key}`] = plain(n, r.Key); const b = await seal(k, JSON.stringify(all)); return JSON.stringify({ format: 'seymour-export', version: 1, method: 'AES-256-GCM, key from PBKDF2-SHA256', iterations: ROUNDS, salt: b64(salt), iv: b64(b.iv), rows: Object.keys(all).length, savedAt: Date.now(), data: b64(b.data) }); }
/** Opens a copy to look at it. Nothing changes here yet: { rows, savedAt, plan } says what it would do. */
export async function readExport(text, password) {
  let f; try { f = JSON.parse(text); } catch { throw new Error("That file isn't a Seymour copy, or part of it is missing."); } if (f?.format !== 'seymour-export' || !f.salt || !f.iv || !f.data) throw new Error("That file isn't a Seymour copy."); if (f.version > 1) throw new Error('A newer Seymour made this copy. Update this one first.');
  const k = await keyFrom(password, un64(f.salt)); let t; try { t = await unseal(k, { iv: un64(f.iv), data: un64(f.data) }); } catch { throw new Error("That password doesn't open this file. Nothing was changed."); } const rows = JSON.parse(t); return { rows, savedAt: f.savedAt ?? null, plan: compareCopy(app.store, rows), other: (keep) => compareCopy(app.store, rows, { keep }) };
}
/** Puts it in place. What was here is kept first, locked with your key, so it can come back even after a restart. */
export async function putBack(plan, label) {
  const b = await seal(key, JSON.stringify({ at: Date.now(), label, rows: keepBefore(app.store, plan) })); await put('before', b); if (!(await get('before'))) throw new Error('Seymour could not keep what is here first, so nothing was changed.');
  const batch = openCopy(app.store, plan, label); await put('before-step', batch ? app.store.get('ChangeBatches', batch)?.Key ?? null : null); await flush(); return batch;
}
/** The last time a copy was opened: { at, label, count }, or null. */
export async function lastOpened() { const b = await get('before'); if (!b || !key) return null; const step = await get('before-step'); if (step && app.store.byKey('ChangeBatches', step)?.UndoneAt) return null; try { const x = JSON.parse(await unseal(key, b)); return { at: x.at, label: x.label, count: Object.keys(x.rows).length }; } catch { return null; } }
/** Everything the copy wrote over goes back to how it was before. What the copy added goes away again. */
export async function takeBack() { const b = await get('before'); if (!b) return 0; const x = JSON.parse(await unseal(key, b)); applyRows(app.store, x.rows); for (const id of Object.keys(x.rows)) { const i = id.indexOf('|'); dirty.set(id, [id.slice(0, i), id.slice(i + 1)]); } await put('before', null); await flush(); app.store.changed(null); return Object.keys(x.rows).length; }
