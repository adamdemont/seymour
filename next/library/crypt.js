// The library's lock and its sealed boxes. A random library key encrypts everything (AES-256-GCM); the password and the
// recovery code each wrap that key with a key made by Argon2id (64 MiB, 3 passes: docs/sync.md, "Encryption"). Changing the
// password wraps the same key again, so nothing else is encrypted again. The password never leaves this file's callers.
import { argon2id } from 'hash-wasm';

const enc = new TextEncoder(); const dec = new TextDecoder();
export const KDF = Object.freeze({ name: 'argon2id', memory: 65536, passes: 3, lanes: 1 });
export const random = (n) => crypto.getRandomValues(new Uint8Array(n));

/** The key a password makes. Settings come from the lock itself, so a later version can raise them; weaker ones are refused, and so are ones so big that a hostile copy could freeze the device. */
async function keyFrom(secret, salt, kdf) {
  if (kdf?.name !== 'argon2id' || !(kdf.memory >= 19456) || !(kdf.passes >= 2) || !(kdf.memory <= 262144) || !(kdf.passes <= 10) || !(kdf.lanes >= 1 && kdf.lanes <= 4) || !Number.isInteger(kdf.lanes)) throw new Error('This lock was made in a way this version does not accept.');
  const raw = await argon2id({ password: secret.normalize('NFKC'), salt, memorySize: kdf.memory, iterations: kdf.passes, parallelism: kdf.lanes, hashLength: 32, outputType: 'binary' });
  const key = await crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt', 'decrypt']); raw.fill(0); return key;
}
const through = (bytes, T) => new ReadableStream({ start(c) { c.enqueue(bytes); c.close(); } }).pipeThrough(new T('gzip'));
const zip = async (bytes) => new Uint8Array(await new Response(through(bytes, CompressionStream)).arrayBuffer());
/** A small file can hold a huge one. No text here is ever longer than this, so past it the reading stops instead of filling the memory. */
export const MOST = 5e8;
export async function unzip(bytes, most = MOST) { const l = []; let n = 0; const r = through(bytes, DecompressionStream).getReader(); for (;;) { const { done, value } = await r.read(); if (done) break; n += value.length; if (n > most) { r.cancel().catch(() => {}); throw new RangeError('Too big to open.'); } l.push(value); } const out = new Uint8Array(n); let at = 0; for (const x of l) { out.set(x, at); at += x.length; } return out; }

/** Seals bytes. `about` names what this is (which library, which page, which version), so one box can't stand in for another. */
export async function sealBytes(key, about, bytes) { const iv = random(12); return { iv, data: new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: enc.encode(about) }, key, bytes)) }; }
export async function openBytes(key, about, box) { return new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: box.iv, additionalData: enc.encode(about) }, key, box.data)); }
/** The same for anything JSON can hold, made smaller first. */
export const seal = async (key, about, value) => sealBytes(key, about, await zip(enc.encode(JSON.stringify(value))));
export const unseal = async (key, about, box) => JSON.parse(dec.decode(await unzip(await openBytes(key, about, box))));

async function wrap(raw, secret, about) { const salt = random(16); return { kdf: { ...KDF }, salt, ...(await sealBytes(await keyFrom(secret, salt, KDF), about, raw)) }; }
const unwrap = async (w, secret, about) => openBytes(await keyFrom(secret, w.salt, w.kdf), about, w);
const useKey = (raw) => crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt', 'decrypt']);

const LETTERS = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
/** 24 letters and numbers nobody mixes up on paper: about 119 bits. */
export function newCode() { const l = []; while (l.length < 24) { const b = random(1)[0]; if (b < 248) l.push(LETTERS[b % 31]); } return l.join('').replace(/(.{4})(?=.)/g, '$1-'); }
export const tidyCode = (c) => String(c).toUpperCase().replace(/[^0-9A-Z]/g, '').replace(/(.{4})(?=.)/g, '$1-');

