// Archived copies of dead links (6.8): when an article's page won't give its text, Look for
// an archived copy asks the Internet Archive for the Wayback Machine's closest copy
// (core/archive.js), straight from this device, else through Seymour's relay; the copy
// opens there.

import { useEffect, useState } from 'preact/hooks';
import { t } from '@core/catalog.js';
import { exact } from '@core/time.js';
import { waybackQuery, closestCopy } from '@core/archive.js';
import { Icon } from './Icon.jsx';

/** The archive's answer, asked directly, else through the relay. @param {string} url */
async function ask(url) {
  const q = waybackQuery(url);
  for (const go of [() => fetch(q, { credentials: 'omit', referrerPolicy: 'no-referrer' }), () => fetch(`/api/fetch?url=${encodeURIComponent(q)}`)]) {
    try {
      const r = await go();
      if (r.ok) return closestCopy(await r.json());
    } catch { /* the next way */ }
  }
  throw new Error('The archive didn’t answer');
}

/** @param {{ url: string }} props */
export function ArchivedCopy({ url }) {
  const [state, setState] = useState(/** @type {'idle' | 'asking' | 'none' | 'failed'} */ ('idle'));
  const [copy, setCopy] = useState(/** @type {{ url: string, at: number } | null} */ (null));
  useEffect(() => { setState('idle'); setCopy(null); }, [url]);
  if (copy) {
    return (
      <a class="fr-btn" href={copy.url} target="_blank" rel="noopener noreferrer" referrerPolicy="no-referrer">
        <Icon name="ext" />{copy.at ? t('frame.reader.archivedFrom', { when: exact(copy.at) }) : t('frame.reader.archived')}
      </a>
    );
  }
  const look = async () => {
    setState('asking');
    try {
      const got = await ask(url);
      if (got) setCopy(got); else setState('none');
    } catch { setState('failed'); }
  };
  return (
    <>
      <button type="button" class="fr-btn fr-btn--quiet" aria-busy={state === 'asking'} disabled={state === 'asking'} onClick={look}>{t('frame.reader.lookArchived')}</button>
      {state === 'none' && <span class="fr-hint" role="status">{t('frame.reader.archivedNone')}</span>}
      {state === 'failed' && <span class="fr-hint" role="status">{t('frame.reader.archivedFailed')}</span>}
    </>
  );
}
