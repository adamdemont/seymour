// Addresses in links, pictures and sound can come from a feed, a site, a file or a shared library. Whatever a screen puts in a link goes past here as it is drawn:
// only addresses that open something stay. javascript: and other code is dropped, and data: is for pictures and sound, never for a page to open.
import { options } from '../vendor/preact.js';

const OPENS = new Set(['http', 'https', 'mailto', 'tel', 'sms', 'geo', 'blob', 'maps', 'webcal']); const SHOWS = new Set(['http', 'https', 'blob', 'data']);
/** May this address go in a link (or, with shows, in a picture or player)? An address without a scheme is a page of Seymour's own. */
export function safeAddress(u, shows = false) { const s = /^([a-z][a-z0-9+.-]*):/i.exec(String(u).replace(/[\u0000-\u0020\u007f-\u00a0\u200b-\u200f\u2028\u2029\ufeff]/g, ''))?.[1].toLowerCase(); return !s || (shows ? SHOWS : OPENS).has(s); }
const before = options.vnode;
options.vnode = (v) => {
  before?.(v); const p = v.props; if (typeof v.type !== 'string' || !p) return;
  for (const a of ['href', 'xlinkHref', 'xlink:href', 'action', 'formAction', 'formaction']) if (p[a] !== undefined && p[a] !== null && !safeAddress(p[a], v.type === 'image')) p[a] = undefined;
  if (p.src !== undefined && p.src !== null && !safeAddress(p.src, true)) p.src = undefined;
};
