// The library's lock and its sealed boxes. A random library key encrypts everything (AES-256-GCM); the password and the
// recovery code each wrap that key with a key made by Argon2id (64 MiB, 3 passes: docs/sync.md, "Encryption"). Changing the
// password wraps the same key again, so nothing else is encrypted again. The password never leaves this file's callers.
import { argon2id } from 'hash-wasm';

const enc = new TextEncoder(); const dec = new TextDecoder();
export const KDF = Object.freeze({ name: 'argon2id', memory: 65536, passes: 3, lanes: 1 });
export const random = (n) => crypto.getRandomValues(new Uint8Array(n));

/** The key a password makes. Settings come from the lock itself, so a later version can raise them; weaker ones are refused. */
async function keyFrom(secret, salt, kdf) {
  if (kdf?.name !== 'argon2id' || !(kdf.memory >= 19456) || !(kdf.passes >= 2) || kdf.memory > 1048576 || kdf.passes > 20) throw new Error('This lock was made in a way this version does not accept.');
  const raw = await argon2id({ password: secret.normalize('NFKC'), salt, memorySize: kdf.memory, iterations: kdf.passes, parallelism: kdf.lanes, hashLength: 32, outputType: 'binary' });
  const key = await crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt', 'decrypt']); raw.fill(0); return key;
}
const zip = async (bytes, T) => new Uint8Array(await new Response(new ReadableStream({ start(c) { c.enqueue(bytes); c.close(); } }).pipeThrough(new T('gzip'))).arrayBuffer());

/** Seals bytes. `about` names what this is (which library, which page, which version), so one box can't stand in for another. */
export async function sealBytes(key, about, bytes) { const iv = random(12); return { iv, data: new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: enc.encode(about) }, key, bytes)) }; }
export async function openBytes(key, about, box) { return new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: box.iv, additionalData: enc.encode(about) }, key, box.data)); }
/** The same for anything JSON can hold, made smaller first. */
export const seal = async (key, about, value) => sealBytes(key, about, await zip(enc.encode(JSON.stringify(value)), CompressionStream));
export const unseal = async (key, about, box) => JSON.parse(dec.decode(await zip(await openBytes(key, about, box), DecompressionStream)));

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
/** One file with everything, opened only by the password picked for it. */
export async function sealFile(password, head, body) {
  const salt = random(16); const h = { format: 'seymour-export', version: 2, ...head, kdf: { ...KDF }, salt: b64(salt), method: 'AES-256-GCM, gzip' };
  const box = await seal(await keyFrom(password, salt, KDF), JSON.stringify(h), body); return JSON.stringify({ ...h, iv: b64(box.iv), data: b64(box.data) });
}
export class NotACopy extends Error {}
export async function openFile(password, text) {
  let f; try { f = JSON.parse(text); } catch { throw new NotACopy("That file isn't a Seymour copy, or part of it is missing."); }
  if (f?.format !== 'seymour-export' || !f.salt || !f.iv || !f.data) throw new NotACopy("That file isn't a Seymour copy."); if (f.version > 2) throw new NotACopy('A newer Seymour made this copy. Update this one first.');
  const wrong = () => new NotACopy("That password doesn't open this file, or the file was changed. Nothing here was touched.");
  if (f.version === 1) { // made by the prototype
    const base = await crypto.subtle.importKey('raw', enc.encode(password.normalize('NFKC')), 'PBKDF2', false, ['deriveKey']); const k = await crypto.subtle.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt: un64(f.salt), iterations: 600000 }, base, { name: 'AES-GCM', length: 256 }, false, ['decrypt']);
    try { return { head: f, body: JSON.parse(dec.decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: un64(f.iv) }, k, un64(f.data)))) }; } catch { throw wrong(); }
  }
  const { iv, data, ...h } = f; const k = await keyFrom(password, un64(f.salt), f.kdf); try { return { head: h, body: await unseal(k, JSON.stringify(h), { iv: un64(iv), data: un64(data) }) }; } catch { throw wrong(); }
}
