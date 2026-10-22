// A library's library.json: which library this is, and how it's locked.
//
// Several libraries can share one Seymour folder ("Personal", "Work"...). Each has a
// random id that every one of its files carries, so files can never be mixed up between
// libraries even if folders are renamed or copied.

import { createEncryption, openEncryption, ARGON2_DEFAULTS } from './codec.js';

const enc = (o) => new TextEncoder().encode(JSON.stringify(o, null, 2));
const dec = (b) => JSON.parse(new TextDecoder().decode(b));

const randomId = () => Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join('');

export class LibraryExists extends Error {
  constructor() { super('A library with that name already exists.'); this.name = 'LibraryExists'; }
}

// cloud: a library-scoped cloud (provider.library(name)).
export async function readLibrary(cloud) {
  const info = dec(await cloud.read('library.json'));
  if (info.app !== 'Seymour') throw new Error("This folder doesn't hold a Seymour library.");
  if (info.format > 1) throw new Error('This library was made by a newer Seymour. Update Seymour to open it.');
  return info;
}

export async function createLibrary(cloud, { name, passphrase = '', kdf = ARGON2_DEFAULTS }) {
  const id = randomId();
  let key = null;
  let encryption = null;
  if (passphrase) ({ params: encryption, key } = await createEncryption(passphrase, id, kdf));
  const info = { app: 'Seymour', format: 1, id, name, created: new Date().toISOString(), encryption };
  try {
    await cloud.write('library.json', enc(info), { ifAbsent: true });
  } catch (e) {
    if (e.name === 'Conflict') throw new LibraryExists();
    throw e;
  }
  return { info, key };
}

// Returns the library's key (null when it isn't locked); throws WrongPassphrase.
export async function unlockLibrary(info, passphrase) {
  if (!info.encryption) return null;
  return openEncryption(passphrase, info.id, info.encryption);
}
