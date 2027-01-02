// What the blog's two tools share: reading a page for its feeds, a feed for its newest
// posts, and a list of feeds (OPML) from another reader. Plain text in, plain data out:
// nothing here builds a page from what a site sends. scripts/blog-tools.test.js holds it
// to the same answers as the app's own readers (core/addresses.js, core/opml.js).

const NAMED = /** @type {Record<string, string>} */ ({ amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' });
export const plain = (/** @type {string} */ s) => s.replace(/&(#\d+|#x[0-9a-f]+|\w+);/gi, (m, e) => {
  if (NAMED[e.toLowerCase()]) return NAMED[e.toLowerCase()];
  const n = /^#x/i.test(e) ? parseInt(e.slice(2), 16) : /^#/.test(e) ? Number(e.slice(1)) : NaN;
  return n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : m;
});

/** A typed address, made whole. @param {string} raw */
export function completeAddress(raw) {
  let s = raw.trim();
  if (/^@[\w.-]{3,}$/.test(s)) s = `https://www.youtube.com/${s}`;
  if (!s || /\s/.test(s)) return null;
  if (!/^[a-z]+:\/\//i.test(s)) s = `https://${s}`;
  try {
    const u = new URL(s);
    return /^https?:$/.test(u.protocol) && u.hostname.includes('.') && !u.username ? u.href : null;
  } catch { return null; }
}

const attributes = (/** @type {string} */ tag) => {
  /** @type {Record<string, string>} */ const out = {};
  for (const a of tag.matchAll(/([\w:-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+))/g)) out[a[1].toLowerCase()] = plain(a[2] ?? a[3] ?? a[4] ?? '');
  return out;
};

/** The feeds a page names, in its own order. @param {string} html @param {string} base */
export function feedLinks(html, base) {
  const head = html.slice(0, 200_000).replace(/<!--[\s\S]*?-->/g, '');
  const from = /<base\s[^>]*href\s*=\s*(?:"([^"]*)"|'([^']*)')/i.exec(head);
  let root = base;
  if (from) { try { root = new URL(from[1] ?? from[2] ?? '', base).href; } catch { /* keep the page's address */ } }
  /** @type {{ url: string, title: string }[]} */ const out = [];
  for (const m of head.matchAll(/<link\s([^>]*?)\/?>/gi)) {
    const a = attributes(m[1]);
    if (!/(^|\s)alternate(\s|$)/i.test(a.rel ?? '') || !/rss|atom|json|calendar/i.test(a.type ?? '') || !a.href) continue;
    try { out.push({ url: new URL(a.href, root).href, title: a.title ?? '' }); } catch { /* a broken address */ }
  }
  return out;
}

/** Some feeds write &amp;#8217; for an apostrophe, so what's left is read once more. */
const words = (/** @type {string} */ s) => plain(plain(s.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, (_, x) => x.replace(/&/g, '&amp;')).replace(/<[^>]*>/g, ' ')).replace(/<[^>]*>/g, ' ')).replace(/\s+/g, ' ').trim();
const inside = (/** @type {string} */ s, /** @type {string} */ tag) => new RegExp(`<${tag}(?:\\s[^>]*)?>([\\s\\S]*?)</${tag}>`, 'i').exec(s)?.[1] ?? '';

/**
 * A feed's name and newest posts, or null when the text isn't a feed.
 * @param {string} text @returns {{ title: string, count: number, newest: number | null, posts: { title: string, at: number | null }[] } | null}
 */
export function readFeed(text) {
  const start = text.slice(0, 2000);
  /** @type {{ title: string, at: number | null }[]} */ let posts; let title;
  const when = (/** @type {unknown} */ s) => { const n = Date.parse(String(s ?? '')); return Number.isFinite(n) ? n : null; };
  if (/^\s*\{/.test(start)) {
    /** @type {any} */ let j; try { j = JSON.parse(text); } catch { return null; }
    if (!/jsonfeed\.org/.test(String(j?.version))) return null;
    title = String(j.title ?? ''); posts = (Array.isArray(j.items) ? j.items : []).map((/** @type {any} */ x) => ({ title: words(String(x?.title ?? x?.summary ?? '')), at: when(x?.date_published) }));
  } else if (/<(rss|feed|rdf:RDF)[\s>]/i.test(start)) {
    const parts = [...text.matchAll(/<(item|entry)(?:\s[^>]*)?>([\s\S]*?)<\/\1>/gi)].map((m) => m[2]);
    title = words(inside(text.split(/<(?:item|entry)[\s>]/i)[0], 'title'));
    posts = parts.map((p) => ({ title: words(inside(p, 'title') || inside(p, 'description')).slice(0, 160), at: when(words(inside(p, 'pubDate') || inside(p, 'published') || inside(p, 'updated') || inside(p, 'dc:date'))) }));
  } else return null;
  const dates = posts.flatMap((p) => (p.at ? [p.at] : []));
  return { title, count: posts.length, newest: dates.length ? Math.max(...dates) : null, posts: [...posts].sort((a, b) => (b.at ?? 0) - (a.at ?? 0)).filter((p) => p.title).slice(0, 3) };
}

/** Sites that don't let an outside reader in, and what each one leaves you. */
const CLOSED = /** @type {[RegExp, string, string][]} */ ([
  [/(^|\.)reddit\.com$/, 'Reddit', 'It turned its feeds off on November 13, 2026. Look for the same topic on a Lemmy community or a forum that has a feed.'],
  [/(^|\.)instagram\.com$/, 'Instagram', 'Look for the same person on a blog, a newsletter or YouTube.'],
  [/(^|\.)(facebook|fb)\.com$/, 'Facebook', 'Look for the same group or business on a site of its own.'],
  [/(^|\.)(x|twitter)\.com$/, 'X', 'Many people post the same things on Bluesky or Mastodon, and both have feeds.'],
  [/(^|\.)tiktok\.com$/, 'TikTok', 'Look for the same person on YouTube, where every channel has a feed.'],
  [/(^|\.)linkedin\.com$/, 'LinkedIn', 'Look for the same person or company on a blog or a newsletter.'],
]);
/** @param {string} address */
export function closedSite(address) {
  let host; try { host = new URL(address).hostname; } catch { return null; }
  const hit = CLOSED.find(([re]) => re.test(host));
  return hit ? { name: hit[1], instead: hit[2] } : null;
}

/** Where a feed's address says the feed comes from. @param {string} url */
export function kindOf(url) {
  const u = url.toLowerCase();
  if (/youtube\.com\//.test(u)) return 'YouTube channels';
  if (/\/@[\w.-]+\.rss$|bsky\.app\//.test(u)) return 'People';
  if (/podcast|megaphone|simplecast|libsyn|buzzsprout|transistor\.fm|acast|omny|art19|spreaker|anchor\.fm/.test(u)) return 'Podcasts';
  return 'Sites';
}

/** The same feed written two ways: http or https, www or not, a last slash or not. @param {string} url */
export const sameFeed = (url) => url.trim().toLowerCase().replace(/^https?:\/\/(www\.)?/, '').replace(/\/+$/, '');

/** @typedef {{ url: string, title: string, site: string, folder: string[] }} Listed */

/** Every feed in a list from another reader, with its folders, or null when it isn't such a list. @param {string} text @returns {Listed[] | null} */
export function readList(text) {
  const clean = text.replace(/<!--[\s\S]*?-->/g, '');
  if (!/<opml[\s>]/i.test(clean.slice(0, 2000)) || !/<body[\s>]/i.test(clean)) return null;
  /** @type {Listed[]} */ const out = []; /** @type {(string | null)[]} */ const open = [];
  for (const m of clean.slice(clean.search(/<body[\s>]/i)).matchAll(/<(\/?)outline((?:[^>"']|"[^"]*"|'[^']*')*?)(\/?)>/gi)) {
    if (m[1]) { open.pop(); continue; }
    const a = attributes(m[2]); const title = (a.title || a.text || '').trim(); const url = (a.xmlurl || a.url || '').trim();
    const feed = /^https?:/i.test(url);
    if (feed) out.push({ url, title: title || url, site: a.htmlurl ?? '', folder: /** @type {string[]} */ (open.filter(Boolean)).slice(0, 2) });
    if (!m[3]) open.push(feed ? null : title || null);
  }
  return out;
}

const safe = (/** @type {string} */ s) => s.replace(/[&<>"]/g, (c) => /** @type {any} */ ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
/** A list any reader can open, its folders kept. @param {Listed[]} feeds */
export function writeList(feeds) {
  const line = (/** @type {Listed} */ f) => `<outline type="rss" text="${safe(f.title)}" title="${safe(f.title)}" xmlUrl="${safe(f.url)}"${f.site ? ` htmlUrl="${safe(f.site)}"` : ''}/>`;
  /** @type {(at: Listed[], depth: number) => string[]} */ const write = (at, depth) => {
    const pad = '  '.repeat(depth + 2); const names = [...new Set(at.filter((f) => f.folder.length > depth).map((f) => f.folder[depth]))];
    return [...at.filter((f) => f.folder.length === depth).map((f) => pad + line(f)), ...names.flatMap((n) => [`${pad}<outline text="${safe(n)}" title="${safe(n)}">`, ...write(at.filter((f) => f.folder.length > depth && f.folder[depth] === n), depth + 1), `${pad}</outline>`])];
  };
  return `<?xml version="1.0" encoding="UTF-8"?>\n<opml version="2.0">\n  <head><title>My feeds</title></head>\n  <body>\n${write(feeds, 0).join('\n')}\n  </body>\n</opml>\n`;
}

/** A page or feed, through Seymour's relay: no cookies, nothing kept. @param {string} url @param {AbortSignal} [signal] */
export async function ask(url, signal) {
  const r = await fetch('/api/fetch', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ url }), credentials: 'omit', referrerPolicy: 'no-referrer', signal });
  return { ok: r.ok, busy: r.status === 429, status: Number(r.headers.get('x-seymour-status')) || r.status, url: r.headers.get('x-seymour-final-url') || url, text: r.ok ? await r.text() : '' };
}

/** How long ago, in words. @param {number} at @param {number} [now] */
export function ago(at, now = Date.now()) {
  const m = Math.round((at - now) / 60000); const say = new Intl.RelativeTimeFormat('en-US', { numeric: 'auto' });
  if (Math.abs(m) < 60) return say.format(Math.min(0, m), 'minute'); if (Math.abs(m) < 1440) return say.format(Math.round(m / 60), 'hour');
  if (Math.abs(m) < 86400) return say.format(Math.round(m / 1440), 'day'); if (Math.abs(m) < 525600) return say.format(Math.round(m / 43200), 'month'); return say.format(Math.round(m / 525600), 'year');
}

/** An element with its words and children. Words are always text, never markup. @param {string} tag @param {Record<string, any>} [props] @param {(Node | string | null | false | undefined)[]} kids */
export function el(tag, props = {}, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) { if (k === 'class') e.className = v; else if (k.startsWith('on')) e.addEventListener(k.slice(2), v); else if (v === true) e.setAttribute(k, ''); else if (v != null && v !== false) e.setAttribute(k, v); }
  e.append(...kids.filter((k) => k != null && k !== false).map((k) => /** @type {Node | string} */ (k))); return e;
}
/** A button that copies, and says so. @param {string} text @param {string} [label] */
export function copyButton(text, label = 'Copy') {
  const b = el('button', { type: 'button', class: 'quiet', onclick: async () => { try { await navigator.clipboard.writeText(text); b.textContent = 'Copied'; } catch { b.textContent = 'Select it to copy'; } setTimeout(() => { b.textContent = label; }, 2000); } }, label); return b;
}