/** A new lock and its key. */
export async function newLock(password, code, library) {
  const raw = random(32); try { return { key: await useKey(raw), lock: { version: 1, library, pass: await wrap(raw, password, `${library}|pass`), code: await wrap(raw, tidyCode(code), `${library}|code`), madeAt: Date.now() } }; } finally { raw.fill(0); }
}
/** The raw key, or null when neither the password nor the recovery code opens it. */
async function openRaw(lock, secret) {
  if (!secret) return null;
  try { return await unwrap(lock.pass, secret, `${lock.library}|pass`); } catch (e) { if (e.name !== 'OperationError') throw e; }
  const code = tidyCode(secret); if (code.length !== 29) return null;
  try { return await unwrap(lock.code, code, `${lock.library}|code`); } catch (e) { if (e.name !== 'OperationError') throw e; return null; }
}
export async function openLock(lock, secret) { const raw = await openRaw(lock, secret); if (!raw) return null; try { return await useKey(raw); } finally { raw.fill(0); } }
/** The lock with a new password, or a new recovery code. Needs the old password or the code. Null when that is wrong. */
export async function changeLock(lock, secret, { password = null, code = null }) {
  const raw = await openRaw(lock, secret); if (!raw) return null;
  try { return { ...lock, ...(password === null ? {} : { pass: await wrap(raw, password, `${lock.library}|pass`) }), ...(code === null ? {} : { code: await wrap(raw, tidyCode(code), `${lock.library}|code`) }), changedAt: Date.now() }; } finally { raw.fill(0); }
}

const b64 = (u) => { let s = ''; for (let i = 0; i < u.length; i += 8192) s += String.fromCharCode(...u.subarray(i, i + 8192)); return btoa(s); };
const un64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
/** A lock or a sealed box as plain JSON, and back: bytes become { b64 }. */
export const lockOut = (x) => (x instanceof Uint8Array ? { b64: b64(x) } : x && typeof x === 'object' ? Object.fromEntries(Object.entries(x).map(([k, v]) => [k, lockOut(v)])) : x);
export const lockIn = (x) => (x && typeof x === 'object' ? (typeof x.b64 === 'string' ? un64(x.b64) : Object.fromEntries(Object.entries(x).map(([k, v]) => [k, lockIn(v)]))) : x);
/** One file with everything, opened only by the password picked for it. */
export async function sealFile(password, head, body) {
  const salt = random(16); const h = { format: 'seymour-export', version: 2, ...head, kdf: { ...KDF }, salt: b64(salt), method: 'AES-256-GCM, gzip' };
  const box = await seal(await keyFrom(password, salt, KDF), JSON.stringify(h), body); return JSON.stringify({ ...h, iv: b64(box.iv), data: b64(box.data) });
}
export class NotACopy extends Error {}
export async function openFile(password, text) {
  let f; try { f = JSON.parse(text); } catch { throw new NotACopy("That file isn't a Seymour copy, or part of it is missing."); }
  if (f?.format !== 'seymour-export' || [f.salt, f.iv, f.data].some((x) => typeof x !== 'string' || !x)) throw new NotACopy("That file isn't a Seymour copy."); if (f.version > 2) throw new NotACopy('A newer Seymour made this copy. Update this one first.');
  const wrong = () => new NotACopy("That password doesn't open this file, or the file was changed. Nothing here was touched.");
  let salt; let iv0; let box; try { [salt, iv0, box] = [f.salt, f.iv, f.data].map(un64); } catch { throw new NotACopy('Part of that file is damaged. Try another copy of it.'); }
  if (f.version === 1) { // made by the prototype
    const base = await crypto.subtle.importKey('raw', enc.encode(password.normalize('NFKC')), 'PBKDF2', false, ['deriveKey']); const k = await crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: 600000 }, base, { name: 'AES-GCM', length: 256 }, false, ['decrypt']);
    try { return { head: f, body: JSON.parse(dec.decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: iv0 }, k, box))) }; } catch { throw wrong(); }
  }
  const { iv: _, data: __, ...h } = f; let k; try { k = await keyFrom(password, salt, f.kdf); } catch { throw new NotACopy('That file was locked in a way this version does not accept, so it was not opened.'); } try { return { head: h, body: await unseal(k, JSON.stringify(h), { iv: iv0, data: box }) }; } catch { throw wrong(); }
}
