// Settings, Reading: the sites whose links open their own way (0.14.3; app/link-open.js),
// each with its way, or Remove to follow the setting above again.

import { t } from '@core/catalog.js';
import { pref, setPref } from './prefs.js';
import { useWords } from './words.js';

const WAYS = ['browser', 'preview', 'reader'];

export function LinkSites() {
  const words = useWords('settings');
  const sites = /** @type {Record<string, string>} */ (pref('reading.linkSites') ?? {});
  const names = Object.keys(sites).sort();
  if (!words || !names.length) return null;
  const set = (/** @type {string} */ host, /** @type {string | null} */ way) => {
    const next = { ...sites };
    if (way) next[host] = way; else delete next[host];
    setPref('reading.linkSites', next);
  };
  return (
    <section class="fr-setcard" aria-labelledby="group-linksites">
      <h2 class="fr-setcard__title" id="group-linksites">{t('frame.links.sites')}</h2>
      <ul class="fr-history">
        {names.map((host) => (
          <li key={host} class="fr-setrow">
            <span class="fr-setrow__text"><span class="fr-setrow__label">{host}</span></span>
            <span class="fr-toolbar">
              <select class="fr-select" value={sites[host]} aria-label={t('frame.links.wayFor', { site: host })} onChange={(e) => set(host, /** @type {HTMLSelectElement} */ (e.currentTarget).value)}>
                {WAYS.map((w) => <option key={w} value={w}>{t(`frame.setting.reading.links.${w}`)}</option>)}
              </select>
              <button type="button" class="fr-btn fr-btn--quiet" onClick={() => set(host, null)}>{t('frame.links.remove')}</button>
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
