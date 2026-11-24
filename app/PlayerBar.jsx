// The player bar (0.8; prototype round 1): on every screen while something is loaded,
// above the phone's bottom bar and at the foot of the main area on a computer. Its artwork,
// title, show and time; back, play or pause, forward; tapping the title opens the full
// player. A thin line along its top shows how far through it is. Pop out opens it in its
// own small window, where the browser can (app/popout.jsx).

import { t } from '@core/catalog.js';
import { href } from './router.js';
import { current, playing, waiting, time, length, problem, toggle, skip, back, forward, clock } from './player.js';
import { Icon } from './Icon.jsx';
import { canPopOut, poppedOut } from './popout-state.js';

/** Pop out (0.20): the window's code loads the first time it's pressed (the browser allows a few seconds from the press). */
const popOut = () => import('./popout.jsx').then((m) => m.popOut());

export function PlayerBar() {
  const p = current.value;
  if (!p) return null;
  const d = length.value || p.duration || 0;
  const pct = d ? Math.min(100, (time.value / d) * 100) : 0;
  return (
    <section class="fr-pbar" aria-label={t('frame.player.label')}>
      <span class="fr-pbar__line" style={{ width: `${pct}%` }} aria-hidden="true" />
      {p.imageUrl ? <img class="fr-pbar__art" src={p.imageUrl} alt="" referrerPolicy="no-referrer" /> : <span class="fr-pbar__art fr-pbar__art--none"><Icon name="podcasts" /></span>}
      <a class="fr-pbar__text" href={href('/player')}>
        <span class="fr-pbar__title">{p.title}</span>
        <span class="fr-pbar__meta">{problem.value ?? `${p.sourceName ?? ''} · ${clock(time.value)} / ${clock(d)}`}</span>
      </a>
      <button type="button" class="fr-iconbtn fr-pbar__skip" aria-label={t('frame.player.back', { n: back() })} onClick={() => skip(-back())}><Icon name="rewind" /></button>
      <button type="button" class="fr-iconbtn fr-pbar__play" aria-label={playing.value ? t('frame.player.pause') : t('frame.player.play')} aria-busy={waiting.value} onClick={toggle}>
        <Icon name={playing.value ? 'pause' : 'play'} />
      </button>
      <button type="button" class="fr-iconbtn fr-pbar__skip" aria-label={t('frame.player.forward', { n: forward() })} onClick={() => skip(forward())}><Icon name="forward" /></button>
      {/* Pop out (0.20): the player in its own small window, where the browser can. */}
      {canPopOut() && <button type="button" class="fr-iconbtn fr-pbar__pop" aria-label={t('frame.player.popOut')} title={t('frame.player.popOut')} aria-pressed={poppedOut.value != null} onClick={() => popOut().catch((e) => console.warn('Pop out', e))}><Icon name="popout" /></button>}
    </section>
  );
}
