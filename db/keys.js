// @ts-nocheck: Phase 1 code, proven by its tests; typed as it is touched.
// Keys: the id a synced row has on every device (docs/data-model.md, "Keys").
//
// A key is 22 characters: 128 bits in base64url. Rows that have a natural identity get a
// key derived from it, so two devices that add the same thing get the same key and their
// copies merge instead of doubling up. Everything else gets a random key.
//
// Uses Web Crypto, so it runs the same in the browser and in Node.

const encoder = new TextEncoder();

function base64url(bytes) {
  let binary = '';
  for (const b of bytes) binary += String.fromCharCode(b);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

// A key no other row will ever have.
export function randomKey() {
  return base64url(crypto.getRandomValues(new Uint8Array(16)));
}

// The same text always gives the same key: the first 128 bits of its SHA-256.
export async function derivedKey(text) {
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', encoder.encode(text.normalize('NFC'))));
  return base64url(digest.subarray(0, 16));
}

// What each kind of derived key is made from. Parts are joined with a newline, which
// can't appear in any of them.
export const keyFor = {
  // The feed's address, normalized by the fetcher (lowercase scheme and host, no
  // default port or #fragment), as it was when first added. The key stays the same if
  // the address later changes.
  feed: (feedUrl) => derivedKey(`feed\n${feedUrl}`),
  // An item from a feed: its feed's key and the item's id in that feed.
  item: (feedKey, externalId) => derivedKey(`item\n${feedKey}\n${externalId}`),
  // The key that follows one deleted for good, so a feed or item can come back under a
  // new key, the same on every device, while the old key stays deleted (feedKeyToAdd,
  // itemKeyToFetch).
  next: (deletedKey) => derivedKey(`next\n${deletedKey}`),
  // A title in the Entertainment tab: the source it was found in and its id there.
  title: (source, sourceId) => derivedKey(`title\n${source}\n${sourceId}`),
  // A category, subcategory or topic: its parent's key (none for a category) and its
  // name, ignoring case, so two devices that make "Networking" under the same
  // subcategory get one. If that key was deleted, or a renamed row already has it, the
  // app uses a random key instead (docs/sync.md, "Keys").
  category: (parentKey, name) => derivedKey(`category\n${parentKey ?? ''}\n${name.trim().toLowerCase()}`),
  tag: (name) => derivedKey(`tag\n${name.trim().toLowerCase()}`),
};

// Deletes are for good: a deleted row's key keeps its delete stamp in SyncClock, so a
// put for that key does nothing (docs/sync.md). These two find the key to use instead.
// deleteStampOf(key) returns a key's delete stamp, or null if it isn't deleted.

// The key for subscribing to an address. Deleting a feed for good leaves its key
// deleted, so subscribing to the same address again moves along to the next key that
// isn't. Every device finds the same one, so two devices that resubscribe still make one
// feed. (Starting fresh when resubscribing makes a new copy of the feed instead, with a
// random key, and moves the old one to the Trash.)
export async function feedKeyToAdd(feedUrl, deleteStampOf) {
  let key = await keyFor.feed(feedUrl);
  while (deleteStampOf(key) != null) key = await keyFor.next(key);
  return key;
}

// The key a fetched item goes in under, or null if it stays deleted.
//
// Fetching a deleted item again finds its delete stamp and skips it. Resubscribing with
// "restore deleted items" sets the feed's ForgiveDeletesBefore to that moment, and a
// delete older than that is forgiven: the item comes back under the next key. The old key
// stays deleted, so nothing about the merge changes, and every device works out the same
// next key, so copies fetched on two devices still merge. If the item is deleted again
// later, that delete is newer than the feed's stamp and holds, until another resubscribe
// forgives it and the item moves on one more key. A delete stamp is the oldest delete
// that reached the row (sync/merge.js), so every device makes the same choice.
export async function itemKeyToFetch(feedKey, externalId, forgiveDeletesBefore, deleteStampOf) {
  let key = await keyFor.item(feedKey, externalId);
  for (let stamp = deleteStampOf(key); stamp != null; stamp = deleteStampOf(key)) {
    if (!forgiveDeletesBefore || !(stamp < forgiveDeletesBefore)) return null;
    key = await keyFor.next(key);
  }
  return key;
}

// The same story from several feeds: 53 bits of the SHA-256 of its cleaned-up link
// (tracking parameters removed), small enough to be an ordinary JavaScript number.
export async function storyHash(cleanUrl) {
  const digest = await crypto.subtle.digest('SHA-256', encoder.encode(`story\n${cleanUrl}`));
  return Number(new DataView(digest).getBigUint64(0) >> 11n);
}
