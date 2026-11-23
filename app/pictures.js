// Pictures in what you read (round 14; 0.14.2): when they load (Settings, Reading, Load
// pictures), and which are being seen whole. Kept small, since the frame holds it: the
// viewer itself (app/PictureViewer.jsx) loads the first time it's opened, and an item's
// text gets its captions and Show picture buttons from app/picture-dress.js, which comes
// with the screens that show text. A post's own pictures are Social's
// (app/screens/Social.jsx, Pictures).

import { signal } from '@preact/signals';
import { pref } from './prefs.js';

/** @typedef {{ src: string, alt: string | null, video?: string | null }} Shown */

/** The pictures being looked at, and which one; null when the viewer is closed. */
export const viewing = signal(/** @type {null | { pictures: Shown[], at: number }} */ (null));

/**
 * Whether pictures wait for a tap on this device now: always with When I tap; with Not on
 * mobile data, while the device says it's on mobile data or asks to save data (only some
 * browsers can tell; the rest load them).
 */
export function holdPictures() {
  const mode = pref('reading.pictures');
  if (mode === 'tap') return true;
  if (mode !== 'wifi') return false;
  const c = /** @type {any} */ (navigator).connection;
  return Boolean(c && (c.saveData || c.type === 'cellular'));
}

/** @param {Shown[]} pictures @param {number} at */
export function showPictures(pictures, at = 0) {
  if (pictures.length) viewing.value = { pictures, at: Math.max(0, Math.min(at, pictures.length - 1)) };
}

