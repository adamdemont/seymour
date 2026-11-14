// The full player (/player; modules/podcasts.md, The full player) and Up next (/queue).
// The player: artwork, title and show, a scrubber with the time gone and left, back, play
// and forward, speed, Mark played, Favorite and the episode's page; then Up next, one list
// for everything playable, in your order: play one, move it up or down, take it off.

import { t } from '@core/catalog.js';
import * as store from '@db/v2/store.js';
import { library, useQuery } from '../library.js';
import { route, href } from '../router.js';
import { current, playing, waiting, time, length, problem, toggle, skip, seek, play, setSpeed, speed, SPEEDS, back, forward, clock, dequeue, reorder } from '../player.js';
import { ScreenHead, Empty } from '../ui.jsx';
import { Icon } from '../Icon.jsx';

/** Up next, everything in it. */
export function UpNextList() {
  const list = /** @type {any[]} */ (useQuery('upnext.list').result.value ?? []);
  if (!list.length) return <Empty title={t('frame.upnext.empty')} text={t('frame.upnext.emptyText')} />;
  const total = list.reduce((n, x) => n + Math.max(0, (x.duration ?? 0) - (x.progress ?? 0)), 0);
  return (
    <section aria-labelledby="fr-upnext-title" class="fr-upnext">
      <div class="fr-upnext__head">
        <h2 class="fr-label" id="fr-upnext-title">{t('frame.upnext.title')}</h2>
        <span class="fr-muted">{t('frame.upnext.sub', { n: list.length, time: clock(total) })}</span>
      </div>
      <ol class="fr-rows">
        {list.map((x, i) => (
          <li key={x.key} class="fr-rows__row">
            <span class="fr-muted fr-num fr-upnext__n">{i + 1}</span>
            {x.imageUrl ? <img class="fr-ep__art" src={x.imageUrl} alt="" loading="lazy" referrerPolicy="no-referrer" /> : <span class="fr-ep__art fr-ep__art--none" />}
            <div class="fr-rows__body">
              <p class="fr-rows__title"><a href={href(`/${x.section}/item/${encodeURIComponent(x.key)}`)}>{x.title}</a></p>
              <p class="fr-rows__meta">{[x.sourceName, x.duration ? clock(Math.max(0, x.duration - (x.progress ?? 0))) : null].filter(Boolean).join(' · ')}</p>
            </div>
            <button type="button" class="fr-iconbtn" aria-label={t('frame.player.playThis', { title: x.title })} onClick={() => play(x.key)}><Icon name="play" /></button>
            <button type="button" class="fr-iconbtn" aria-label={t('frame.upnext.up', { title: x.title })} disabled={i === 0} onClick={() => reorder(list, i, i - 1)}><Icon name="up" /></button>
            <button type="button" class="fr-iconbtn" aria-label={t('frame.upnext.down', { title: x.title })} disabled={i === list.length - 1} onClick={() => reorder(list, i, i + 1)}><Icon name="down" /></button>
            <button type="button" class="fr-iconbtn" aria-label={t('frame.upnext.remove', { title: x.title })} onClick={() => dequeue(x.key)}><Icon name="close" /></button>
          </li>
        ))}
      </ol>
    </section>
  );
}

export function PlayerScreen() {
  const p = current.value;
  const isQueue = route.value.screen === 'queue';
  const live = /** @type {any} */ (useQuery('player.item', { key: p?.key ?? '' }).result.value);
  if (isQueue || !p) {
    return (
      <div class="fr-screen fr-player">
        <ScreenHead title={isQueue ? t('frame.screen.queue') : t('frame.screen.player')} sub={!p && !isQueue ? t('frame.player.nothing') : undefined} />
        <UpNextList />
      </div>
    );
  }
  const d = length.value || p.duration || 0;
  return (
    <div class="fr-screen fr-player">
      <div class="fr-player__top">
        {p.imageUrl ? <img class="fr-player__art" src={p.imageUrl} alt="" referrerPolicy="no-referrer" /> : <span class="fr-player__art fr-pbar__art--none"><Icon name="podcasts" /></span>}
        <div class="fr-player__what">
          <p class="fr-reader__kind">{p.sourceName}</p>
          <h1 class="fr-player__title" id="fr-title" tabIndex={-1}>{p.title}</h1>
          {problem.value && <p class="fr-error" role="alert">{problem.value}</p>}
        </div>
      </div>
      <div class="fr-player__scrub">
        <input type="range" min={0} max={Math.max(1, Math.floor(d))} step={1} value={Math.floor(time.value)} aria-label={t('frame.player.position')}
          aria-valuetext={t('frame.player.at', { at: clock(time.value), of: clock(d) })} onInput={(e) => seek(Number(/** @type {HTMLInputElement} */ (e.currentTarget).value))} />
        <div class="fr-player__times fr-num"><span>{clock(time.value)}</span><span>{`-${clock(Math.max(0, d - time.value))}`}</span></div>
      </div>
      <div class="fr-player__controls">
        <button type="button" class="fr-iconbtn fr-player__skip" aria-label={t('frame.player.back', { n: back() })} onClick={() => skip(-back())}><Icon name="rewind" /><span class="fr-num">{back()}</span></button>
        <button type="button" class="fr-player__big" aria-label={playing.value ? t('frame.player.pause') : t('frame.player.play')} aria-busy={waiting.value} onClick={toggle}><Icon name={playing.value ? 'pause' : 'play'} /></button>
        <button type="button" class="fr-iconbtn fr-player__skip" aria-label={t('frame.player.forward', { n: forward() })} onClick={() => skip(forward())}><Icon name="forward" /><span class="fr-num">{forward()}</span></button>
      </div>
      <div class="fr-toolbar fr-player__more">
        <label class="fr-player__speed">
          <span class="sy-visually-hidden">{t('frame.player.speed')}</span>
          <select class="fr-select" value={String(speed.value)} onChange={(e) => setSpeed(Number(/** @type {HTMLSelectElement} */ (e.currentTarget).value))}>
            {SPEEDS.map((s) => <option key={s} value={String(s)}>{t('frame.player.times', { n: s })}</option>)}
          </select>
        </label>
        {live && (
          <>
            <button type="button" class="fr-btn fr-btn--quiet" aria-pressed={!!live.favoritedAt} onClick={() => library.change(store.favorite(p.key, live.favoritedAt ? null : Date.now()))}><Icon name="saved" />{t('frame.reader.favorite')}</button>
            <button type="button" class="fr-btn fr-btn--quiet" onClick={() => library.change(store.markRead(p.key, live.readAt ? null : Date.now()))}>{live.readAt ? t('frame.podcasts.markUnplayed') : t('frame.podcasts.markPlayed')}</button>
          </>
        )}
        <a class="fr-btn fr-btn--quiet" href={href(`/${p.section}/item/${encodeURIComponent(p.key)}`)}>{t('frame.player.episodePage')}</a>
      </div>
      <UpNextList />
    </div>
  );
}
