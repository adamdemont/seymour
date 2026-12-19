// The Trash (/trash; prototype round 1, 0.9.2): what you deleted, newest first, with what
// went along with it; Restore, Delete now, and Empty Trash, which ask once more. It empties
// itself after the days you choose here, a setting that follows you.

import { t } from '@core/catalog.js';
import { when, exact } from '@core/time.js';
import { useQuery } from '../library.js';
import { loaded, pref, setPref } from '../prefs.js';
import { restoreRow, deleteRow, emptyBefore } from '../trash.js';
import { ScreenHead, Empty, ConfirmButton } from '../ui.jsx';

const DAYS = [7, 30, 90, 0];

/** What a row is and what Restore brings back with it. @param {any} r */
function meta(r) {
  const parts = [t(`frame.trash.kind.${r.kind}`)];
  if (r.section) parts.push(t(`frame.section.${r.section}`));
  if (r.alongside) {
    const n = r.alongside;
    parts.push(r.kind === 'Feeds' ? t('frame.trash.withItems', { n }) : r.kind === 'Projects' ? t('frame.trash.withTasks', { n }) : t('frame.trash.withSubs', { n }));
  }
  return parts.join(' · ');
}

export function TrashScreen() {
  const rows = /** @type {any[]} */ (useQuery('frame.trash').result.value ?? []);
  const days = Number(pref('trash.emptyAfterDays'));
  if (!loaded.value) return <div class="fr-screen" aria-busy="true" />; // the setting read first, never its default shown
  return (
    <div class="fr-screen">
      <ScreenHead title={t('frame.screen.trash')}
        sub={[rows.length ? t('frame.trash.count', { n: rows.length }) : '', days ? t('frame.trash.after', { n: days }) : t('frame.trash.never')].filter(Boolean).join(' · ')}
        actions={(
          <>
            <select class="fr-select" value={String(days)} aria-label={t('frame.trash.emptyAfter')} onChange={(e) => setPref('trash.emptyAfterDays', Number(/** @type {HTMLSelectElement} */ (e.currentTarget).value))}>
              {DAYS.map((d) => <option key={d} value={String(d)}>{d ? t('frame.trash.afterOption', { n: d }) : t('frame.trash.neverOption')}</option>)}
            </select>
            {/* Empty, there's nothing to empty, and the empty state says what the Trash is for. */}
            {rows.length > 0 && <ConfirmButton label={t('frame.trash.empty')} confirm={t('frame.trash.emptyConfirm')} onConfirm={() => emptyBefore()} />}
          </>
        )} />
      {rows.length > 0 && <p class="fr-hint">{t('frame.trash.explain')}</p>}
      {rows.length ? (
        <ul class="fr-rows">
          {rows.map((r) => (
            <li key={`${r.kind}:${r.key}`} class="fr-rows__row">
              <div class="fr-rows__body">
                <p class="fr-rows__title">{r.name || t('frame.trash.untitled')}</p>
                <p class="fr-rows__meta">{meta(r)} · <time dateTime={new Date(r.trashedAt).toISOString()} title={exact(r.trashedAt)}>{t('frame.trash.when', { when: when(r.trashedAt) })}</time></p>
              </div>
              <button type="button" class="fr-btn" onClick={() => restoreRow(r.kind, r.key)}>{t('frame.trash.restore')}</button>
              <ConfirmButton class="fr-btn--quiet" label={t('frame.trash.deleteNow')} confirm={t('frame.trash.deleteConfirm')} onConfirm={() => deleteRow(r.kind, r.key)} />
            </li>
          ))}
        </ul>
      ) : (
        <Empty title={t('frame.trash.none')} text={t('frame.trash.noneText')} />
      )}
    </div>
  );
}
