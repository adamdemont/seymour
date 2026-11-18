// Settings, Storage (Quality step 2): how much room Seymour has on this device and what
// uses it. The browser decides the room (and may clear it when the device runs low,
// unless it's asked to keep it); the library file's parts, each section's items, and what
// favorites keep for offline come from the library.

import { useEffect, useState } from 'preact/hooks';
import { t } from '@core/catalog.js';
import { useQuery } from './library.js';
import { checkStorage, STORAGE_WARN } from './app-shell.js';
import { sizeWords } from './sizes.js';

const PARTS = ['text', 'search', 'lists', 'tmdb', 'sync'];
const MB = 1_048_576;
/** A part's size; a small one as less than a megabyte. @param {number} bytes */
function partSize(bytes) {
  return MB > bytes ? t('frame.storage.under') : sizeWords(bytes);
}

export function StorageCard() {
  const [estimate, setEstimate] = useState(/** @type {StorageEstimate | null} */ (null));
  const [kept, setKept] = useState(/** @type {boolean | null} */ (null));
  const parts = /** @type {{ part: string, bytes: number }[]} */ (useQuery('storage.parts').result.value ?? []);
  const sections = /** @type {{ section: string, items: number }[]} */ (useQuery('storage.sections').result.value ?? []);
  const offline = /** @type {{ section: string, n: number, bytes: number }[]} */ (useQuery('offline.summary').result.value ?? []);
  useEffect(() => {
    checkStorage().then(setEstimate);
    navigator.storage?.persisted?.().then(setKept).catch(() => setKept(null));
  }, []);
  const keep = async () => {
    const ok = await navigator.storage?.persist?.().catch(() => false);
    setKept(Boolean(ok));
  };
  const used = estimate?.usage ?? 0;
  const quota = estimate?.quota ?? 0;
  const share = quota ? used / quota : 0;
  const full = share >= STORAGE_WARN;
  const library = parts.reduce((n, p) => n + p.bytes, 0);
  return (
    <section class="fr-setcard fr-storage" aria-labelledby="group-storage">
      <h2 class="fr-setcard__title" id="group-storage">{t('frame.settings.group.storage')}</h2>
      {quota > 0 && (
        <>
          <p class="fr-setrow__help">{t('frame.storage.used', { used: sizeWords(used), quota: sizeWords(quota) })}</p>
          <div class={`fr-storage__bar ${full ? 'is-full' : ''}`} role="meter" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(share * 100)}
            aria-label={t('frame.storage.meter')}><span style={{ width: `${Math.min(100, Math.max(1, share * 100))}%` }} /></div>
          {full && <p class="fr-error" role="alert">{t('frame.storage.nearlyFull')}</p>}
        </>
      )}
      <div class="fr-setrow">
        <div class="fr-setrow__text">
          <span class="fr-setrow__label">{t('frame.storage.keepLabel')}</span>
          <p class="fr-setrow__help">{kept ? t('frame.storage.kept') : t('frame.storage.notKept')}</p>
        </div>
        {kept === false && <button type="button" class="fr-btn" onClick={keep}>{t('frame.storage.keep')}</button>}
      </div>
      {library > 0 && (
        <>
          <h3 class="fr-setcard__sub">{t('frame.storage.library', { size: sizeWords(library) })}</h3>
          <ul class="fr-rows">
            {PARTS.map((id) => parts.find((p) => p.part === id)).filter(Boolean).map((p) => (
              <li key={p?.part} class="fr-rows__row"><span>{t(`frame.storage.part.${p?.part}`)}</span><span class="fr-muted">{partSize(p?.bytes ?? 0)}</span></li>
            ))}
          </ul>
        </>
      )}
      {sections.some((x) => x.items > 0) && (
        <>
          <h3 class="fr-setcard__sub">{t('frame.storage.sections')}</h3>
          <ul class="fr-rows">
            {sections.filter((x) => x.items > 0).map((x) => {
              const k = offline.find((o) => o.section === x.section);
              return (
                <li key={x.section} class="fr-rows__row">
                  <span>{t(`frame.section.${x.section}`)}</span>
                  <span class="fr-muted">{[t('frame.storage.items', { n: x.items }), k?.bytes ? t('frame.storage.offline', { size: partSize(k.bytes) }) : ''].filter(Boolean).join(' · ')}</span>
                </li>
              );
            })}
          </ul>
        </>
      )}
      <p class="fr-setrow__help">{t('frame.storage.how')}</p>
    </section>
  );
}
