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
  // A post from a feed: its feed's key and the item's id in that feed.
  post: (feedKey, externalId) => derivedKey(`post\n${feedKey}\n${externalId}`),
  // A category, subcategory or topic: its parent's key (none for a category) and its
  // name, ignoring case, so two devices that make "Networking" under the same
  // subcategory get one. If that key was deleted, or a renamed row already has it, the
  // app uses a random key instead (docs/sync.md, "Keys").
  category: (parentKey, name) => derivedKey(`category\n${parentKey ?? ''}\n${name.trim().toLowerCase()}`),
  tag: (name) => derivedKey(`tag\n${name.trim().toLowerCase()}`),
};

// The same story from several feeds: 53 bits of the SHA-256 of its cleaned-up link
// (tracking parameters removed), small enough to be an ordinary JavaScript number.
export async function storyHash(cleanUrl) {
  const digest = await crypto.subtle.digest('SHA-256', encoder.encode(`story\n${cleanUrl}`));
  return Number(new DataView(digest).getBigUint64(0) >> 11n);
}
