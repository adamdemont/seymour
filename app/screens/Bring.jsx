// Bring your stuff (/bring; screens.md 12.20; prototype round 1, round 7's drop zone):
// Seymour starts empty on purpose. Any export file goes in the drop zone, which works out
// what it is and shows what lands where first (app/ImportSheet.jsx); a calendar link opens
// Add in Events; movie and show history opens Add's Movie or show. YouTube Takeout and
// social follows come with the steps that read them, and say so.

import { t } from '@core/catalog.js';
import { addOpen } from '../add-open.js';
import { href } from '../router.js';
import { ScreenHead } from '../ui.jsx';
import { DropZone } from '../ImportSheet.jsx';

const LATER = ['takeout', 'social'];

export function BringScreen() {
  return (
    <div class="fr-screen">
      <ScreenHead title={t('frame.screen.bring')} sub={t('frame.bring.sub')} />
      <DropZone />
      <ul class="fr-cards">
        <li class="fr-card">
          <h2 class="fr-card__title">{t('frame.bring.starters')}</h2>
          <p class="fr-card__text">{t('frame.bring.startersText')}</p>
          <button type="button" class="fr-btn" onClick={() => { addOpen.value = { mode: 'starters' }; }}>{t('frame.add.starters')}</button>
        </li>
        <li class="fr-card">
          <h2 class="fr-card__title">{t('frame.bring.calendar')}</h2>
          <p class="fr-card__text">{t('frame.bring.calendarText')}</p>
          <button type="button" class="fr-btn" onClick={() => { addOpen.value = { section: 'events' }; }}>{t('frame.bring.paste')}</button>
        </li>
        <li class="fr-card">
          <h2 class="fr-card__title">{t('frame.bring.movies')}</h2>
          <p class="fr-card__text">{t('frame.bring.moviesText')}</p>
          <button type="button" class="fr-btn" onClick={() => { addOpen.value = { section: 'videos', mode: 'movie' }; }}>{t('frame.bring.moviesGo')}</button>
        </li>
        {LATER.map((id) => (
          <li key={id} class="fr-card is-later">
            <h2 class="fr-card__title">{t(`frame.bring.${id}`)}</h2>
            <p class="fr-card__text">{t(`frame.bring.${id}Text`)}</p>
            <p class="fr-card__later">{t('frame.bring.later')}</p>
          </li>
        ))}
      </ul>
      <div class="fr-toolbar">
        <a class="fr-btn fr-btn--primary" href={href('/home')}>{t('frame.bring.finish')}</a>
      </div>
    </div>
  );
}
