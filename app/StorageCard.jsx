// Settings, Storage (Quality step 2): how much room Seymour has on this device and what
// uses it. The browser decides the room (and may clear it when the device runs low,
// unless it's asked to keep it); the library file's parts, each section's items, and what
// favorites keep for offline come from the library. Fetched transcripts and the whole text
// of articles you've read can be let go here (12.10); Storage's settings follow the card.

import { useEffect, useState } from 'preact/hooks';
import { pref } from './prefs.js';
import { say } from './toast.jsx';
import { t } from '@core/catalog.js';
import { library as lib, useQuery } from './library.js';
import { checkStorage, warnAt } from './app-shell.js';
import { sizeWords } from './sizes.js';

const PARTS = ['text', 'search', 'lists', 'titles', 'sync'];
/** Kinds of download, as OfflineCopies names them. */
const KINDS = ['Audio', 'Images', 'Text'];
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
  const kinds = /** @type {{ kind: string, n: number, bytes: number }[]} */ (useQuery('offline.byKind').result.value ?? []);
  const fetched = /** @type {{ transcripts: number, transcriptBytes: number, articles: number, articleBytes: number } | null} */ (useQuery('storage.fetched').result.value ?? null);
  const [clearing, setClearing] = useState(/** @type {string | null} */ (null));
  /** @param {'transcripts' | 'wholeText'} what */
  const clear = async (what) => {
    setClearing(what);
    try {
      const r = /** @type {any} */ (await lib.clearFetched({ [what]: true }));
      say(t('frame.storage.cleared', { size: partSize(Number(r?.bytes) || 0) }));
      setEstimate(await checkStorage());
    } catch { say(t('frame.storage.clearFailed')); } finally { setClearing(null); }
  };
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
  const full = share >= warnAt(pref('storage.warnAt'));
  const library = parts.reduce((n, p) => n + p.bytes, 0);
  return (
    <section class="fr-setcard fr-storage" aria-labelledby="group-storage-device">
      <h2 class="fr-setcard__title" id="group-storage-device">{t('frame.storage.thisDevice')}</h2>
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
      {kinds.some((k) => k.n > 0) && (
        <>
          <h3 class="fr-setcard__sub">{t('frame.storage.kinds')}</h3>
          <ul class="fr-rows fr-storage__kinds">
            {KINDS.map((id) => kinds.find((k) => k.kind === id)).filter((k) => k && k.n > 0).map((k) => (
              <li key={k?.kind} class="fr-rows__row"><span>{t(`frame.storage.kind.${k?.kind}`, { n: k?.n ?? 0 })}</span><span class="fr-muted">{partSize(k?.bytes ?? 0)}</span></li>
            ))}
          </ul>
        </>
      )}
      <h3 class="fr-setcard__sub">{t('frame.storage.fetched')}</h3>
      {(/** @type {const} */ ([['transcripts', 'transcripts', 'transcriptBytes'], ['wholeText', 'articles', 'articleBytes']])).map(([what, n, bytes]) => (
        <div key={what} class="fr-setrow">
          <div class="fr-setrow__text">
            <span class="fr-setrow__label">{t(`frame.storage.${what}`)}</span>
            <p class="fr-setrow__help">{fetched?.[n] ? t(`frame.storage.${what}.some`, { n: fetched[n], size: partSize(fetched[bytes]) }) : t(`frame.storage.${what}.none`)}</p>
          </div>
          {fetched?.[n] ? <button type="button" class="fr-btn" disabled={clearing != null} onClick={() => clear(what)}>{t(`frame.storage.${what}.clear`)}</button> : null}
        </div>
      ))}
      <p class="fr-setrow__help">{t('frame.storage.how')}</p>
    </section>
  );
}
