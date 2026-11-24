// Settings, Notifications (round 9, item 6; app/notify.js): whether this device may notify,
// with Allow, and the sources you asked to hear about, each opening its page.

import { useState } from 'preact/hooks';
import { t } from '@core/catalog.js';
import { useQuery } from './library.js';
import { href } from './router.js';
import { permission, allow } from './notify.js';
import { pref, setPref } from './prefs.js';
import { shownLately } from './notify-log.js';
import { when } from '@core/time.js';

export function NotifyCard() {
  const [state, setState] = useState(permission());
  const sources = /** @type {{ key: string, name: string, section: string }[]} */ (useQuery('notify.sources', { podcasts: Boolean(pref('podcasts.notify')) }).result.value ?? []);
  return (
    <section class="fr-setcard" aria-labelledby="fr-notify-what">
      <div class="fr-setrow">
        <span class="fr-setrow__text">
          <span class="fr-setrow__label">{t('frame.notify.device')}</span>
          <span class="fr-badge">{t('frame.settings.thisDevice')}</span>
          <span class="fr-setrow__help">{t(`frame.notify.state.${state}`)}</span>
        </span>
        {state === 'default' && <button type="button" class="fr-btn" onClick={async () => setState(await allow())}>{t('frame.notify.allow')}</button>}
      </div>
      <h2 class="fr-setcard__sub" id="fr-notify-what">{t('frame.notify.what')}</h2>
      {sources.length ? (
        <ul class="fr-rows fr-notify-list">
          {sources.map((s) => (
            <li key={s.key} class="fr-rows__row">
              <div class="fr-rows__body">
                <p class="fr-rows__title"><a href={href(`/${s.section}/source/${encodeURIComponent(s.key)}`)}>{s.name}</a></p>
                <p class="fr-rows__meta">{t(`frame.notify.kind.${s.section}`)}</p>
              </div>
            </li>
          ))}
        </ul>
      ) : <p class="fr-setrow__help">{t('frame.notify.none')}</p>}
      <RecentNotices />
    </section>
  );
}

/** Recent notifications (12.7): what this device showed lately, newest first, with Clear. */
function RecentNotices() {
  const list = shownLately();
  const now = Date.now();
  return (
    <>
      <h2 class="fr-setcard__sub" id="fr-notify-recent">{t('frame.notify.recent')}</h2>
      {list.length ? (
        <>
          <ul class="fr-rows fr-notify-recent" aria-labelledby="fr-notify-recent">
            {list.map((n) => (
              <li key={`${n.at}-${n.title}`} class="fr-rows__row">
                <div class="fr-rows__body">
                  <p class="fr-rows__title">{n.path ? <a href={href(n.path)}>{n.title}</a> : n.title}</p>
                  <p class="fr-rows__meta">{[when(n.at, now), n.body.split('\n')[0]].filter(Boolean).join(' · ')}</p>
                </div>
              </li>
            ))}
          </ul>
          <button type="button" class="fr-btn fr-btn--quiet" onClick={() => setPref('notify.log', [])}>{t('frame.notify.recentClear')}</button>
        </>
      ) : <p class="fr-setrow__help">{t('frame.notify.recentNone')}</p>}
    </>
  );
}
