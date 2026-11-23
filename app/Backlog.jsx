// A back catalog (November 23, seen in Adam's library: 6,875 unplayed episodes, most of
// them shows' histories): when Podcasts or Videos holds hundreds unplayed past the newest
// few from each show or channel, a note offers to keep the newest few and mark the rest
// played (or watched), with Undo. Begun, favorited and queued ones always stay. Not now
// puts it away until the pile has grown by half again.

import { useEffect, useState } from 'preact/hooks';
import { t } from '@core/catalog.js';
import * as store from '@db/v2/store.js';
import { library, useQuery } from './library.js';
import { pref, setPref } from './prefs.js';
import { say } from './toast.jsx';

const SECTION = /** @type {Record<string, string>} */ ({ podcasts: 'Podcasts', videos: 'Videos' });
const KEEPS = [1, 3, 5, 10];
/** How many past the newest few make a back catalog worth offering to clear. */
export const BACKLOG_AT = 100;

/** @param {{ section: 'podcasts' | 'videos' }} props */
export function BacklogNote({ section }) {
  const [keep, setKeep] = useState(3);
  const [busy, setBusy] = useState(false);
  const keys = /** @type {{ key: string }[]} */ (useQuery('backlog.keys', { section: SECTION[section], keep }).result.value ?? []);
  const ok = Number(/** @type {any} */ (pref('backlog.ok') ?? {})[section]) || 0;
  // The count at three kept, so changing how many to keep doesn't hide the note.
  const [seen, setSeen] = useState(0);
  useEffect(() => { if (keep === 3) setSeen(keys.length); }, [keys.length, keep]);
  if (Math.max(seen, keys.length) < BACKLOG_AT || (ok && Math.max(seen, keys.length) < ok * 1.5)) return null;
  const clear = async () => {
    const list = keys.map((k) => k.key);
    if (!list.length) return;
    setBusy(true);
    try {
      await library.change(store.markRead(list, Date.now()));
      say(t(`frame.backlog.done.${section}`, { n: list.length }), () => library.change(store.markRead(list, null)), t('frame.undo'));
    } finally { setBusy(false); }
  };
  return (
    <section class="fr-setcard fr-backlog" role="note" aria-labelledby={`fr-backlog-${section}`}>
      <h2 class="fr-label" id={`fr-backlog-${section}`}>{t(`frame.backlog.title.${section}`)}</h2>
      <p class="fr-hint">{t(`frame.backlog.lead.${section}`, { n: keys.length })}</p>
      <div class="fr-toolbar">
        <label class="fr-backlog__keep">
          <span>{t(`frame.backlog.keep.${section}`)}</span>
          <select class="fr-select" value={keep} onChange={(e) => setKeep(Number(/** @type {HTMLSelectElement} */ (e.currentTarget).value))}>
            {KEEPS.map((n) => <option key={n} value={n}>{n}</option>)}
          </select>
        </label>
        <button type="button" class="fr-btn fr-btn--primary" disabled={busy || !keys.length} onClick={clear}>{t(`frame.backlog.go.${section}`, { n: keys.length })}</button>
        <button type="button" class="fr-btn fr-btn--quiet" onClick={() => setPref('backlog.ok', { .../** @type {any} */ (pref('backlog.ok') ?? {}), [section]: keys.length })}>{t('frame.backlog.notNow')}</button>
      </div>
    </section>
  );
}
