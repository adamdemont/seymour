// Settings, Sections: Sections you use (the module manager, decided November 29). Each
// section that can be switched off, with what else changes when it is. Off is synced, so a
// section stays off on every device; what's in it is kept (app/sections-on.js).

import { t } from '@core/catalog.js';
import { pref } from './prefs.js';
import { SWITCHABLE } from './sections.js';
import { switchOff, isOn } from './sections-on.js';
import { useWords } from './words.js';

export function SectionsOnOff() {
  const ready = useWords('settings');
  if (!ready) return null;
  pref('sections.off'); pref('sections.on'); // read, so this redraws when either changes
  return (
    <section class="fr-setcard" aria-labelledby="group-sections-on">
      <h2 class="fr-setcard__title" id="group-sections-on">{t('frame.setting.sectionsOn.title')}</h2>
      <p class="fr-setrow__help">{t('frame.setting.sectionsOn.help')}</p>
      <fieldset class="fr-private">
        <legend class="sy-visually-hidden">{t('frame.setting.sectionsOn.title')}</legend>
        {SWITCHABLE.map((id) => (
          <div key={id} class="fr-sections-on">
            <label class="fr-check">
              <input type="checkbox" checked={isOn(id)} aria-describedby={`sections-on-${id}`}
                onChange={(e) => switchOff(id, /** @type {HTMLInputElement} */ (e.currentTarget).checked)} />
              <span>{t(`frame.section.${id}`)}</span>
            </label>
            <p class="fr-setrow__help fr-sections-on__also" id={`sections-on-${id}`}>{t(`frame.off.also.${id}`)}</p>
          </div>
        ))}
      </fieldset>
    </section>
  );
}
