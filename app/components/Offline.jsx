// Offline in lists and the reader (0.3.2, 0.3.5): the badge on every item kept offline,
// with a download's progress while it saves; the reader's Keep offline button and the
// line under its title that says what's kept, saving, waiting or wrong; and the host
// for the Download and not-enough-space dialogs, whose code loads when one first opens.

import { useEffect, useState } from 'preact/hooks';
import { t } from '@core/catalog.js';
import { offlineState, percentOf, progress, kept, keepWithRoom, removeCopies, retryCopies, savedImages, downloadDialog, spaceQuestion, size } from '@core/offline.js';
import { Icon } from './Icon.jsx';

/** The badge after an item's title: kept offline, or how far its saving has got. @param {{ itemKey: string }} props */
export function OfflineBadge({ itemKey }) {
  void kept.value; void progress.value;
  const state = offlineState(itemKey);
  if (!state) return null;
  const percent = percentOf(itemKey);
  if (state === 'saving') {
    return <span class="caption muted sy-num offline__badge offline__badge--saving" title={t('offline.saving')}>{percent == null ? t('offline.queued') : t('offline.percent', { n: percent })}</span>;
  }
  const label = state === 'failed' ? t('offline.failed') : t('offline.kept');
  return <span class={`offline__badge offline__badge--${state}`} role="img" aria-label={label} title={label}><Icon name={state === 'failed' ? 'warn' : 'offline'} /></span>;
}

/** The reader's Keep offline button: keeps, or removes just the copy. @param {{ item: any }} props */
export function KeepButton({ item }) {
  void kept.value;
  const state = offlineState(item.key);
  const on = state != null;
  const label = on ? t('offline.removeCopy') : t('offline.keep');
  return (
    <button class="sy-btn sy-btn--quiet sy-btn--icon" type="button" aria-pressed={on ? 'true' : 'false'} aria-label={label} title={label}
      onClick={() => (on ? removeCopies([item.key]) : keepWithRoom(item))}><Icon name="offline" /></button>
  );
}

/**
 * What's kept of the item, under the reader's title: its size once saved, the progress
 * while it saves, Waiting for Wi-Fi, Not enough space or what went wrong, with Try again.
 * @param {{ rows: any[], itemKey: string }} props offline.forItem
 */
export function OfflineStatus({ rows, itemKey }) {
  void progress.value;
  const copies = rows.filter((r) => r.reason !== 'Cache' && !r.trashedAt);
  if (!copies.length) return null;
  const p = progress.value.get(itemKey);
  const failed = copies.filter((r) => r.status === 'Failed');
  const waiting = copies.filter((r) => r.status !== 'Done' && r.status !== 'Failed');
  const bytes = copies.reduce((n, r) => n + (r.bytes ?? 0), 0);
  let text;
  if (p) text = p.total ? t('offline.progress', { have: size(p.have), total: size(p.total), n: percentOf(itemKey) ?? 0 }) : t('offline.progressSoFar', { have: size(p.have) });
  else if (failed.some((r) => r.error === 'no-space')) text = t('offline.noSpace');
  else if (failed.some((r) => r.error === 'cleared')) text = t('offline.cleared');
  else if (failed.length) text = t('offline.couldNot', { reason: failed[0].error ?? '' });
  else if (waiting.some((r) => r.error === 'wifi')) text = t('offline.waitingWifi');
  else if (waiting.some((r) => r.status === 'Paused')) text = t('offline.paused');
  else if (waiting.length) text = t('offline.queuedLong');
  else text = t('offline.keptSize', { size: size(bytes) });
  return (
    <div class="offline__status meta" role="status">
      <Icon name={failed.length ? 'warn' : 'offline'} />
      <span>{text}</span>
      {p?.total ? <progress class="offline__progress" max={p.total} value={p.have} aria-label={t('offline.saving')} /> : null}
      {failed.length > 0 && failed.some((r) => r.error === 'no-space') && <a class="sy-btn sy-btn--quiet label" href="/settings/storage">{t('offline.freeUp')}</a>}
      {failed.length > 0 && <button class="sy-btn sy-btn--quiet label" type="button" onClick={() => retryCopies(failed.map((r) => r.id))}>{t('offline.tryAgain')}</button>}
    </div>
  );
}

/**
 * An item's saved images as addresses to show them from, while it's open; they're let go
 * when it closes.
 * @param {any[]} rows offline.forItem
 */
export function useSavedImages(rows) {
  const copy = rows.find((r) => r.kind === 'Images' && r.status === 'Done' && !r.trashedAt);
  const id = copy ? `${copy.id}:${copy.completedAt}` : '';
  const [map, setMap] = useState(/** @type {Map<string, string>} */ (new Map()));
  useEffect(() => {
    let alive = true;
    /** @type {Map<string, string>} */ let made = new Map();
    if (id) savedImages(rows).then((m) => { made = m; if (alive) setMap(m); else for (const u of m.values()) URL.revokeObjectURL(u); });
    else setMap(new Map());
    return () => { alive = false; for (const u of made.values()) URL.revokeObjectURL(u); };
  }, [id]);
  return map;
}

/** The Download and not-enough-space dialogs, loaded the first time either opens. */
export function OfflineDialogs() {
  const open = downloadDialog.value || spaceQuestion.value;
  const [Parts, setParts] = useState(/** @type {any} */ (null));
  useEffect(() => { if (open && !Parts) import('./Download.jsx').then((m) => setParts(() => m)); }, [!!open]);
  if (!open || !Parts) return null;
  return (
    <>
      {downloadDialog.value && <Parts.DownloadDialog key={downloadDialog.value.key} ask={downloadDialog.value} />}
      {spaceQuestion.value && <Parts.SpaceDialog q={spaceQuestion.value} />}
    </>
  );
}
