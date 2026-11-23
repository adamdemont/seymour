// @ts-nocheck: Phase 1 code, proven by its tests; typed as it is touched.
// The one place item HTML becomes part of Seymour's page (docs/security.md, "Feed content").
//
// Every item, extracted article and note goes through here each time it's shown,
// wherever it came from: a feed, another device, a backup, the full-text extractor.
// Nothing is trusted because it's already in the library.
//
// It uses DOMPurify, which parses with the browser's own HTML parser, so what's checked
// is exactly what the browser builds; differences between two parsers are how
// sanitizers get fooled. It runs on the main thread for that reason (workers have no
// HTML parser). The rules:
//
// - Only plain formatting survives: text, headings, lists, quotes, code, tables,
//   figures, images and media players. No scripts, styles, forms, frames, classes,
//   style attributes or event handlers. Inline SVG and MathML go with their contents,
//   since moving them into HTML is a known way to confuse sanitizers; SVG images in an
//   <img> still show, because an image can't run code.
// - Addresses are made absolute against the item's own link, and must be https, http
//   or mailto. Anything pointing back into Seymour itself is removed.
// - Links open in a new tab with no referrer and lose their tracking parameters.
//   YouTube links are marked so the app can play them in its own player.
// - Images and video posters load through the image proxy when it's on, lazily and
//   without a referrer. Tracking pixels are removed. Audio and video load nothing until
//   you press play.
// - Embedded frames become a link: YouTube's play in Seymour's player, others open in a
//   new tab. Nothing from another site runs inside the item.
// - Element ids are prefixed so an item can't take over names the app uses, and links to
//   them (footnotes) are rewritten to match.

import { cleanLink, isTrackingPixel, youtubeId } from './trackers.js';

const ITEM_TAGS = [
  'a', 'abbr', 'address', 'article', 'aside', 'b', 'bdi', 'bdo', 'blockquote', 'br', 'caption', 'cite', 'code',
  'col', 'colgroup', 'data', 'dd', 'del', 'details', 'dfn', 'div', 'dl', 'dt', 'em', 'figcaption', 'figure',
  'footer', 'h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'header', 'hr', 'i', 'img', 'ins', 'kbd', 'li', 'mark', 'ol', 'p',
  'picture', 'pre', 'q', 'rp', 'rt', 'ruby', 's', 'samp', 'section', 'small', 'source', 'span', 'strong', 'sub',
  'summary', 'sup', 'table', 'tbody', 'td', 'tfoot', 'th', 'thead', 'time', 'tr', 'u', 'ul', 'var', 'wbr',
  'audio', 'video',
];
// Attributes that aren't addresses. DOMPurify checks every other attribute as an address.
const PLAIN_ATTRS = [
  'alt', 'title', 'width', 'height', 'colspan', 'rowspan', 'headers', 'scope', 'abbr', 'span', 'datetime', 'start',
  'reversed', 'type', 'value', 'open', 'lang', 'dir', 'controls', 'loop', 'muted', 'playsinline', 'sizes', 'id', 'name',
];
const ITEM_ATTRS = [...PLAIN_ATTRS, 'href', 'src', 'srcset', 'poster'];

