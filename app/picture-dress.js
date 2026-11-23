// An item's text, made ready once it's on screen (round 14; 0.14.2; app/components/ItemText.jsx):
// a caption under each picture whose description says something, a Show picture button
// for each one held until tapped, and a tap that opens a picture whole (app/pictures.js
// holds what's being seen; app/PictureViewer.jsx shows it).

import { captionFor, isPictureLink, tooSmall } from '@core/picture-caption.js';
import { t } from '@core/catalog.js';
import { showPictures } from './pictures.js';

/** A held picture's addresses put back, so it loads (with its picture element's other sizes). @param {HTMLImageElement} img */
function load(img) {
  const pic = img.parentElement?.nodeName === 'PICTURE' ? img.parentElement : null;
  for (const el of /** @type {HTMLElement[]} */ (pic ? [...pic.querySelectorAll('source'), img] : [img])) {
    if (el.dataset.sySrcset) { el.setAttribute('srcset', el.dataset.sySrcset); delete el.dataset.sySrcset; }
    if (el.dataset.sySrc) { el.setAttribute('src', el.dataset.sySrc); delete el.dataset.sySrc; }
  }
}

/** The picture a tap opens: a link's own picture (often bigger), else what the page shows. @param {HTMLImageElement} img */
const bigOf = (img) => {
  const link = img.closest('a');
  return link && isPictureLink(link.href) ? link.href : (img.currentSrc || img.src);
};

/** Whether a picture opens whole: not an icon, not held, not inside a link to another page. @param {HTMLImageElement} img */
function opens(img) {
  if (img.dataset.sySrc || img.dataset.sySrcset || img.classList.contains('sy-pic-small')) return false;
  if (!(img.currentSrc || img.src)) return false;
  const link = img.closest('a');
  if (link && !isPictureLink(link.href)) return false;
  return !(img.complete && img.naturalWidth > 0 && tooSmall({ width: img.naturalWidth, height: img.naturalHeight }));
}

/** The words beside a picture already: its figure's caption, and the line after it. @param {Element} img @param {Element} holder */
function besideOf(img, holder) {
  const out = [img.closest('figure')?.querySelector('figcaption')?.textContent ?? ''];
  let at = /** @type {Element | null} */ (holder);
  // A picture alone in its paragraph: the line after is the paragraph after.
  while (at && !at.nextElementSibling && at.parentElement && !at.parentElement.classList.contains('sy-item-text') && (at.parentElement.textContent ?? '').trim() === (at.textContent ?? '').trim()) at = at.parentElement;
  out.push((at?.nextElementSibling?.textContent ?? '').slice(0, 400));
  const title = img.getAttribute('title');
  if (title) out.push(title);
  return out;
}

/** @type {WeakMap<Element, HTMLImageElement>} */ const heldBy = new WeakMap();

/**
 * A picture a tap opens, marked so: on its own it becomes a button for the keyboard and
 * screen readers too; inside a link to a picture, the link opens it here instead.
 * @param {HTMLImageElement} img
 */
function mark(img) {
  const link = img.closest('a');
  if (link && !isPictureLink(link.href)) return;
  img.dataset.syOpen = '1';
  if (link) return;
  const alt = (img.getAttribute('alt') ?? '').trim();
  img.tabIndex = 0;
  img.setAttribute('role', 'button');
  img.setAttribute('aria-label', alt ? t('frame.pic.seeNamed', { name: alt }) : t('frame.pic.see'));
}

/**
 * An item's text, made ready once it's on screen: a caption under each picture whose
 * description says something; a Show picture button for each held one (its description,
 * or a custom emoji's name, standing in for a small one); and the pictures a tap opens
 * marked as buttons, for the keyboard and screen readers too.
 * @param {HTMLElement} root
 */
export function dressPictures(root) {
  for (const img of /** @type {NodeListOf<HTMLImageElement>} */ (root.querySelectorAll('img'))) {
    if (img.dataset.syDressed) continue;
    img.dataset.syDressed = '1';
    const held = Boolean(img.dataset.sySrc || img.dataset.sySrcset);
    const size = { width: Number(img.getAttribute('width')) || null, height: Number(img.getAttribute('height')) || null };
    const alt = (img.getAttribute('alt') ?? '').trim();
    if (tooSmall(size) || /emoji|smiley/i.test(img.className)) {
      img.classList.add('sy-pic-small');
      if (held && alt) { const w = document.createElement('span'); w.className = 'sy-pic-word'; w.textContent = alt; img.after(w); }
      continue;
    }
    const holder = img.closest('a') ?? (img.parentElement?.nodeName === 'PICTURE' ? img.parentElement : img);
    const caption = captionFor(alt, besideOf(img, holder));
    if (caption) {
      const c = document.createElement('span');
      c.className = 'sy-alt';
      c.setAttribute('aria-hidden', 'true'); // a screen reader already reads the description
      c.textContent = caption;
      holder.after(c);
    }
    if (held) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'sy-held';
      b.textContent = t('frame.pic.show');
      if (alt) b.setAttribute('aria-label', t('frame.pic.showNamed', { name: alt }));
      heldBy.set(b, img);
      holder.before(b);
    } else mark(img);
  }
}

/**
 * A tap (or Enter) on what the dressing marked in an item's text: Show picture loads a held
 * one; a picture opens whole, with the text's other pictures a swipe away. Links to other
 * pages were never marked, so they stay links.
 * @param {Element} hit a marked picture, or a Show picture button
 * @param {HTMLElement} root the item's text
 */
export function pictureTap(hit, root) {
  if (hit.classList.contains('sy-held')) {
    const img = heldBy.get(hit);
    if (img) { load(img); hit.remove(); mark(img); }
    return;
  }
  const img = /** @type {HTMLImageElement} */ (hit);
  if (!opens(img)) return;
  const all = [...root.querySelectorAll('img')].filter((i) => opens(/** @type {HTMLImageElement} */ (i)));
  showPictures(all.map((i) => ({ src: bigOf(/** @type {HTMLImageElement} */ (i)), alt: i.getAttribute('alt')?.trim() || null })), all.indexOf(img));
}
