// The requests log in Settings, Privacy (0.18.2; app/requests-log.js): the last 100 requests
// that left this device, newest first: when, what for, by way of the relay or straight to
// the site, where, and how it went. Shown while the log is on, or while it holds any.

import { t } from '@core/catalog.js';
import { exact } from '@core/time.js';
import { library, useQuery } from './library.js';
import { pref } from './prefs.js';
import { say } from './toast.jsx';

export function RequestsLog() {
  const rows = /** @type {any[]} */ (useQuery('privacy.requests', {}).result.value ?? []);
  const on = pref('privacy.requestsLog') === true;
  if (!on && !rows.length) return null;
  const clear = async () => { await library.logClearRequests(); say(t('frame.requests.cleared')); };
  const how = (/** @type {any} */ r) => (r.failure ? t('frame.requests.failed', { why: r.failure }) : r.status != null ? String(r.status) : '');
  return (
    <section class="fr-setcard" aria-labelledby="group-requests">
      <h2 class="fr-setcard__title" id="group-requests">{t('frame.requests.title')}</h2>
      <p class="fr-setrow__help">{rows.length ? t('frame.requests.lead', { n: rows.length }) : t('frame.requests.none')}</p>
      {Boolean(rows.length) && (
        <>
          <div class="fr-tablewrap">
            <table class="fr-table fr-requests">
              <caption class="sy-visually-hidden">{t('frame.requests.title')}</caption>
              <thead>
                <tr>
                  <th scope="col">{t('frame.requests.col.when')}</th>
                  <th scope="col">{t('frame.requests.col.what')}</th>
                  <th scope="col">{t('frame.requests.col.where')}</th>
                  <th scope="col">{t('frame.requests.col.how')}</th>
                  <th scope="col" class="fr-num">{t('frame.requests.col.ms')}</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id}>
                    <td class="fr-muted"><time dateTime={new Date(r.at).toISOString()}>{exact(r.at)}</time></td>
                    <td>{t(`frame.requests.purpose.${r.purpose}`)}<span class="fr-hint">{t(`frame.requests.via.${r.via}`)}</span></td>
                    <th scope="row" class="fr-requests__where">{r.host}<span class="fr-muted">{r.path ?? ''}</span></th>
                    <td class={r.failure || r.status >= 400 ? 'fr-warn-text' : 'fr-muted'}>{how(r)}</td>
                    <td class="fr-num fr-muted">{r.ms}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div class="fr-toolbar"><button type="button" class="fr-btn fr-btn--quiet" onClick={clear}>{t('frame.requests.clear')}</button></div>
        </>
      )}
    </section>
  );
}
