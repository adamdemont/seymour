// Settings, Privacy: Private categories (0.19). What's filed in one, or a category under it,
// is kept off Home (db/v2/queries.js reads the setting itself), and its notifications say
// only that something's new (app/notify.js). Synced, so every device agrees.

import { t } from '@core/catalog.js';
import { useQuery } from './library.js';
import { pref, setPref } from './prefs.js';
import { useWords } from './words.js';

export function PrivateCategories() {
  const ready = useWords('settings');
  const cats = /** @type {{ key: string, parentKey: string | null, name: string, position: string }[]} */ (useQuery('panel.categories').result.value ?? []);
  if (!ready) return null;
  const chosen = new Set(/** @type {string[]} */ (pref('privacy.privateCategories') ?? []));
  const byPlace = (/** @type {{ position: string, name: string }} */ a, /** @type {{ position: string, name: string }} */ b) => (a.position || a.name).localeCompare(b.position || b.name) || a.name.localeCompare(b.name);
  const tops = cats.filter((c) => !c.parentKey).sort(byPlace);
  const under = (/** @type {string} */ k) => cats.filter((c) => c.parentKey === k).sort(byPlace);
  const toggle = (/** @type {string} */ key, /** @type {boolean} */ on) => {
    const next = new Set(chosen);
    if (on) next.add(key); else next.delete(key);
    setPref('privacy.privateCategories', [...next]);
  };
  const box = (/** @type {{ key: string, name: string }} */ c, /** @type {boolean} */ inherited) => (
    <label class="fr-check" key={c.key}>
      <input type="checkbox" checked={chosen.has(c.key) || inherited} disabled={inherited} onChange={(e) => toggle(c.key, /** @type {HTMLInputElement} */ (e.currentTarget).checked)} />
      <span>{c.name}</span>
    </label>
  );
  return (
    <section class="fr-setcard" aria-labelledby="group-private">
      <h2 class="fr-setcard__title" id="group-private">{t('frame.setting.private.title')}</h2>
      <p class="fr-setrow__help">{t('frame.setting.private.help')}</p>
      {tops.length ? (
        <fieldset class="fr-private">
          <legend class="sy-visually-hidden">{t('frame.setting.private.title')}</legend>
          {tops.map((c) => (
            <div key={c.key} class="fr-private__group">
              {box(c, false)}
              {under(c.key).length > 0 && <div class="fr-private__under">{under(c.key).map((u) => box(u, chosen.has(c.key)))}</div>}
            </div>
          ))}
        </fieldset>
      ) : <p class="fr-setrow__help">{t('frame.setting.private.none')}</p>}
      {chosen.size > 0 && <p class="fr-setrow__help" role="status">{t('frame.setting.private.on', { n: chosen.size })}</p>}
    </section>
  );
}
