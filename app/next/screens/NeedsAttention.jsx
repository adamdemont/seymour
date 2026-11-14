// Needs attention (/needs-attention; prototype round 1): each source that can't be read,
// was paused by its service or moved, with what to do about it; snooze one for a week.
// Seymour's own warnings (expired connections, quotas, sync, storage) join as their parts
// are built.

import { t } from '@core/catalog.js';
import { exact } from '@core/time.js';
import { useAttention, snooze } from '../attention.js';
import { href } from '../router.js';
import { ScreenHead, Empty } from '../ui.jsx';
import { Icon } from '../Icon.jsx';

/** What the problem is, in words. @param {any} r */
function described(r) {
  switch (r.health) {
    case 'Broken': return { title: t('frame.attention.broken', { name: r.name }), text: t('frame.attention.brokenText') };
    case 'Moved': return { title: t('frame.attention.moved', { name: r.name }), text: t('frame.attention.movedText') };
    default: return { title: t('frame.attention.service', { name: r.name }), text: t('frame.attention.serviceText') };
  }
}

export function NeedsAttentionScreen() {
  const { open, snoozed } = useAttention();
  return (
    <div class="fr-screen">
      <ScreenHead title={t('frame.screen.needsAttention')} sub={open.length ? t('frame.attention.sub', { n: open.length }) : t('frame.attention.subNone')} />
      {open.length ? (
        <ul class="fr-rows">
          {open.map((r) => {
            const d = described(r);
            return (
              <li key={r.key} class="fr-rows__row">
                <span class="fr-rows__mark fr-rows__mark--warn" aria-hidden="true"><Icon name="warn" /></span>
                <div class="fr-rows__body">
                  <p class="fr-rows__title">{d.title}</p>
                  <p class="fr-rows__meta">{d.text}</p>
                </div>
                <a class="fr-btn" href={href(`/${r.section}/source/${encodeURIComponent(r.key)}`)}>{t('frame.attention.open')}</a>
                <button type="button" class="fr-btn fr-btn--quiet" onClick={() => snooze(r.key)}>{t('frame.attention.snooze')}</button>
              </li>
            );
          })}
        </ul>
      ) : (
        <Empty title={t('frame.attention.none')} text={t('frame.attention.noneText')} />
      )}
      {snoozed.length > 0 && (
        <section aria-labelledby="fr-snoozed">
          <h2 class="fr-label" id="fr-snoozed">{t('frame.attention.snoozed')}</h2>
          <ul class="fr-rows">
            {snoozed.map((s) => (
              <li key={s.key} class="fr-rows__row">
                <div class="fr-rows__body">
                  <p class="fr-rows__title">{s.name}</p>
                  <p class="fr-rows__meta">{t('frame.attention.back', { when: exact(s.until) })}</p>
                </div>
                <button type="button" class="fr-btn fr-btn--quiet" onClick={() => snooze(s.key, false)}>{t('frame.attention.unsnooze')}</button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
