// Settings, Connections (12.8): everything Seymour reaches besides your own accounts above,
// each with what it's for and when it's asked, and whether it's on where a setting decides.
// What leaves the device, request by request, is the optional log in Settings, Privacy.

import { t } from '@core/catalog.js';
import { href } from './router.js';
import { pref } from './prefs.js';
import { useWords } from './words.js';

/** Each service: its words' key, and the setting that turns it on, if one does. */
const SERVICES = /** @type {{ id: string, setting?: string, where?: string }[]} */ ([
  { id: 'relay' },
  { id: 'podcastIndex' },
  { id: 'youtube' },
  { id: 'titles' },
  { id: 'recalls' },
  { id: 'osm' },
  { id: 'maps', setting: 'events.map', where: '/settings/sections' },
  { id: 'weather', setting: 'events.weather', where: '/settings/sections' },
  { id: 'sponsorBlock', setting: 'videos.sponsorBlock', where: '/settings/sections' },
  { id: 'dearrow', setting: 'videos.dearrow', where: '/settings/sections' },
  { id: 'discussions', setting: 'reading.discussions', where: '/settings/reading' },
  { id: 'archive' },
  { id: 'gdelt' },
  { id: 'onDevice' },
]);

/** On or off, for the ones a setting decides. @param {string} key */
function stateOf(key) {
  const v = pref(key);
  if (key === 'events.map') return t(v === 'always' ? 'frame.services.mapAlways' : 'frame.services.mapTap');
  return t(v === true ? 'frame.services.on' : 'frame.services.off');
}

/** What else Seymour reaches, once its words are in (app/catalog/en-services.js). */
export function OutsideServices() {
  return useWords('services') ? <OutsideServicesHere /> : null;
}

function OutsideServicesHere() {
  return (
    <section class="fr-setcard" aria-labelledby="fr-services-title">
      <h2 class="fr-setcard__title" id="fr-services-title">{t('frame.services.title')}</h2>
      <p class="fr-setrow__help">{t('frame.services.lead')}</p>
      {SERVICES.map((s) => (
        <div key={s.id} class="fr-setrow">
          <span class="fr-setrow__text">
            <span class="fr-setrow__label">{t(`frame.services.${s.id}.name`)}</span>
            <span class="fr-setrow__help">{t(`frame.services.${s.id}.what`)}</span>
          </span>
          {s.setting ? <a class="fr-btn fr-btn--quiet" href={href(s.where ?? '/settings')}>{stateOf(s.setting)}</a> : <span class="fr-muted">{t(`frame.services.${s.id}.when`)}</span>}
        </div>
      ))}
      <p class="fr-setrow__help"><a href={href('/settings/privacy')}>{t('frame.services.log')}</a></p>
    </section>
  );
}
