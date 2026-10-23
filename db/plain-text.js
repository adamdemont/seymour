// plain_text(html): the words in a post's sanitized HTML, for the search index.
//
// Registered as an SQL function on every connection, because the search triggers in
// schema.sql call it. Runs in the database worker, where there is no DOM, so it works on
// the text directly. Its input has already been through the sanitizer, so it only needs
// to drop tags and decode the entities a serializer writes.

const NAMED = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };

function decode(entity, name) {
  if (name[0] === '#') {
    const code = name[1] === 'x' || name[1] === 'X' ? parseInt(name.slice(2), 16) : parseInt(name.slice(1), 10);
    return Number.isInteger(code) && code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : ' ';
  }
  return NAMED[name] ?? entity;
}

export function plainText(html) {
  if (html == null) return null;
  return String(html)
    .replace(/<(script|style|template)\b[\s\S]*?<\/\1\s*>/gi, ' ')
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<[^>]*>/g, ' ') // every tag becomes a space, so words on either side stay apart
    .replace(/&(#\d+|#x[0-9a-f]+|[a-z]+\d*);/gi, decode)
    .replace(/\s+/g, ' ')
    .trim();
}

// Adds plain_text() to an @sqlite.org/sqlite-wasm database.
export function registerPlainText(db) {
  db.createFunction({
    name: 'plain_text',
    xFunc: (_ctx, html) => plainText(html),
    arity: 1,
    deterministic: true,
  });
}
