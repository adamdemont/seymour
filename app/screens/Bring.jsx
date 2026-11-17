// Bring your stuff (/bring; screens.md 12.20; prototype round 1): Seymour starts empty on
// purpose. An OPML file from a reader or a podcast app brings its sources in, each into its
// section and folders into categories (db/v2/opml.js); a calendar link opens Add in Events;
// movie and show history (Letterboxd, IMDb, Trakt) opens Add's Movie or show.
// The other cards (YouTube Takeout, social follows, a task app, bookmarks) come with the
// slices that read them, and say so.

import { useState } from 'preact/hooks';
import { t } from '@core/catalog.js';
import { importOpml } from '@db/v2/opml.js';
import { library } from '../library.js';
import { checkDue } from '../checker.js';
import { addOpen } from '../Add.jsx';
import { href } from '../router.js';
import { ScreenHead } from '../ui.jsx';

const LATER = ['takeout', 'social', 'tasks', 'bookmarks', 'browser'];
const SECTION = { Articles: 'articles', Events: 'events', Forums: 'forums', Social: 'social', Podcasts: 'podcasts', Videos: 'videos' };

export function BringScreen() {
  const [result, setResult] = useState(/** @type {{ sources: number, bySection: Record<string, number> } | null} */ (null));
  const [error, setError] = useState(false);
  const read = async (/** @type {Event} */ e) => {
    const input = /** @type {HTMLInputElement} */ (e.currentTarget);
    const file = input.files?.[0];
    input.value = '';
    if (!file) return;
    setError(false);
    try {
      const r = await importOpml(await file.text(), Date.now());
      if (!r.sources) { setError(true); return; }
      await library.change(r.changes);
      setResult({ sources: r.sources, bySection: r.bySection });
      checkDue({ all: true });
    } catch { setError(true); }
  };
  const summary = result && Object.entries(result.bySection).map(([s, n]) => t('frame.bring.inSection', { n, section: t(`frame.section.${/** @type {any} */ (SECTION)[s]}`) })).join(', ');
  return (
    <div class="fr-screen">
      <ScreenHead title={t('frame.screen.bring')} sub={t('frame.bring.sub')} />
      <ul class="fr-cards">
        <li class="fr-card">
          <h2 class="fr-card__title">{t('frame.bring.opml')}</h2>
          <p class="fr-card__text">{t('frame.bring.opmlText')}</p>
          <label class="fr-btn fr-btn--primary fr-file">{t('frame.bring.choose')}<input type="file" accept=".opml,.xml,text/x-opml,application/xml,text/xml" onChange={read} /></label>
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
      {error && <p class="fr-error" role="alert">{t('frame.bring.notOpml')}</p>}
      {result && (
        <div class="fr-done" role="status">
          <p class="fr-sheet__lead">{t('frame.bring.done', { n: result.sources })}</p>
          <p class="fr-hint">{summary}</p>
        </div>
      )}
      <div class="fr-toolbar">
        <a class="fr-btn fr-btn--primary" href={href('/home')}>{result ? t('frame.bring.finish') : t('frame.bring.empty')}</a>
      </div>
    </div>
  );
}
