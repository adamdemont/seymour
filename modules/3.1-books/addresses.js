// What Books reads from addresses and words: an ISBN typed in Find a title, an Open
// Library address pasted there, and a LibriVox audiobook's feed in Add.

/** An ISBN-10 or ISBN-13 in what was typed, digits only (an X kept), when its check digit is right; else null. */
export function isbnIn(/** @type {string} */ text) {
  const bare = String(text ?? '').trim().replace(/^isbn(?:-1[03])?:?\s*/i, '').replace(/[\s-]/g, '').toUpperCase();
  if (/^\d{13}$/.test(bare)) {
    const sum = [...bare.slice(0, 12)].reduce((s, d, i) => s + Number(d) * (i % 2 ? 3 : 1), 0);
    return (10 - (sum % 10)) % 10 === Number(bare[12]) && /^97[89]/.test(bare) ? bare : null;
  }
  if (/^\d{9}[\dX]$/.test(bare)) {
    const sum = [...bare].reduce((s, d, i) => s + (d === 'X' ? 10 : Number(d)) * (10 - i), 0);
    return sum % 11 === 0 ? bare : null;
  }
  return null;
}

/** An Open Library work (OL45804W) or edition (OL7353617M) in a pasted address, or null. */
export function openLibraryIn(/** @type {string} */ text) {
  let u;
  try { u = new URL(String(text ?? '').trim()); } catch { return null; }
  if (!/^(www\.)?openlibrary\.org$/i.test(u.hostname)) return null;
  const work = u.pathname.match(/^\/works\/(OL\d+W)\b/)?.[1];
  if (work) return { work, edition: null };
  const edition = u.pathname.match(/^\/books\/(OL\d+M)\b/)?.[1];
  return edition ? { work: null, edition } : null;
}

/** A LibriVox audiobook's feed (librivox.org/rss/<id>, or its older bookfeeds address), by the book's id; else null. */
export function librivoxFeedId(/** @type {string} */ url) {
  let u;
  try { u = new URL(url); } catch { return null; }
  if (!/^(www\.)?librivox\.org$/i.test(u.hostname)) return null;
  const id = u.pathname.match(/^\/rss\/(\d+)\/?$/)?.[1];
  if (id) return id;
  return /^\/bookfeeds\/[^/]+\.xml$/.test(u.pathname) ? u.pathname : null;
}
