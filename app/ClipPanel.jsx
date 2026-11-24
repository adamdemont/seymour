// Clip a moment (10.2.5; app/clip.js): from where you are back 30 seconds, changeable, as a
// link to that stretch of the episode's audio; Play it to hear the clip, then Share or Copy.

import { useState } from 'preact/hooks';
import { t } from '@core/catalog.js';
import { time, seek, toggle, playing } from './player.js';
import { say } from './toast.jsx';
import { Icon } from './Icon.jsx';
import { clipClock, readClock, clipUrl, clipFits } from './clip.js';

/** @param {{ p: { title: string, sourceName: string | null, audioUrl: string }, length: number, onClose: () => void }} props */
export function ClipPanel({ p, length, onClose }) {
  const now = Math.floor(time.value);
  const [start, setStart] = useState(clipClock(Math.max(0, now - 30)));
  const [end, setEnd] = useState(clipClock(Math.max(now, 1)));
  const a = readClock(start);
  const b = readClock(end);
  const ok = clipFits(a, b, length);
  const url = ok ? clipUrl(p.audioUrl, /** @type {number} */ (a), /** @type {number} */ (b)) : '';
  const words = ok ? t('frame.clip.text', { title: p.title, show: p.sourceName ?? '', from: clipClock(/** @type {number} */ (a)), to: clipClock(/** @type {number} */ (b)) }) : '';
  const share = async () => {
    if (!ok) return;
    if (typeof navigator.share === 'function') {
      try { await navigator.share({ title: p.title, text: words, url }); return; } catch (e) { if (/** @type {any} */ (e)?.name === 'AbortError') return; }
    }
    try { await navigator.clipboard.writeText(`${words} ${url}`); say(t('frame.clip.copied')); } catch { say(t('frame.clip.copyFailed')); }
  };
  const hear = () => {
    if (!ok) return;
    seek(/** @type {number} */ (a));
    if (!playing.value) toggle();
    const stopAt = /** @type {number} */ (b);
    const check = setInterval(() => { if (!(time.value < stopAt)) { clearInterval(check); if (playing.value) toggle(); } }, 250);
    setTimeout(() => clearInterval(check), (stopAt - /** @type {number} */ (a) + 5) * 1000);
  };
  return (
    <section class="fr-setcard fr-clip" aria-labelledby="fr-clip-title">
      <div class="fr-series__head">
        <h2 class="fr-label" id="fr-clip-title">{t('frame.clip.title')}</h2>
        <button type="button" class="fr-iconbtn" aria-label={t('frame.close')} onClick={onClose}><Icon name="close" /></button>
      </div>
      <div class="fr-toolbar">
        <label class="fr-field fr-clip__time">{t('frame.clip.from')}<input class="fr-input fr-num" value={start} inputMode="numeric" onInput={(e) => setStart(/** @type {HTMLInputElement} */ (e.currentTarget).value)} /></label>
        <button type="button" class="fr-btn fr-btn--quiet" onClick={() => setStart(clipClock(time.value))}>{t('frame.clip.now')}</button>
        <label class="fr-field fr-clip__time">{t('frame.clip.to')}<input class="fr-input fr-num" value={end} inputMode="numeric" onInput={(e) => setEnd(/** @type {HTMLInputElement} */ (e.currentTarget).value)} /></label>
        <button type="button" class="fr-btn fr-btn--quiet" onClick={() => setEnd(clipClock(time.value))}>{t('frame.clip.now')}</button>
      </div>
      {!ok && <p class="fr-error" role="alert">{t('frame.clip.bad')}</p>}
      <div class="fr-toolbar">
        <button type="button" class="fr-btn" disabled={!ok} onClick={hear}><Icon name="play" />{t('frame.clip.hear')}</button>
        <button type="button" class="fr-btn fr-btn--primary" disabled={!ok} onClick={share}>{typeof navigator.share === 'function' ? t('frame.clip.share') : t('frame.clip.copy')}</button>
      </div>
      <p class="fr-hint">{t('frame.clip.note')}</p>
    </section>
  );
}
