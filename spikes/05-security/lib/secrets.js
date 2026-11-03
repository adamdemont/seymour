// @ts-nocheck: Phase 1 code, proven by its tests; typed as it is touched.
// The device's encrypted store (docs/security.md, "Secrets on the device").
//
// Holds what must never be in the library, the cloud folder, a backup or a log: cloud
// sign-ins, your own API keys, and the unlocked key of each encrypted library. It lives
// in its own IndexedDB database, so clearing or replacing a library never touches it,
// and works the same in the page and in workers.
//
// Everything is encrypted with AES-256-GCM under a key the browser makes for this device
// and marks non-extractable: Seymour can use it, but no script, Seymour's included, can
// read it out. Each entry's name is bound into its encryption, so entries can't be
// swapped. What this protects against: someone reading the browser's files, a copied
// profile, a browser extension or support tool that dumps storage. What it doesn't: code
// running as Seymour on the page, which could ask the key to decrypt. Keeping such code
// out is the sanitizer's and the Content Security Policy's job.
//
// Library keys are stored as non-extractable keys themselves, not as bytes, so even
// Seymour can't read them back out; changing a passphrase asks for the current one.

const DB_NAME = 'seymour-secrets';
const encoder = new TextEncoder();
const decoder = new TextDecoder();

function request(r) {
  return new Promise((resolve, reject) => {
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
}

function done(tx) {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error || new Error('Aborted'));
  });
}

function openDb(name) {
  const r = indexedDB.open(name, 1);
  r.onupgradeneeded = () => {
    r.result.createObjectStore('keys');
    r.result.createObjectStore('items');
  };
  return request(r);
}

const bound = (id) => encoder.encode(`seymour-secret\n${id}`);

// The device key, made once. Two contexts opening the store at the same moment agree on
// one key: add() refuses a second, and the loser reads the winner's.
async function deviceKey(db) {
  const existing = await request(db.transaction('keys').objectStore('keys').get('device'));
  if (existing) return existing;
  const made = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
  try {
    const tx = db.transaction('keys', 'readwrite');
    tx.objectStore('keys').add(made, 'device');
    await done(tx);
    return made;
  } catch (e) {
    if (e?.name !== 'ConstraintError') throw e;
    return request(db.transaction('keys').objectStore('keys').get('device'));
  }
}

export async function openSecrets({ name = DB_NAME } = {}) {
  const db = await openDb(name);
  const key = await deviceKey(db);
  const items = (mode = 'readonly') => db.transaction('items', mode).objectStore('items');
  const keys = (mode = 'readonly') => db.transaction('keys', mode).objectStore('keys');

  return {
    // A saved value (anything JSON can hold), or null. An entry that no longer decrypts
    // (its key is gone, or it was altered) is removed and reads as null: for a sign-in,
    // that means "connect again".
    async get(id) {
      const record = await request(items().get(id));
      if (!record) return null;
      try {
        const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: record.iv, additionalData: bound(id) }, key, record.data);
        return JSON.parse(decoder.decode(plain));
      } catch {
        await request(items('readwrite').delete(id));
        return null;
      }
    },
    async set(id, value) {
      const iv = crypto.getRandomValues(new Uint8Array(12));
      const data = await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: bound(id) }, key, encoder.encode(JSON.stringify(value)));
      await request(items('readwrite').put({ iv, data }, id));
    },
    async delete(id) {
      await request(items('readwrite').delete(id));
      await request(keys('readwrite').delete(`key:${id}`));
    },
    async ids() {
      return (await request(items().getAllKeys())).map(String);
    },
    // An unlocked library key. It must be non-extractable, so it can only ever be used.
    async setKey(id, cryptoKey) {
      if (!(cryptoKey instanceof CryptoKey) || cryptoKey.extractable) throw new TypeError('Only non-extractable keys can be saved.');
      await request(keys('readwrite').put(cryptoKey, `key:${id}`));
    },
    async getKey(id) {
      return (await request(keys().get(`key:${id}`))) || null;
    },
    // Everything, for "Disconnect and forget this device". The device key goes too, so
    // anything left behind anywhere can never be read.
    async clear() {
      const tx = db.transaction(['items', 'keys'], 'readwrite');
      tx.objectStore('items').clear();
      tx.objectStore('keys').clear();
      await done(tx);
      db.close();
    },
    close() { db.close(); },
  };
}
