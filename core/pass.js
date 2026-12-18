// A Seymour pass (income plan M15, decided December 15; docs/decisions/0007): proof that
// someone paid for a plan, checked on the device with no account and no call home. A pass is
// two parts, each base64url: what it says (JSON: v, id, plan, iat, exp) and Seymour's ECDSA
// P-256 signature of those bytes. It holds a random ID, the plan and when it ends: never an
// email address, a name or anything about a payment. Nothing reads it yet: every module is
// free, no pass is sold, and no public key is published (PUBLIC_KEYS is empty, so no pass
// checks out). The relay will check the same pass for Plus's server-run extras.

import { GRACE_DAYS } from './plans.js';

/** Seymour's public keys, newest first, as JWKs: empty until passes are sold. @type {JsonWebKey[]} */
export const PUBLIC_KEYS = [];

const DAY = 86_400_000;
const PLAN_IDS = /** @type {const} */ (['supporter', 'plus']);

/** @param {string} s */
const fromB64url = (s) => {
  const b = atob(s.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(s.length / 4) * 4, '='));
  return Uint8Array.from(b, (c) => c.charCodeAt(0));
};
/** @param {Uint8Array} bytes */
export const toB64url = (bytes) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

/**
 * @typedef {{ v: 1, id: string, plan: 'supporter' | 'plus', iat: number, exp: number }} PassBody
 * id: 22 or more base64url characters, random; exp: when it ends (ms), or 0 for one that doesn't.
 */

/** What a pass says, if it says it properly (unchecked). @param {unknown} text @returns {{ body: PassBody, signed: Uint8Array, signature: Uint8Array } | null} */
export function readPass(text) {
  if (typeof text !== 'string' || text.length > 2000) return null;
  const parts = text.trim().split('.');
  if (parts.length !== 2 || !parts.every((p) => /^[A-Za-z0-9_-]+$/.test(p))) return null;
  try {
    const signed = fromB64url(parts[0]);
    const b = JSON.parse(new TextDecoder().decode(signed));
    const ok = b && b.v === 1 && typeof b.id === 'string' && /^[A-Za-z0-9_-]{22,64}$/.test(b.id) && PLAN_IDS.includes(b.plan)
      && Number.isSafeInteger(b.iat) && Number.isSafeInteger(b.exp) && b.exp >= 0 && (b.exp === 0 || b.exp > b.iat)
      && Object.keys(b).every((k) => ['v', 'id', 'plan', 'iat', 'exp'].includes(k)); // nothing else, so nothing personal can ride along
    return ok ? { body: /** @type {PassBody} */ (b), signed, signature: fromB64url(parts[1]) } : null;
  } catch {
    return null;
  }
}

/**
 * Whether a pass is Seymour's: signed by one of its keys. Its dates aren't checked here.
 * @param {string} text @param {JsonWebKey[]} [keys]
 * @returns {Promise<PassBody | null>}
 */
export async function checkPass(text, keys = PUBLIC_KEYS) {
  const p = readPass(text);
  if (!p || p.signature.length !== 64) return null;
  for (const jwk of keys) {
    try {
      const key = await crypto.subtle.importKey('jwk', jwk, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify']);
      if (await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, key, /** @type {BufferSource} */ (p.signature), /** @type {BufferSource} */ (p.signed))) return p.body;
    } catch { /* a key that can't be read checks nothing */ }
  }
  return null;
}

/**
 * The plan a pass gives now: its own until it ends, and for GRACE_DAYS after (a renewal that
 * hasn't gone through yet takes nothing away at once); otherwise free.
 * @param {string | null | undefined} text @param {number} now @param {JsonWebKey[]} [keys]
 * @returns {Promise<'free' | 'supporter' | 'plus'>}
 */
export async function planNow(text, now, keys = PUBLIC_KEYS) {
  if (!text) return 'free';
  const b = await checkPass(text, keys);
  if (!b || b.iat > now + DAY) return 'free';
  return b.exp === 0 || now < b.exp + GRACE_DAYS * DAY ? b.plan : 'free';
}

/**
 * Whether a module may be used on a plan: every module without the plus flag, on any plan.
 * @param {{ plus?: boolean }} m @param {'free' | 'supporter' | 'plus'} plan
 */
export const allowed = (m, plan) => !m.plus || plan === 'plus';
