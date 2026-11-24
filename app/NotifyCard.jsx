// Settings, Notifications (round 9, item 6; app/notify.js): whether this device may notify,
// with Allow, and the sources you asked to hear about, each opening its page.

import { useState } from 'preact/hooks';
import { t } from '@core/catalog.js';
import { useQuery } from './library.js';
import { href } from './router.js';
import { permission, allow } from './notify.js';
import { pref } from './prefs.js';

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
    </section>
  );
}
