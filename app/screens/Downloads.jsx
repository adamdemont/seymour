// Podcasts, Downloads (prototype Podcasts, Downloads; December 16): the episodes whose audio this
// device keeps, and those on their way, newest first. A favorite episode's audio is kept when
// Settings says so (app/offline.js); the copy stays on this device only and is never synced.

import { addOpen } from '../add-open.js';
import { t, getFormatLocale } from '@core/catalog.js';
import { useQuery } from '../library.js';
import { href } from '../router.js';
import { pref, setPref } from '../prefs.js';
import { ScreenHead, Empty } from '../ui.jsx';
import { Icon } from '../Icon.jsx';
import { say } from '../toast.jsx';

/** Megabytes, one decimal under ten. @param {number} bytes */
const mb = (bytes) => { const n = bytes / 1_048_576; return n >= 10 ? String(Math.round(n)) : n.toFixed(1); };

export function DownloadsScreen() {
  const rows = /** @type {any[] | undefined} */ (useQuery('podcasts.downloads').result.value);
  if (!rows) return <div class="fr-screen" />;
  const on = pref('saved.keepEpisodes') !== false;
  const done = rows.filter((r) => r.status === 'Done');
  const bytes = done.reduce((s, r) => s + (r.bytes ?? 0), 0);
  const locale = getFormatLocale();
  return (
    <div class="fr-screen fr-downloads">
      <ScreenHead title={t('frame.section.podcasts')} sub={t('frame.downloads.sub')} add={{ label: t('frame.podcasts.addOne'), onClick: () => { addOpen.value = { section: 'podcasts' }; } }} />
      {!on && (
        <p class="fr-setcard fr-toolbar">
          <span>{t('frame.downloads.off')}</span>
          <button type="button" class="fr-btn fr-btn--primary" onClick={() => { setPref('saved.keepEpisodes', true); say(t('frame.downloads.turnedOn')); }}>{t('frame.downloads.turnOn')}</button>
        </p>
      )}
      {!rows.length ? <Empty title={t('frame.downloads.empty.title')} text={t('frame.downloads.empty.text')} /> : (
        <>
          {done.length > 0 && <p class="fr-hint">{t('frame.downloads.total', { n: done.length, size: t('frame.downloads.size', { n: mb(bytes) }) })}</p>}
          <ul class="fr-resume__list fr-records__summary" aria-label={t('frame.hub.downloads')}>
            {rows.map((r) => (
              <li key={r.key} class={`fr-resume__row fr-recalls__card fr-records__card ${r.status === 'Failed' ? 'fr-records__card--warn' : ''}`}>
                <div class="fr-recalls__main">
                  <div class="fr-resume__name fr-records__name">{r.title}
                    <span class={`fr-badge fr-recalls__badge fr-records__badge--${r.status === 'Done' ? 'ok' : r.status === 'Failed' ? 'warn' : 'plain'}`}>{t(`frame.downloads.status.${['Done', 'Queued', 'Downloading', 'Paused', 'Failed'].includes(r.status) ? r.status : 'Queued'}`)}</span>
                  </div>
                  <div class="fr-resume__meta">{[
                    r.show, r.bytes ? t('frame.downloads.size', { n: mb(r.bytes) }) : null,
                    r.at ? t('frame.downloads.on', { date: new Date(r.at).toLocaleDateString(locale, { month: 'short', day: 'numeric' }) }) : null,
                  ].filter(Boolean).join(' · ')}</div>
                  <div class="fr-resume__actions">
                    <a class="fr-btn" href={href(`/podcasts/item/${encodeURIComponent(r.key)}`)}><Icon name="play" />{t('frame.downloads.play')}</a>
                  </div>
                </div>
              </li>
            ))}
          </ul>
        </>
      )}
      <p class="fr-hint">{t('frame.downloads.note')}</p>
    </div>
  );
}
