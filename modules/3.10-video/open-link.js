// A YouTube link in an article, or a video embedded in one (0.7.25): it plays in the
// overlay rather than opening YouTube. A video already in the library plays as itself,
// with its place and read state kept as usual; any other plays as it is, keeping nothing
// (overlay.js, transient), titled by the link's words.

import { library } from '../../core/library.js';
import { floating } from '../../core/player.js';
import { VIDEO_ID, watchUrl } from './ids.js';

/**
 * @param {string} id the video's id, from the sanitizer's data-seymour-video
 * @param {{ href: string, text: string }} link
 */
export default async function playLink(id, { text }) {
  if (!VIDEO_ID.test(id)) return false;
  const [{ open }, { default: Overlay }] = await Promise.all([import('./overlay.js'), import('./Overlay.jsx')]);
  if (!floating.value) floating.value = Overlay;
  const key = await library.query('items.byExternalId', { externalId: `yt:video:${id}`, platform: 'YouTube' }).catch(() => null);
  const row = key ? await library.query('items.one', { key }).catch(() => null) : null;
  const words = text.replace(/\s+/g, ' ').trim();
  return open(row ?? {
    key: `link:${id}`, transient: true, externalId: `yt:video:${id}`, url: watchUrl(id),
    name: words && !/^https?:\/\//i.test(words) ? words.slice(0, 200) : watchUrl(id).replace(/^https:\/\/www\./, ''),
    feedName: null, position: null, duration: null, read: 1, videoKind: null,
  });
}
