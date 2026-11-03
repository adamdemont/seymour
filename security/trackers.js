// @ts-nocheck: Phase 1 code, proven by its tests; typed as it is touched.
// Tracker stripping (docs/security.md, "Trackers"): tracking parameters removed from
// links, and tracking pixels removed from items.
//
// Used twice: when an item arrives (in the database worker, which counts what it removed
// for the feed's total) and again when an item is shown, as a backstop for items that
// arrived before a rule was added. The lists stay conservative: a parameter is only
// listed if removing it never changes the page a link opens.

// Parameters that only identify a campaign, a click or a person.
const EXACT = new Set([
  'fbclid', 'gclid', 'gclsrc', 'dclid', 'gbraid', 'wbraid', 'msclkid', 'twclid', 'ttclid', 'yclid', 'igshid',
  'li_fat_id', 'mkt_tok', '_ga', '_gl', '_hsenc', '_hsmi', '__hstc', '__hssc', '__hsfp', 'hsctatracking',
  'mc_cid', 'mc_eid', 'oly_anon_id', 'oly_enc_id', 'rb_clickid', 's_kwcid', 'ef_id', 'vero_id', 'vero_conv',
  'wickedid', 'ml_subscriber', 'ml_subscriber_hash', 'ck_subscriber_id', 'sc_cid', 'trk_contact', 'trk_msg',
  'trk_module', 'trk_sid', 'ref_src', 'ref_url', '__s', 'spm',
]);
// Families of them.
const PREFIXES = ['utm_', 'mtm_', 'pk_', 'hsa_', 'matomo_'];
// Share ids on these sites only; elsewhere the same names can mean something.
const PER_SITE = [
  [/(^|\.)(youtube\.com|youtu\.be)$/, ['si', 'pp', 'feature']],
  [/(^|\.)spotify\.com$/, ['si', 'context']],
  [/(^|\.)instagram\.com$/, ['igsh']],
  [/(^|\.)(twitter\.com|x\.com)$/, ['s', 't']],
];

// Returns { url, removed }: the link without its tracking parameters. Anything that
// isn't an http or https address comes back unchanged.
export function cleanLink(raw) {
  let u;
  try { u = new URL(raw); } catch { return { url: raw, removed: 0 }; }
  if (u.protocol !== 'https:' && u.protocol !== 'http:') return { url: raw, removed: 0 };
  const site = PER_SITE.filter(([host]) => host.test(u.hostname)).flatMap(([, names]) => names);
  let removed = 0;
  for (const name of [...u.searchParams.keys()]) {
    const n = name.toLowerCase();
    if (EXACT.has(n) || PREFIXES.some((p) => n.startsWith(p)) || site.includes(n)) {
      u.searchParams.delete(name);
      removed += 1;
    }
  }
  if (!removed) return { url: raw, removed: 0 };
  return { url: u.toString().replace(/\?$/, ''), removed };
}

// Images that exist only to report that you opened an item.
const PIXEL_HOSTS = /(^|\.)(pixel\.wp\.com|stats\.wordpress\.com|google-analytics\.com|analytics\.google\.com|doubleclick\.net|scorecardresearch\.com|quantserve\.com|pixel\.quantserve\.com|analytics\.twitter\.com|ct\.pinterest\.com|bat\.bing\.com|px\.ads\.linkedin\.com|feedsportal\.com|pixel\.mathtag\.com|tr\.snapchat\.com|chartbeat\.net|parsely\.com|pixel\.substack\.com)$/i;
const PIXEL_PATHS = [
  [/(^|\.)feeds\.feedburner\.com$|(^|\.)feedproxy\.google\.com$/i, /^\/~(r|ff)\//],
  [/(^|\.)list-manage\.com$/i, /^\/track\//],
  [/(^|\.)facebook\.com$/i, /^\/tr\/?$/],
  [/(^|\.)medium\.com$/i, /^\/_\/stat/],
  [/./, /\/(matomo|piwik)\.php$/i],
  [/./, /\/(wf|e)\/open\b|\/open\.aspx$|\/track\/open\b|\/pixel\.gif$|\/beacon\.gif$/i],
];

const tiny = (v) => {
  if (v == null || v === '') return false;
  const n = parseFloat(String(v));
  return Number.isFinite(n) && n <= 3;
};

// An <img> that is a tracking pixel: tiny in both directions, or from a known tracker.
export function isTrackingPixel({ src, width, height }) {
  if (tiny(width) && tiny(height)) return true;
  let u;
  try { u = new URL(src); } catch { return false; }
  if (PIXEL_HOSTS.test(u.hostname)) return true;
  return PIXEL_PATHS.some(([host, path]) => host.test(u.hostname) && path.test(u.pathname));
}

// The YouTube video a link or embed points at, or null.
export function youtubeId(raw) {
  let u;
  try { u = new URL(raw); } catch { return null; }
  const host = u.hostname.replace(/^(www\.|m\.|music\.)/, '');
  let id = null;
  if (host === 'youtu.be') id = u.pathname.slice(1).split('/')[0];
  else if (host === 'youtube.com' || host === 'youtube-nocookie.com') {
    if (u.pathname === '/watch') id = u.searchParams.get('v');
    else {
      const m = /^\/(embed|shorts|live|v)\/([^/?#]+)/.exec(u.pathname);
      if (m) id = m[2];
    }
  }
  return id && /^[A-Za-z0-9_-]{11}$/.test(id) ? id : null;
}
