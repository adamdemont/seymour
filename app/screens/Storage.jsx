// Settings → Storage (0.3.7): what Seymour holds on this device and the space left,
// then the storage settings; Clean up now runs the daily housekeeping at once.

import { useEffect, useState } from 'preact/hooks';
import { t, num } from '@core/catalog.js';
import { useQuery } from '@core/use-query.js';
import { runHousekeeping } from '@core/housekeeping.js';
import { notify } from '@core/notices.js';
import { formatSize } from '../../db/log-catalog.js';
import { Icon } from '../components/Icon.jsx';

export function StoragePanel() {
  const counts = useQuery('storage.counts');
  const c = /** @type {any} */ (counts.result.value ?? {});
  const [estimate, setEstimate] = useState(/** @type {{ usage: number, quota: number, persisted: boolean } | null} */ (null));
  useEffect(() => {
    (async () => {
      try {
        const e = await navigator.storage?.estimate?.();
        const persisted = await navigator.storage?.persisted?.();
        if (e) setEstimate({ usage: e.usage ?? 0, quota: e.quota ?? 0, persisted: !!persisted });
      } catch { /* no estimate on this browser */ }
    })();
  }, []);
  const free = estimate ? estimate.quota - estimate.usage : 0;
  const level = !estimate ? 'unknown' : free < 1024 ** 3 ? 'low' : free < 5 * 1024 ** 3 ? 'gettingLow' : 'plenty';
  const share = estimate && estimate.quota ? Math.min(100, Math.round((estimate.usage / estimate.quota) * 100)) : 0;
  async function protect() {
    try { const ok = await navigator.storage?.persist?.(); notify(t(`storage.${ok ? 'protected' : 'notProtected'}`), { kind: ok ? 'ok' : 'warn' }); setEstimate(estimate ? { ...estimate, persisted: !!ok } : estimate); } catch { notify(t('storage.notProtected'), { kind: 'warn' }); }
  }
  return (
    <section class="storage" aria-labelledby="storage-title">
      <h2 class="section-title" id="storage-title">{t('storage.title')}</h2>
      <div class="sy-panel storage__meter">
        <div class="storage__bar" role="meter" aria-valuemin={0} aria-valuemax={100} aria-valuenow={share} aria-label={t('storage.meterLabel')}><span style={`width:${share}%`} /></div>
        <p class="body">{estimate ? t(`storage.level.${level}`, { used: formatSize(estimate.usage), free: formatSize(free) }) : t('storage.level.unknown')}</p>
        <p class="caption muted">{t('storage.library', { size: c.bytes ? formatSize(c.bytes) : '…', items: num(c.items ?? 0), trashed: num(c.trashed ?? 0), logs: num((c.logs ?? 0) + (c.requests ?? 0)) })}</p>
        <div class="add__actions">
          <button class="sy-btn label" type="button" onClick={async () => { const r = await runHousekeeping(); notify(t('storage.cleaned', { items: r.cleaned, trash: r.emptied }), { kind: 'ok' }); }}><Icon name="refresh" />{t('storage.cleanNow')}</button>
          {estimate && !estimate.persisted && <button class="sy-btn label" type="button" onClick={protect}>{t('storage.protect')}</button>}
          {estimate?.persisted && <span class="caption muted">{t('storage.isProtected')}</span>}
        </div>
      </div>
    </section>
  );
}
