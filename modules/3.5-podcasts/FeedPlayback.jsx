// Playback for one podcast (3.5.5), among its feed's settings: its own speed, the seconds
// skipped at the start (an intro) and the end (credits), and whether the next episode
// plays. Each says "As in Playback settings" until it's given its own; Feeds.PlaybackOptions
// holds only what's set.

import { t } from '../../core/catalog.js';
import { setFeed } from '../../core/feed-actions.js';
import { Icon } from '../../app/components/Icon.jsx';
import { ownOptions, withOwn } from './options.js';

const SPEEDS = [50, 75, 90, 100, 110, 125, 150, 175, 200, 250, 300];
const SKIPS = [5, 10, 15, 20, 30, 45, 60, 90, 120, 180, 300];

/** @param {{ feed: any }} props */
export default function FeedPlayback({ feed }) {
  const own = ownOptions(feed.playbackOptions);
  const id = `feed-${String(feed.key).replace(/\W/g, '')}-play`;
  /** @param {Parameters<typeof withOwn>[1]} change */
  const set = (change) => setFeed(feed.key, { PlaybackOptions: withOwn(feed.playbackOptions, change) });
  const value = (/** @type {Event} */ e) => /** @type {HTMLSelectElement} */ (e.currentTarget).value;
  return (
    <>
      <div class="sy-setting">
        <label class="body" for={`${id}-speed`}>{t('podcasts.feed.speed')}</label>
        <span class="caption sy-setting__help">{t('podcasts.feed.speed.help')}</span>
        <span class="sy-select"><select id={`${id}-speed`} class="body" value={own.speed ? String(own.speed) : ''} onChange={(e) => set({ speed: value(e) ? Number(value(e)) : undefined })}>
          <option value="">{t('podcasts.feed.follow')}</option>
          {SPEEDS.map((p) => <option key={p} value={String(p)}>{t('player.speedValue', { n: p / 100 })}</option>)}
        </select><Icon name="down" /></span>
      </div>
      {/** @type {const} */ (['skipStart', 'skipEnd']).map((k) => (
        <div class="sy-setting" key={k}>
          <label class="body" for={`${id}-${k}`}>{t(`podcasts.feed.${k}`)}</label>
          <span class="caption sy-setting__help">{t(`podcasts.feed.${k}.help`)}</span>
          <span class="sy-select"><select id={`${id}-${k}`} class="body" value={own[k] ? String(own[k]) : ''} onChange={(e) => set({ [k]: value(e) ? Number(value(e)) : undefined })}>
            <option value="">{t('podcasts.feed.none')}</option>
            {SKIPS.map((n) => <option key={n} value={String(n)}>{t('podcasts.feed.seconds', { n })}</option>)}
          </select><Icon name="down" /></span>
        </div>
      ))}
      <div class="sy-setting">
        <label class="body" for={`${id}-next`}>{t('podcasts.feed.playNext')}</label>
        <span class="caption sy-setting__help">{t('podcasts.feed.playNext.help')}</span>
        <span class="sy-select"><select id={`${id}-next`} class="body" value={own.playNext == null ? '' : own.playNext ? 'on' : 'off'} onChange={(e) => set({ playNext: value(e) ? value(e) === 'on' : undefined })}>
          <option value="">{t('podcasts.feed.follow')}</option>
          <option value="on">{t('podcasts.feed.on')}</option>
          <option value="off">{t('podcasts.feed.off')}</option>
        </select><Icon name="down" /></span>
      </div>
    </>
  );
}
