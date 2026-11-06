// Is this feed pictures? (2.3; docs/modules/2.3-images.md) Flickr's and Pixelfed's feeds by
// their address; a photo blog, a webcomic or an artist's feed by its items: seven in ten
// or more carry a picture and few words.

import { t } from '../../core/catalog.js';
import { picturesOf, wordsBeside } from './pictures.js';

/** @param {import('../../core/modules.js').DetectAbout} about */
export function detect({ url, feed }) {
  let host = '';
  let path = '';
  try { const u = new URL(url); host = u.hostname.toLowerCase(); path = u.pathname; } catch { /* not an address */ }
  if (/(^|\.)flickr\.com$/.test(host) && /\/services\/feeds\//.test(path)) return t('images.reason.flickr');
  if (/\/users\/[^/]+\.atom$/.test(path) && /pixelfed|pix/.test(host)) return t('images.reason.pixelfed');
  const total = feed.items.length;
  if (total < 3) return null;
  const pictures = feed.items.filter((it) => picturesOf(it).length > 0 && wordsBeside(it) < 80).length;
  return pictures * 10 >= total * 7 ? t('images.reason.pictures', { n: pictures, total }) : null;
}
