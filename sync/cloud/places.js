// Cloud storage as places for libraries (sync/folder.js, Place): Google Drive, Dropbox,
// OneDrive and Box, each built with a library's sign-in (signin.js). Loaded on demand by
// the library worker and the page, so the page's first download doesn't carry them.

import { GoogleDrive } from './google.js';
import { Dropbox } from './dropbox.js';
import { OneDrive } from './onedrive.js';
import { Box } from './box.js';
import { signInFor, tokensFor } from './signin.js';

/** @typedef {GoogleDrive | Dropbox | OneDrive | Box} CloudPlace */
/** @type {Record<string, new (options: { tokens: import('./http.js').Tokens }) => CloudPlace>} */
const MAKERS = { google: GoogleDrive, dropbox: Dropbox, microsoft: OneDrive, box: Box };

/** @param {string} kind @param {import('./http.js').Tokens} tokens @returns {CloudPlace} */
export const cloudPlace = (kind, tokens) => new MAKERS[kind]({ tokens });

/** Who a fresh sign-in belongs to, for Settings. @param {string} kind @param {string} accessToken */
export const accountOf = (kind, accessToken) => cloudPlace(kind, { get: async () => accessToken }).account();

/** @type {{ key: string, place: CloudPlace } | null} */ let last = null;

/**
 * The cloud storage a library is signed in to, or null. The same place is kept between
 * syncs while the sign-in stays the same, so what it has found (Drive's and Box's folder
 * ids) needn't be looked up again.
 * @param {string} library
 * @param {Partial<import('./signin.js').Env>} [env]
 * @returns {Promise<CloudPlace | null>}
 */
export async function placeFor(library, env = {}) {
  const s = await signInFor(library, env);
  if (!s || !MAKERS[s.kind]) return null;
  const key = `${library}\n${s.kind}\n${s.connectedAt}`;
  if (last?.key !== key) last = { key, place: cloudPlace(s.kind, tokensFor(library, env)) };
  return last.place;
}
