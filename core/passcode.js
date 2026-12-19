// Lock Seymour (0.19): the passcode is never kept, only a slow hash of it (PBKDF2 with
// SHA-256 and a salt of its own), so what's on the device can't simply be read back as the
// passcode. Pure but for the Web Crypto every browser and Node has.

/** How many rounds: slow enough to make guessing dear, quick enough on a phone (about a third of a second). */
export const ROUNDS = 310_000;
/** The shortest passcode Seymour takes. */
export const SHORTEST = 4;

const hex = (/** @type {ArrayBuffer | Uint8Array} */ b) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');
const bytes = (/** @type {string} */ h) => new Uint8Array((h.match(/../g) ?? []).map((x) => parseInt(x, 16)));

/** The hash of a passcode with a salt (hex), as hex. @param {string} passcode @param {string} salt @param {number} [rounds] */
export async function hashPasscode(passcode, salt, rounds = ROUNDS) {
  const subtle = globalThis.crypto.subtle;
  const key = await subtle.importKey('raw', new TextEncoder().encode(passcode.normalize('NFC')), 'PBKDF2', false, ['deriveBits']);
  return hex(await subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: bytes(salt), iterations: rounds }, key, 256));
}

/** @typedef {{ v: 1, salt: string, hash: string, rounds: number, after: number, idle: number }} LockRecord after: minutes away before it locks again (0: as soon as it's away); idle: minutes on screen with no one using it before it locks (0: never) */
/** Minutes unused before it locks, for a record kept before the choice existed or a new passcode. */
export const IDLE = 15;

/** What's kept for a new passcode. @param {string} passcode @param {number} after @returns {Promise<LockRecord>} */
export async function makeRecord(passcode, after, rounds = ROUNDS, idle = IDLE) {
  const salt = hex(globalThis.crypto.getRandomValues(new Uint8Array(16)));
  return { v: 1, salt, hash: await hashPasscode(passcode, salt, rounds), rounds, after, idle };
}

/** Whether a passcode is the one kept. Compared whole, every character, so the time taken says nothing. @param {string} passcode @param {LockRecord} record */
export async function checkPasscode(passcode, record) {
  if (!record?.salt || !record.hash) return false;
  const h = await hashPasscode(passcode, record.salt, record.rounds ?? ROUNDS);
  if (h.length !== record.hash.length) return false;
  let diff = 0;
  for (let i = 0; i < h.length; i += 1) diff |= h.charCodeAt(i) ^ record.hash.charCodeAt(i);
  return diff === 0;
}

/** A record as read back from storage, or null when it isn't one. @param {unknown} v @returns {LockRecord | null} */
export function asRecord(v) {
  const r = /** @type {any} */ (v);
  return r && r.v === 1 && typeof r.salt === 'string' && typeof r.hash === 'string' && /^[0-9a-f]{64}$/.test(r.hash) ? { v: 1, salt: r.salt, hash: r.hash, rounds: Number(r.rounds) || ROUNDS, after: Number.isFinite(r.after) ? r.after : 5, idle: Number.isFinite(r.idle) && r.idle >= 0 ? r.idle : IDLE } : null;
}

/** How long to wait after this many wrong tries in a row (ms): nothing for the first four, then 30 seconds, doubling every five, at most an hour. @param {number} wrong */
export const waitAfter = (wrong) => (wrong < 5 ? 0 : Math.min(60 * 60_000, 30_000 * 2 ** Math.floor((wrong - 5) / 5)));
