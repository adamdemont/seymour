// Privacy-enhanced mode (3.5.3). The page never sends a referrer (docs/security.md), so
// what's left to stop is the measurement service many podcasts put in front of their
// audio: an address like dts.podtrac.com/redirect.mp3/traffic.megaphone.fm/ABC.mp3 sends
// you to Podtrac first, which sees your address and passes you on to the file. These
// services only redirect, so the file is at the address after the prefix. Off, the
// address plays exactly as published.

/** Each service's prefix; the rest of the address is the file's, without its scheme. */
const PREFIXES = [
  /^(?:dts\.|www\.)?podtrac\.com\/(?:pts\/)?redirect\.[a-z0-9]{2,4}\/(.+)$/i,
  /^play\.podtrac\.com\/[^/]+\/(.+)$/i,
  /^(?:chtbl\.com|chrt\.fm)\/track\/[^/]+\/(.+)$/i,
  /^pdst\.fm\/e\/(.+)$/i,
  /^pdcn\.co\/e\/(.+)$/i,
  /^op3\.dev\/e(?:,[^/]*)?\/(.+)$/i,
  /^mgln\.ai\/e\/[^/]+\/(.+)$/i,
  /^pfx\.vpixl\.com\/[^/]+\/(.+)$/i,
  /^prfx\.byspotify\.com\/e\/(.+)$/i,
  /^(?:verifi\.podscribe\.com|pscrb\.fm)\/rss\/p\/(.+)$/i,
  /^arttrk\.com\/p\/[^/]+\/(.+)$/i,
  /^(?:www\.)?claritaspod\.com\/measure\/(.+)$/i,
  /^clrtpod\.com\/m\/(.+)$/i,
  /^tracking\.swap\.fm\/track\/[^/]+\/(.+)$/i,
  /^media\.blubrry\.com\/[^/]+\/(?:p\/)?(.+)$/i,
];

const HOST = /^[a-z0-9-]+(?:\.[a-z0-9-]+)+(?::\d+)?$/i;
const MEDIA_NAME = /\.(mp3|m4a|m4b|aac|ogg|oga|opus|flac|wav|mp4|m4v)$/i;

/** The file's own address after a prefix, or null when what follows isn't one. */
function after(/** @type {string} */ rest) {
  let next = rest;
  if (/^https?%3a/i.test(next)) { try { next = decodeURIComponent(next); } catch { return null; } }
  if (!/^https?:\/\//i.test(next)) {
    const host = next.split('/')[0];
    // A host with a dot and a path after it: "traffic.megaphone.fm/ABC.mp3", not "ABC.mp3".
    if (!HOST.test(host) || MEDIA_NAME.test(host) || !next.includes('/')) return null;
    next = `https://${next}`;
  }
  try { return new URL(next).href; } catch { return null; }
}

/** An episode's address with the measurement services in front of it left out. */
export function skipMeasurement(/** @type {string} */ url) {
  let u = url;
  for (let i = 0; i < 8; i += 1) {
    const m = /^https?:\/\/(.+)$/i.exec(u);
    if (!m) break;
    const hit = PREFIXES.map((re) => re.exec(m[1])).find(Boolean);
    const next = hit ? after(hit[1]) : null;
    if (!next) break;
    u = next;
  }
  return u;
}
