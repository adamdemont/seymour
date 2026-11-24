// A pop-out player (0.20): what's playing in its own small window that stays on top of the
// others, on a computer whose browser has Document Picture-in-Picture (Chrome and Edge do).
// It's the same player: the window shows its artwork, title and time, with back, play or
// pause and forward, and closing it changes nothing. Seymour's styles and looks go with it.

import { signal } from '@preact/signals';
import { render } from 'preact';
import { t } from '@core/catalog.js';
import { current, playing, waiting, time, length, problem, toggle, skip, back, forward, clock } from './player.js';
import { Icon } from './Icon.jsx';

/** The pop-out's window while it's open. */
export const poppedOut = signal(/** @type {Window | null} */ (null));

const pip = () => /** @type {any} */ (globalThis).documentPictureInPicture;
/** Whether this browser can pop the player out. */
export const canPopOut = () => typeof pip()?.requestWindow === 'function';

/** The player, small, in the pop-out's window. */
function MiniPlayer() {
  const p = current.value;
  if (!p) return <p class="fr-mini__none">{t('frame.player.popNothing')}</p>;
  const d = length.value || p.duration || 0;
  const pct = d ? Math.min(100, (time.value / d) * 100) : 0;
  return (
    <section class="fr-mini" aria-label={t('frame.player.label')}>
      {p.imageUrl ? <img class="fr-pbar__art" src={p.imageUrl} alt="" referrerPolicy="no-referrer" /> : <span class="fr-pbar__art fr-pbar__art--none"><Icon name="podcasts" /></span>}
      <div class="fr-mini__text">
        <span class="fr-pbar__title">{p.title}</span>
        <span class="fr-pbar__meta">{problem.value ?? `${p.sourceName ?? ''} · ${clock(time.value)} / ${clock(d)}`}</span>
        <span class="fr-mini__line" aria-hidden="true"><i style={{ width: `${pct}%` }} /></span>
      </div>
      <div class="fr-mini__controls">
        <button type="button" class="fr-iconbtn" aria-label={t('frame.player.back', { n: back() })} onClick={() => skip(-back())}><Icon name="rewind" /></button>
        <button type="button" class="fr-iconbtn fr-pbar__play" aria-label={playing.value ? t('frame.player.pause') : t('frame.player.play')} aria-busy={waiting.value} onClick={toggle}>
          <Icon name={playing.value ? 'pause' : 'play'} />
        </button>
        <button type="button" class="fr-iconbtn" aria-label={t('frame.player.forward', { n: forward() })} onClick={() => skip(forward())}><Icon name="forward" /></button>
      </div>
    </section>
  );
}

/**
 * This page's styles in the pop-out's window, as one constructed style sheet (the page's
 * own policy refuses inline styles; a constructed sheet isn't one), or as links where the
 * browser can't construct one.
 * @param {Window} win
 */
function copyStyles(win) {
  const doc = win.document;
  const W = /** @type {any} */ (win);
  try {
    const text = [...document.styleSheets].map((sheet) => [...sheet.cssRules].map((r) => r.cssText).join('\n')).join('\n');
    const sheet = new W.CSSStyleSheet();
    sheet.replaceSync(text);
    /** @type {any} */ (doc).adoptedStyleSheets = [sheet];
    return;
  } catch { /* links instead */ }
  for (const l of document.querySelectorAll('link[rel="stylesheet"]')) {
    const c = doc.createElement('link');
    c.rel = 'stylesheet';
    c.href = /** @type {HTMLLinkElement} */ (l).href;
    doc.head.append(c);
  }
}

/** Opens the pop-out, or brings it forward if it's open. Asked from a click (the browser requires one). */
export async function popOut() {
  if (poppedOut.value && !poppedOut.value.closed) { poppedOut.value.focus(); return; }
  if (!canPopOut()) return;
  const win = /** @type {Window} */ (await pip().requestWindow({ width: 380, height: 104 }));
  const doc = win.document;
  // Seymour's styles, and its theme, contrast, motion and text size, as on this page.
  copyStyles(win);
  for (const [k, v] of Object.entries(document.documentElement.dataset)) if (v != null) doc.documentElement.dataset[k] = v;
  doc.documentElement.lang = document.documentElement.lang;
  doc.title = t('frame.player.popTitle');
  doc.body.className = 'fr-mini-body';
  const root = doc.createElement('div');
  doc.body.append(root);
  render(<MiniPlayer />, root);
  poppedOut.value = win;
  win.addEventListener('pagehide', () => { render(null, root); poppedOut.value = null; }, { once: true });
}
