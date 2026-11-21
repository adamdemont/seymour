// Needs attention (/needs-attention; prototype round 1): each source that can't be read,
// was paused by its service or moved, with what to do about it; snooze one for a week.
// Sync's problems come first, each with its fix (R14 step 5: Reconnect for an expired
// sign-in, the passphrase, Sync now after a day without syncing...), then the reminder to
// make a backup for a library only this device has. Seymour's other warnings (quotas,
// storage) join as their parts are built.

import { t } from '@core/catalog.js';
import { exact } from '@core/time.js';
import { useAttention, snooze } from '../attention.js';
import { href, navigate } from '../router.js';
import { useSync, placeName, signInTo, syncNow } from '../sync.js';
import { say } from '../toast.jsx';
import { ScreenHead, Empty } from '../ui.jsx';
import { Icon } from '../Icon.jsx';
import * as store from '@db/v2/store.js';
import { library } from '../library.js';
import { whenWords } from '../events.js';
import { eventPath } from './Events.jsx';
import { ClashRow } from '../Clashes.jsx';

/** What the problem is, in words. @param {any} r */
function described(r) {
  switch (r.health) {
    case 'Broken': return { title: t('frame.attention.broken', { name: r.name }), text: t('frame.attention.brokenText') };
    case 'Moved': return { title: t('frame.attention.moved', { name: r.name }), text: t('frame.attention.movedText') };
    default: return { title: t('frame.attention.service', { name: r.name }), text: t('frame.attention.serviceText') };
  }
}

/** What changed about an event you're going to. @param {any} e */
function eventChange(e) {
  if (e.status === 'Canceled') return t('frame.attention.eventCanceled', { title: e.title });
  if (e.status === 'Moved online') return t('frame.attention.eventOnline', { title: e.title });
  return t('frame.attention.eventMoved', { title: e.title, when: whenWords(e) });
}

/** What fixes a sync problem: a button's words and what it does. @param {string} code @param {string} provider */
function syncFix(code, provider) {
  const settings = () => navigate('/settings/sync');
  switch (code) {
    case 'sync.signed-out': return { label: t('frame.attention.sync.reconnect'), go: () => signInTo(provider).catch(() => say(t('frame.sync.error.notReady', { place: placeName(provider) }))) };
    case 'sync.unreachable': return { label: t('frame.sync.now'), go: async () => { const r = await syncNow(); say(r?.error ? t('frame.attention.sync.stillNot', { place: placeName(provider) }) : t('frame.sync.synced')); } };
    case 'sync.locked': return { label: t('frame.attention.sync.passphrase'), go: settings };
    case 'sync.newer-version': return { label: t('frame.attention.sync.update'), go: () => location.reload() };
    default: return { label: t('frame.attention.sync.settings'), go: settings };
  }
}

export function NeedsAttentionScreen() {
  const { open, snoozed, events, sync, backupDue, lastBackup, clashes, count } = useAttention();
  const s = useSync();
  const provider = s.folder?.provider ?? '';
  return (
    <div class="fr-screen">
      <ScreenHead title={t('frame.screen.needsAttention')} sub={count ? t('frame.attention.sub', { n: count }) : t('frame.attention.subNone')} />
      {clashes.length > 0 && (
        <section aria-labelledby="fr-clashes">
          <h2 class="fr-label" id="fr-clashes">{t('frame.clash.group')}</h2>
          <ul class="fr-rows">
            {clashes.map((c) => <ClashRow key={c.key} c={c} />)}
          </ul>
          <p class="fr-clash__why">{t('frame.clash.why')}</p>
        </section>
      )}
      {Boolean(sync.length || backupDue) && (
        <ul class="fr-rows" aria-label={t('frame.attention.syncGroup')}>
          {sync.map((p) => {
            const fix = syncFix(p.code, provider);
            const words = { place: placeName(p.params.provider || provider || 'folder'), device: p.params.device ?? '', waiting: Number(p.params.waiting) || 0 };
            return (
              <li key={p.id} class="fr-rows__row">
                <span class="fr-rows__mark fr-rows__mark--warn" aria-hidden="true"><Icon name="warn" /></span>
                <div class="fr-rows__body">
                  <p class="fr-rows__title">{t(`frame.attention.${p.code}`, words)}</p>
                  <p class="fr-rows__meta">{t(`frame.attention.${p.code}.text`, words)}</p>
                </div>
                <button type="button" class="fr-btn" onClick={fix.go}>{fix.label}</button>
              </li>
            );
          })}
          {backupDue && (
            <li class="fr-rows__row">
              <span class="fr-rows__mark fr-rows__mark--warn" aria-hidden="true"><Icon name="saved" /></span>
              <div class="fr-rows__body">
                <p class="fr-rows__title">{t(lastBackup ? 'frame.attention.backup' : 'frame.attention.backupNever')}</p>
                <p class="fr-rows__meta">{t('frame.attention.backupText')}</p>
              </div>
              <a class="fr-btn" href={href('/settings/io')}>{t('frame.backup.now')}</a>
              <button type="button" class="fr-btn fr-btn--quiet" onClick={() => snooze('backup')}>{t('frame.attention.snooze')}</button>
            </li>
          )}
        </ul>
      )}
      {events.length > 0 && (
        <ul class="fr-rows" aria-label={t('frame.attention.events')}>
          {events.map((e) => (
            <li key={e.key} class="fr-rows__row">
              <span class="fr-rows__mark fr-rows__mark--warn" aria-hidden="true"><Icon name="events" /></span>
              <div class="fr-rows__body">
                <p class="fr-rows__title">{eventChange(e)}</p>
                <p class="fr-rows__meta">{t('frame.attention.eventText')}</p>
              </div>
              <a class="fr-btn" href={href(eventPath(e.key, e.startsAt))}>{t('frame.attention.open')}</a>
              <button type="button" class="fr-btn fr-btn--quiet" onClick={() => library.change(store.markRead(e.key, Date.now()))}>{t('frame.attention.seen')}</button>
            </li>
          ))}
        </ul>
      )}
      {open.length > 0 && (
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
      )}
      {!open.length && !events.length && !sync.length && !backupDue && !clashes.length && <Empty title={t('frame.attention.none')} text={t('frame.attention.noneText')} />}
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
