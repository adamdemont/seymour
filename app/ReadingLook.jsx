// The reader's Aa panel (round 9, item 1): the four reading settings, changed in place so
// you see the text change as you choose. The same four are in Settings, Reading
// (app/reading-look.js has how they look).

import { t } from '@core/catalog.js';
import { pref, setPref } from './prefs.js';
import { SIZES, stepSize } from './reading-look.js';

/** A choice of a few, as Settings shows them. @param {{ name: string, setting: string, options: string[], words: string }} props */
function Choice({ name, setting, options, words }) {
  const now = pref(setting);
  return (
    <div class="fr-aa__row">
      <span id={`fr-aa-${name}`}>{t(`frame.reading.${name}`)}</span>
      <div class="fr-seg" role="radiogroup" aria-labelledby={`fr-aa-${name}`}>
        {options.map((o) => (
          <button key={o} type="button" role="radio" aria-checked={now === o} onClick={() => setPref(setting, o)}>{t(`frame.reading.${words}.${o}`)}</button>
        ))}
      </div>
    </div>
  );
}

/** The panel under the reader's bar. */
export function AaPanel() {
  const size = Number(pref('reading.size'));
  return (
    <section class="fr-aa" id="fr-aa" aria-label={t('frame.reading.aa')}>
      <div class="fr-aa__row">
        <span id="fr-aa-size">{t('frame.reading.size')}</span>
        <div class="fr-aa__steps" role="group" aria-labelledby="fr-aa-size">
          {/* The name starts with what the button shows, so speech input can say it (WCAG 2.5.3, Label in Name). */}
          <button type="button" class="fr-iconbtn" aria-label={t('frame.reading.smaller')} title={t('frame.reading.smaller')} disabled={size <= 0} onClick={() => stepSize(-1)}>A−</button>
          <span class="fr-aa__now" aria-live="polite">{t(`frame.reading.sizes.${Math.min(SIZES.length - 1, Math.max(0, size))}`)}</span>
          <button type="button" class="fr-iconbtn" aria-label={t('frame.reading.larger')} title={t('frame.reading.larger')} disabled={size >= SIZES.length - 1} onClick={() => stepSize(1)}>A+</button>
        </div>
      </div>
      <Choice name="width" setting="reading.width" options={['narrow', 'medium', 'wide']} words="widths" />
      <Choice name="font" setting="reading.font" options={['serif', 'sans']} words="fonts" />
      <Choice name="spacing" setting="reading.spacing" options={['normal', 'loose']} words="spacings" />
      <p class="fr-setrow__help">{t('frame.reading.note')}</p>
    </section>
  );
}
