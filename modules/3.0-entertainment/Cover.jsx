// A title's cover, poster or art, through the image proxy when that's on (0.11), or its
// initial on the section's color when there's none or it doesn't load.

import { useState } from 'preact/hooks';
import { imageProxyOn } from '../../core/services.js';
import { proxyImage } from '../../security/sanitize.js';

/** @param {{ src: string | null | undefined, name: string, size?: 'small' | 'medium' | 'large' }} props */
export function Cover({ src, name, size = 'medium' }) {
  const [failed, setFailed] = useState(/** @type {string | null} */ (null));
  const shown = src && failed !== src ? (imageProxyOn() ? proxyImage('')(src) : src) : null;
  if (!shown) return <span class={`cover cover--${size} cover--none`} aria-hidden="true">{String(name || '?').trim().charAt(0).toUpperCase()}</span>;
  return <img class={`cover cover--${size}`} src={shown} alt="" loading="lazy" referrerpolicy="no-referrer" onError={() => setFailed(src ?? null)} />;
}
