// A picture seen whole (round 14; 0.14.2): fit to the screen on a dark ground, its
// description under it, and the item's other pictures a swipe, an arrow key or a button
// away. Double-click, double-tap, pinch or the wheel zooms, and a drag then looks around.
// Esc, ✕, a click beside the picture or a swipe down closes it. Open the picture takes it
// to a new tab. Loads the first time a picture is opened (app/pictures.js), so the first
// download doesn't carry it.

import { useEffect, useRef, useState } from 'preact/hooks';
import { t } from '@core/catalog.js';
import { Icon } from './Icon.jsx';
import { captionFor } from '@core/picture-caption.js';
import { viewing } from './pictures.js';

const MAX = 5;
const SWIPE = 60;
const DOWN = 90;

/** A Mastodon video plays here; a Bluesky one (a stream only Safari plays) opens on its site. @param {string | null | undefined} v */
const playable = (v) => Boolean(v) && !/\.m3u8(\?|$)/i.test(String(v));

export function PictureViewer() {
  const v = viewing.value;
  const ref = useRef(/** @type {HTMLDialogElement | null} */ (null));
  const [at, setAt] = useState(v?.at ?? 0);
  const [zoom, setZoom] = useState({ s: 1, x: 0, y: 0 });
  const [drag, setDrag] = useState({ x: 0, y: 0 });
  const [failed, setFailed] = useState(false);
  const pointers = useRef(/** @type {Map<number, { x: number, y: number }>} */ (new Map()));
  const gesture = useRef(/** @type {any} */ (null));
  const lastTap = useRef(0);
  const pictures = v?.pictures ?? [];
  const n = pictures.length;
  const p = pictures[at];

  const close = () => { viewing.value = null; };
  const go = (/** @type {number} */ to) => { if (to < 0 || to >= n) return; setAt(to); setZoom({ s: 1, x: 0, y: 0 }); setFailed(false); };

  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal();
    return () => { if (d?.open) d.close(); };
  }, []);
  useEffect(() => { if (v) { setAt(v.at); setZoom({ s: 1, x: 0, y: 0 }); setFailed(false); } }, [v]);
  // The next and previous load while this one is looked at.
  useEffect(() => {
    for (const q of [pictures[at + 1], pictures[at - 1]]) if (q) { const i = new Image(); i.referrerPolicy = 'no-referrer'; i.src = q.src; }
  }, [at, pictures]);

  if (!v || !p) return null;

  /** Zoom to s, keeping the point (cx, cy) on the stage where it is. @param {number} s @param {number} cx @param {number} cy */
  const zoomTo = (s, cx, cy) => {
    const box = ref.current?.querySelector('.fr-viewer__stage')?.getBoundingClientRect();
    const to = Math.max(1, Math.min(MAX, s));
    if (!box || to === 1) { setZoom({ s: 1, x: 0, y: 0 }); return; }
    const ox = cx - (box.left + box.width / 2);
    const oy = cy - (box.top + box.height / 2);
    setZoom((z) => ({ s: to, x: ox - ((ox - z.x) * to) / z.s, y: oy - ((oy - z.y) * to) / z.s }));
  };

  const onKey = (/** @type {KeyboardEvent} */ e) => {
    if (e.key === 'ArrowRight') { e.preventDefault(); go(at + 1); }
    else if (e.key === 'ArrowLeft') { e.preventDefault(); go(at - 1); }
    else if (e.key === '+' || e.key === '=') { e.preventDefault(); setZoom((z) => ({ ...z, s: Math.min(MAX, z.s * 1.5) })); }
    else if (e.key === '-') { e.preventDefault(); setZoom((z) => (z.s / 1.5 <= 1 ? { s: 1, x: 0, y: 0 } : { ...z, s: z.s / 1.5 })); }
    else if (e.key === '0') { e.preventDefault(); setZoom({ s: 1, x: 0, y: 0 }); }
  };

  const down = (/** @type {PointerEvent} */ e) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    try { /** @type {HTMLElement} */ (e.currentTarget).setPointerCapture(e.pointerId); } catch { /* a pointer the browser no longer has */ }
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const pts = [...pointers.current.values()];
    if (pts.length === 2) gesture.current = { kind: 'pinch', dist: Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y), s: zoom.s, cx: (pts[0].x + pts[1].x) / 2, cy: (pts[0].y + pts[1].y) / 2 };
    else gesture.current = { kind: zoom.s > 1 ? 'pan' : 'swipe', x: e.clientX, y: e.clientY, zx: zoom.x, zy: zoom.y, moved: false, onPicture: Boolean(/** @type {Element} */ (e.target).closest?.('img, video')) };
  };
  const move = (/** @type {PointerEvent} */ e) => {
    if (!pointers.current.has(e.pointerId)) return;
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    const g = gesture.current;
    if (!g) return;
    if (g.kind === 'pinch') {
      const pts = [...pointers.current.values()];
      if (pts.length < 2) return;
      const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      zoomTo((g.s * dist) / g.dist, g.cx, g.cy);
      return;
    }
    const dx = e.clientX - g.x;
    const dy = e.clientY - g.y;
    if (Math.abs(dx) + Math.abs(dy) > 6) g.moved = true;
    if (g.kind === 'pan') setZoom((z) => ({ ...z, x: g.zx + dx, y: g.zy + dy }));
    else setDrag({ x: Math.abs(dx) > Math.abs(dy) ? dx : 0, y: Math.abs(dy) > Math.abs(dx) && dy > 0 ? dy : 0 });
  };
  const up = (/** @type {PointerEvent} */ e) => {
    pointers.current.delete(e.pointerId);
    const g = gesture.current;
    if (!g) return;
    if (g.kind === 'pinch') { if (pointers.current.size === 0) gesture.current = null; return; }
    gesture.current = null;
    setDrag({ x: 0, y: 0 });
    const dx = e.clientX - g.x;
    const dy = e.clientY - g.y;
    if (g.kind === 'swipe' && g.moved) {
      if (Math.abs(dx) > SWIPE && Math.abs(dx) > Math.abs(dy)) go(at + (dx > 0 ? -1 : 1));
      else if (dy > DOWN && dy > Math.abs(dx)) close();
      return;
    }
    if (g.moved) return;
    // A tap: twice quickly zooms in or back out; beside the picture, once closes.
    const now = Date.now();
    if (now - lastTap.current < 320) { lastTap.current = 0; zoomTo(zoom.s > 1 ? 1 : 2.5, e.clientX, e.clientY); return; }
    lastTap.current = now;
    if (!g.onPicture && e.pointerType === 'mouse') close();
  };
  const wheel = (/** @type {WheelEvent} */ e) => { e.preventDefault(); zoomTo(zoom.s * (e.deltaY < 0 ? 1.2 : 1 / 1.2), e.clientX, e.clientY); };

  const shift = { x: zoom.x + drag.x, y: zoom.y + drag.y };
  const look = { transform: `translate(${shift.x}px, ${shift.y}px) scale(${zoom.s})`, opacity: drag.y ? String(Math.max(0.4, 1 - drag.y / 400)) : '' };
  const label = n > 1 ? t('frame.pic.countOf', { at: at + 1, n }) : t('frame.pic.title');
  // A description that says something; a file name or "image" isn't shown.
  const caption = captionFor(p.alt);

  return (
    <dialog ref={ref} class={`fr-viewer ${zoom.s > 1 ? 'is-zoomed' : ''}`} aria-label={label} onCancel={(e) => { e.preventDefault(); close(); }} onKeyDown={onKey}>
      <div class="fr-viewer__bar">
        <span class="fr-viewer__count fr-num" aria-live="polite">{n > 1 ? t('frame.pic.countOf', { at: at + 1, n }) : ''}</span>
        <a class="fr-btn fr-btn--quiet fr-viewer__open" href={p.video && !playable(p.video) ? p.video : p.src} target="_blank" rel="noopener noreferrer" referrerPolicy="no-referrer">
          <Icon name="ext" />{t('frame.pic.open')}
        </a>
        <button type="button" class="fr-iconbtn" aria-label={t('frame.pic.close')} onClick={close} autoFocus><Icon name="close" /></button>
      </div>
      <div class="fr-viewer__stage" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onWheel={wheel}>
        {failed ? <p class="fr-viewer__failed">{t('frame.pic.failed')}</p>
          : p.video && playable(p.video)
            ? <video key={p.video} class="fr-viewer__pic" src={p.video} poster={p.src} controls playsInline preload="metadata" />
            : <img key={p.src} class="fr-viewer__pic" src={p.src} alt={p.alt ?? ''} referrerPolicy="no-referrer" draggable={false} style={look} onError={() => setFailed(true)} />}
      </div>
      {n > 1 && (
        <>
          <button type="button" class="fr-viewer__step is-prev" aria-label={t('frame.pic.prev')} disabled={at === 0} onClick={() => go(at - 1)}><Icon name="prev" /></button>
          <button type="button" class="fr-viewer__step is-next" aria-label={t('frame.pic.next')} disabled={at === n - 1} onClick={() => go(at + 1)}><Icon name="next" /></button>
        </>
      )}
      {/* The picture's own description already says it to a screen reader. */}
      {caption ? <p class="fr-viewer__alt" aria-hidden="true">{caption}</p> : null}
    </dialog>
  );
}