// Notes are the person's own text, so they keep a few styles: colors and fonts.
const NOTE_TAGS = ['p', 'br', 'b', 'strong', 'i', 'em', 'u', 's', 'h1', 'h2', 'h3', 'ul', 'ol', 'li', 'blockquote', 'a', 'span', 'code', 'pre'];
const COLOR = /^(#[0-9a-f]{3,8}|rgba?\([\d\s.,%/]+\)|hsla?\([\d\s.,%/deg]+\)|[a-z]{3,20})$/i;
const NOTE_STYLES = {
  color: COLOR,
  'background-color': COLOR,
  'font-family': /^[\w\s"',-]{1,100}$/,
  'font-weight': /^(normal|bold|[1-9]00)$/,
  'font-style': /^(normal|italic)$/,
  'text-decoration': /^(none|underline|line-through)$/,
  'text-align': /^(left|right|center|justify|start|end)$/,
};

const PREFIX = 'user-content-'; // DOMPurify's prefix for ids and names (SANITIZE_NAMED_PROPS)
const IMAGE_DATA = /^data:image\/(png|gif|jpe?g|webp|avif|svg\+xml)[;,]/i;
const URL_ATTRS = new Set(['href', 'src', 'srcset', 'poster']);

// Address checking, shared by the hooks below.
function absolute(value, base, appOrigin, { images = false } = {}) {
  const v = value.trim();
  if (images && IMAGE_DATA.test(v)) return v;
  let u;
  try { u = new URL(v, base || undefined); } catch { return null; }
  if (u.protocol !== 'https:' && u.protocol !== 'http:') return null;
  if (u.origin === appOrigin) return null;
  return u.toString();
}

// srcset: "address descriptor, address descriptor". Addresses may contain commas, so it's
// read the way browsers read it rather than split on commas.
function candidates(value) {
  const out = [];
  let i = 0;
  while (i < value.length) {
    while (i < value.length && /[\s,]/.test(value[i])) i += 1;
    if (i >= value.length) break;
    let j = i;
    while (j < value.length && !/\s/.test(value[j])) j += 1;
    let url = value.slice(i, j);
    let descriptor = '';
    i = j;
    if (url.endsWith(',')) url = url.replace(/,+$/, '');
    else {
      let k = i;
      while (k < value.length && value[k] !== ',') k += 1;
      descriptor = value.slice(i, k).trim();
      i = k + 1;
    }
    if (url) out.push([url, descriptor]);
  }
  return out;
}

// The smallest of a srcset's sizes (data saver, 0.3.12): the narrowest width, or the
// lowest density, as an absolute address; null if it names none.
function smallestOf(value, base, appOrigin) {
  let best = null;
  for (const [url, d] of candidates(value)) {
    const abs = absolute(url, base, appOrigin);
    const m = /^(\d+(?:\.\d+)?)([wx])$/.exec(d || '1x');
    if (!abs || !m) continue;
    const size = m[2] === 'w' ? Number(m[1]) : Number(m[1]) * 1e6; // any width is smaller than a density
    if (!best || size < best.size) best = { url: abs, size };
  }
  return best?.url ?? null;
}

function srcset(value, base, appOrigin, rewrite = (u) => u) {
  const out = [];
  for (const [url, d] of candidates(value)) {
    const abs = absolute(url, base, appOrigin);
    if (!abs || (d && !/^\d+(\.\d+)?[wx]$/.test(d))) continue;
    const to = rewrite(abs);
    if (to) out.push(d ? `${to} ${d}` : to);
  }
  return out.join(', ');
}

let made = null;

// One sanitizer per page: DOMPurify (its factory), the window it runs in, and the
// address of Seymour itself (items may not point back into it).
export function createSanitizer(DOMPurify, win = globalThis.window, { appOrigin = win.location.origin } = {}) {
  if (made) return made;
  const purify = DOMPurify(win);
  const doc = () => job.doc;

  // Trusted Types (every major browser since early 2026; older ones skip it): the page
  // may only set HTML through this policy, and
  // only this module holds it. It passes text through unchanged because DOMPurify has
  // already cleaned it; DOMPurify also uses it to hand raw text to its inert parser.
  let policy = null;
  if (win.trustedTypes?.createPolicy) {
    policy = win.trustedTypes.createPolicy('seymour-item', { createHTML: (s) => s });
  }

  // The call in progress. Hooks run synchronously inside sanitize(), so this is safe.
  let job = null;

  purify.addHook('uponSanitizeElement', (node, data) => {
    if (!job || node.nodeType !== 1) return;
    job.doc = node.ownerDocument;
    const tag = data.tagName;
    if (tag === 'iframe' || tag === 'embed' || tag === 'object') {
      const src = node.getAttribute('src') || node.getAttribute('data') || '';
      const abs = absolute(src, job.base, appOrigin);
      if (!abs || job.kind !== 'item') return; // removed by DOMPurify, nothing left behind
      const id = youtubeId(abs);
      const a = doc().createElement('a');
      a.setAttribute('target', '_blank');
      a.setAttribute('rel', 'noopener noreferrer');
      a.setAttribute('referrerpolicy', 'no-referrer');
      if (id) {
        job.videos.push(id);
        a.setAttribute('href', `https://www.youtube.com/watch?v=${id}`);
        a.setAttribute('data-seymour-video', id);
        const thumb = job.image(`https://i.ytimg.com/vi/${id}/hqdefault.jpg`);
        if (thumb) {
          const img = doc().createElement('img');
          img.setAttribute('src', thumb);
          img.setAttribute('alt', '');
          img.setAttribute('loading', 'lazy');
          img.setAttribute('decoding', 'async');
          img.setAttribute('referrerpolicy', 'no-referrer');
          a.append(img);
        }
        a.append('Play video');
      } else {
        job.embeds.push(abs);
        a.setAttribute('href', abs);
        a.append(`Embedded content from ${new URL(abs).hostname}`);
      }
      node.before(a);
      return;
    }
    if (tag === 'img' && job.kind === 'item') {
      const src = absolute(node.getAttribute('src') || '', job.base, appOrigin) || '';
      if (isTrackingPixel({ src, width: node.getAttribute('width'), height: node.getAttribute('height') })) {
        node.remove();
        job.trackers += 1;
      }
    }
  });

  purify.addHook('uponSanitizeAttribute', (node, data) => {
    if (!job) return;
    const name = data.attrName;
    if (name === 'style') {
      // Only notes get here (items don't allow style); keep the allowed properties.
      const kept = [];
      for (const decl of data.attrValue.split(';')) {
        const at = decl.indexOf(':');
        if (at < 0) continue;
        const prop = decl.slice(0, at).trim().toLowerCase();
        const value = decl.slice(at + 1).trim();
        if (NOTE_STYLES[prop]?.test(value)) kept.push(`${prop}: ${value}`);
      }
      data.attrValue = kept.join('; ');
      data.keepAttr = kept.length > 0;
      return;
    }
    if (!URL_ATTRS.has(name)) return;
    const tag = node.nodeName.toLowerCase();
    const value = data.attrValue;
    let out = null;
    if (name === 'href') {
      if (value.trim().startsWith('#')) {
        // Matches the prefix DOMPurify gives every id.
        const frag = value.trim().slice(1);
        out = frag ? `#${PREFIX}${frag}` : null;
      } else if (/^\s*mailto:/i.test(value)) {
        out = value.trim();
      } else {
        out = absolute(value, job.base, appOrigin);
        if (out) {
          const cleaned = cleanLink(out);
          job.trackers += cleaned.removed;
          out = cleaned.url;
        }
      }
    } else if (name === 'srcset') {
      out = srcset(value, job.base, appOrigin) || null;
    } else {
      const images = tag === 'img' || (tag === 'source' && node.parentNode?.nodeName === 'PICTURE');
      out = absolute(value, job.base, appOrigin, { images: images && name === 'src' });
    }
    if (out == null) data.keepAttr = false;
    else data.attrValue = out;
  });

  purify.addHook('afterSanitizeAttributes', (node) => {
    if (!job || node.nodeType !== 1) return;
    const tag = node.nodeName.toLowerCase();
    if (job.kind !== 'item' && tag !== 'a') return;
    const proxied = (attr) => {
      const v = node.getAttribute(attr);
      if (!v || IMAGE_DATA.test(v)) return;
      const to = job.image(v);
      if (to) node.setAttribute(attr, to); else node.removeAttribute(attr);
    };
    if (tag === 'a') {
      const href = node.getAttribute('href');
      if (href && /^https?:/i.test(href)) {
        node.setAttribute('target', '_blank');
        node.setAttribute('rel', 'noopener noreferrer');
        node.setAttribute('referrerpolicy', 'no-referrer');
        const id = youtubeId(href);
        if (id) node.setAttribute('data-seymour-video', id);
      }
    } else if (tag === 'img' || (tag === 'source' && node.parentNode?.nodeName === 'PICTURE')) {
      const set = node.getAttribute('srcset');
      // Data saver: the smallest size offered takes the image's place, and nothing else loads.
      const small = job.smallest && set ? smallestOf(set, null, appOrigin) : null;
      if (small && tag === 'img') { node.setAttribute('src', small); node.removeAttribute('srcset'); }
      proxied('src');
      if (set && !(small && tag === 'img')) {
        const to = small ? (job.srcset ?? job.image)(small) : srcset(set, null, appOrigin, job.srcset ?? job.image);
        if (to) node.setAttribute('srcset', to); else node.removeAttribute('srcset');
      }
      if (tag === 'img') {
        node.setAttribute('loading', 'lazy');
        node.setAttribute('decoding', 'async');
        node.setAttribute('referrerpolicy', 'no-referrer');
      }
      // Held until tapped (Settings, Reading, Load pictures; round 14): the addresses wait in
      // data attributes the page alone reads, so nothing loads and no site sees you yet.
      if (job.hold) {
        for (const [from, to] of [['src', 'data-sy-src'], ['srcset', 'data-sy-srcset']]) {
          const v = node.getAttribute(from);
          if (v) { node.setAttribute(to, v); node.removeAttribute(from); }
        }
      }
    } else if (tag === 'audio' || tag === 'video') {
      node.setAttribute('controls', '');
      node.setAttribute('preload', 'none');
      if (tag === 'video') proxied('poster');
    }
  });

  const run = (html, config, details) => {
    job = { trackers: 0, videos: [], embeds: [], ...details };
    try {
      const out = purify.sanitize(String(html ?? ''), {
        ...config,
        ALLOWED_URI_REGEXP: /^(?:https?:|mailto:|#)/i,
        ADD_URI_SAFE_ATTR: PLAIN_ATTRS,
        ALLOW_DATA_ATTR: false,
        ALLOW_ARIA_ATTR: false,
        SANITIZE_NAMED_PROPS: true,
        FORCE_BODY: true,
        ...(policy ? { RETURN_TRUSTED_TYPE: true, TRUSTED_TYPES_POLICY: policy } : {}),
      });
      return { html: out, trackers: job.trackers, videos: job.videos, embeds: job.embeds, removed: purify.removed.length };
    } finally {
      job = null;
    }
  };

  made = {
    // An item or extracted article. base: the item's own link, for relative addresses.
    // image(url): the address to load an image from (the proxy), or null for none.
    // srcset(url): the same for an image's other sizes, when they differ (an item's saved
    // images, 0.3.2); smallest: each image at its smallest size only (data saver, 0.3.12);
    // hold: no image loads until the page puts its address back (tap to load, round 14).
    item(html, { base = null, image = (u) => u, srcset: sizes = null, smallest = false, hold = false } = {}) {
      return run(html, { ALLOWED_TAGS: ITEM_TAGS, ALLOWED_ATTR: ITEM_ATTRS }, { kind: 'item', base, image, srcset: sizes, smallest, hold });
    },
    // A note the person wrote: formatting, links, colors and fonts.
    note(html) {
      return run(html, { ALLOWED_TAGS: NOTE_TAGS, ALLOWED_ATTR: ['href', 'style'] }, { kind: 'note', base: null, image: () => null });
    },
    policy,
  };
  return made;
}

// The image proxy: an image's address on the relay. GET, because an <img> can only GET;
// image addresses are public, unlike feed addresses, which go in a POST body.
export const proxyImage = (relay = '') => (url) => `${relay}/api/fetch?url=${encodeURIComponent(url)}`;
