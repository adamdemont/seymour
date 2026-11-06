// An image item's part of the reader (2.3.1): its gallery, every picture it carries with
// its caption and description below (Captions and image descriptions), each opening the
// full-screen viewer: one picture at a time, the arrow keys or buttons moving through
// them, Escape closing it, and the item marked read once it's viewed full screen (Mark
// read when viewed full screen). The pictures in the text below are the gallery's, so
// they're not shown twice (app.css).

import { useEffect, useRef, useState } from 'preact/hooks';
import { t } from '../../core/catalog.js';
import { setting } from '../../core/settings.js';
import { imageProxyOn } from '../../core/services.js';
import { markRead } from '../../core/actions.js';
import { proxyImage } from '../../security/sanitize.js';
import { Icon } from '../../app/components/Icon.jsx';

/** @typedef {import('../../core/feed-parse.js').MediaPicture} Picture */

/** The item's gallery, as the refinement kept it. @returns {Picture[]} */
function picturesIn(/** @type {any} */ item) {
  try { const v = JSON.parse(item.media ?? 'null'); return Array.isArray(v) ? v.filter((p) => p && typeof p.url === 'string') : []; } catch { return []; }
}

const shown = (/** @type {string} */ url) => (imageProxyOn() ? proxyImage('')(url) : url);

/** @param {{ pictures: Picture[], at: number, captions: boolean, onMove: (to: number) => void, onClose: () => void }} props */
function Viewer({ pictures, at, captions, onMove, onClose }) {
  const box = useRef(/** @type {HTMLDivElement | null} */ (null));
  const p = pictures[at];
  const total = pictures.length;
  useEffect(() => {
    const before = /** @type {HTMLElement | null} */ (document.activeElement);
    box.current?.querySelector('button')?.focus();
    return () => { if (before?.isConnected) before.focus(); };
  }, []);
  const keys = (/** @type {KeyboardEvent} */ e) => {
    if (e.key === 'Escape') { e.stopPropagation(); onClose(); }
    else if (e.key === 'ArrowRight' && at < total - 1) { e.stopPropagation(); onMove(at + 1); }
    else if (e.key === 'ArrowLeft' && at > 0) { e.stopPropagation(); onMove(at - 1); }
  };
  return (
    <div class="viewer" ref={box} role="dialog" aria-modal="true" aria-label={t('images.viewer')} onKeyDown={keys}>
      <div class="viewer__bar">
        <span class="label viewer__count" aria-live="polite">{t('images.count', { n: at + 1, total })}</span>
        <span class="toolbar__gap" />
        <button class="sy-btn sy-btn--icon" type="button" aria-label={t('images.close')} onClick={onClose}><Icon name="close" /></button>
      </div>
      <figure class="viewer__figure">
        <img class="viewer__image" src={shown(p.url)} alt={p.alt ?? ''} referrerpolicy="no-referrer" />
        {captions && (p.caption || p.alt) && (
          <figcaption class="body viewer__caption">
            {p.caption && <span>{p.caption}</span>}
            {p.alt && p.alt !== p.caption && <span class="caption viewer__alt"><span class="sy-visually-hidden">{t('images.alt')}: </span>{p.alt}</span>}
          </figcaption>
        )}
      </figure>
      {total > 1 && (
        <div class="viewer__moves">
          <button class="sy-btn sy-btn--icon" type="button" aria-label={t('images.previous')} disabled={at === 0} onClick={() => onMove(at - 1)}><Icon name="previous" /></button>
          <button class="sy-btn sy-btn--icon" type="button" aria-label={t('images.next')} disabled={at === total - 1} onClick={() => onMove(at + 1)}><Icon name="next" /></button>
        </div>
      )}
    </div>
  );
}

/** @param {{ item: any }} props */
export default function ImagePart({ item }) {
  const pictures = picturesIn(item);
  const [open, setOpen] = useState(/** @type {number | null} */ (null));
  useEffect(() => setOpen(null), [item.key]);
  if (!pictures.length) return null;
  const captions = setting('images_captions') !== false;
  const view = (/** @type {number} */ i) => {
    setOpen(i);
    if (setting('images_read_full') !== false && item.unread) markRead([item.key]).catch(() => {});
  };
  return (
    <>
      <div class={`gallery${pictures.length === 1 ? ' gallery--one' : ''}`} aria-label={t('images.gallery')} role="group">
        {pictures.map((p, i) => (
          <figure key={p.url} class="gallery__item">
            <button class="gallery__open" type="button" aria-label={t('images.open', { n: i + 1, total: pictures.length })} onClick={() => view(i)}>
              <img class="gallery__image" src={shown(p.url)} alt={p.alt ?? ''} loading="lazy" referrerpolicy="no-referrer" width={p.width ?? undefined} height={p.height ?? undefined} />
            </button>
            {captions && (p.caption || p.alt) && <figcaption class="caption gallery__caption">{p.caption ?? p.alt}</figcaption>}
          </figure>
        ))}
      </div>
      {open !== null && pictures[open] && <Viewer pictures={pictures} at={open} captions={captions} onMove={setOpen} onClose={() => setOpen(null)} />}
    </>
  );
}
