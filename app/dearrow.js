// Better titles and thumbnails (11.13): DeArrow's for YouTube videos, when Settings,
// Sections, Videos says so (core/dearrow.js). A list's videos are asked together, up to 12
// prefixes a request, once a session; what DeArrow chose shows in place of the title and
// thumbnail, and the video's page keeps the original title in view.

import { signal } from '@preact/signals';
import { pref } from './prefs.js';
import { brandingFor, thumbAddress } from '@core/dearrow.js';

/** @typedef {{ title: string | null, thumb: string | null }} Branding */

/** What DeArrow chose, by video id, as it arrives. */
const chosen = signal(/** @type {Record<string, Branding>} */ ({}));
/** Asked already this session. */
const asked = new Set();
/** @type {string[]} */ let waiting = [];
let timer = 0;

const hex = async (/** @type {string} */ s) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)))].map((b) => b.toString(16).padStart(2, '0')).join('');

async function askNow() {
  const ids = waiting;
  waiting = [];
  timer = 0;
  const byPrefix = new Map();
  for (const id of ids) {
    const p = (await hex(id)).slice(0, 4);
    byPrefix.set(p, [...(byPrefix.get(p) ?? []), id]);
  }
  const prefixes = [...byPrefix.keys()];
  for (let i = 0; i < prefixes.length; i += 12) {
    const some = prefixes.slice(i, i + 12);
    try {
      const r = await fetch(`/api/svc/dearrow/branding?prefixes=${some.join(',')}`, { credentials: 'omit', headers: { accept: 'application/json' } });
      if (!r.ok) continue;
      const body = /** @type {Record<string, any>} */ (await r.json());
      /** @type {Record<string, Branding>} */ const got = {};
      for (const p of some) for (const id of byPrefix.get(p)) {
        const b = brandingFor(id, body?.[p]);
        if (b.title || b.thumbAt != null) got[id] = { title: b.title, thumb: b.thumbAt != null ? thumbAddress(id, b.thumbAt) : null };
      }
      if (Object.keys(got).length) chosen.value = { ...chosen.value, ...got };
    } catch { /* the originals stay */ }
  }
}

/**
 * What to show for a video: DeArrow's title and thumbnail where it chose them and the
 * setting is on, else nothing (show the originals). Asks for it, once, the first time.
 * @param {{ platform?: string | null, videoId?: string | null }} v
 * @returns {Branding | null}
 */
export function brandingOf(v) {
  if (pref('videos.dearrow') !== true || v.platform !== 'YouTube' || !v.videoId) return null;
  const id = v.videoId;
  if (!asked.has(id)) {
    asked.add(id);
    waiting.push(id);
    if (!timer) timer = window.setTimeout(() => { askNow().catch(() => {}); }, 60);
  }
  return chosen.value[id] ?? null;
}

/** A video's title as shown: DeArrow's when it chose one. @param {{ title: string, platform?: string | null, videoId?: string | null }} v */
export const titleOf = (v) => brandingOf(v)?.title ?? v.title;
