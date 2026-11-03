// Is this feed a video channel? (3.10; docs/modules/3.10-video.md) A YouTube channel's or
// playlist's feed, by its address or YouTube's namespace; Vimeo and PeerTube channels,
// whose videos open on their own sites.

import { t } from '../../core/catalog.js';
import { youtubeFeedKind } from './ids.js';

/** @param {import('../../core/modules.js').DetectAbout} about */
export function detect({ url, feed }) {
  const kind = youtubeFeedKind(url);
  if (kind === 'playlist') return t('video.reason.playlist');
  if (kind || feed.namespaces.includes('yt')) return t('video.reason.channel');
  let u;
  try { u = new URL(url); } catch { return null; }
  if (/(^|\.)vimeo\.com$/i.test(u.hostname)) return t('video.reason.vimeo');
  // PeerTube's channel and account feeds: /feeds/videos.xml?videoChannelId=… or ?accountId=…
  if (/^\/feeds\/(podcast\/)?videos\.(xml|atom|json)$/.test(u.pathname) && [...u.searchParams.keys()].some((k) => /^(videoChannel|account)(Id|Name)$/.test(k))) return t('video.reason.peertube');
  return null;
}
