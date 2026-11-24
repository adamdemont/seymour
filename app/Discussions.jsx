// Where it's discussed (6.7): at the end of an article, its Hacker News and Lemmy threads
// with their comments, when Settings, Reading says to look (core/discussions.js).

import { useEffect, useState } from 'preact/hooks';
import { t } from '@core/catalog.js';
import { pref } from './prefs.js';
import { when } from '@core/time.js';
import { urlKey } from '@db/v2/links.js';
import { hnQuery, lemmyQuery, fromHn, fromLemmy } from '@core/discussions.js';

/** @typedef {import('@core/discussions.js').Discussion} Discussion */

/** This session's answers, by article address. @type {Map<string, Promise<Discussion[] | null>>} */
const asked = new Map();

/** An answer as JSON, or null when the service didn't give one. @param {string} url */
async function json(url) {
  try {
    const r = await fetch(url, { credentials: 'omit', referrerPolicy: 'no-referrer' });
    return r.ok ? await r.json() : null;
  } catch { return null; }
}

/** Both services, at once; null when neither answered. @param {string} url */
function look(url) {
  let p = asked.get(url);
  if (!p) {
    p = Promise.all([json(hnQuery(url)), json(lemmyQuery(url))]).then(([hn, lemmy]) => (hn == null && lemmy == null ? null : [...fromHn(url, hn, urlKey), ...fromLemmy(url, lemmy, urlKey)]));
    asked.set(url, p);
    p.then((r) => { if (r == null) asked.delete(url); }); // asked again next time
  }
  return p;
}

/** @param {{ url: string | null }} props */
export function Discussions({ url }) {
  const on = pref('reading.discussions') === true && Boolean(url);
  const [list, setList] = useState(/** @type {Discussion[] | null | undefined} */ (undefined));
  useEffect(() => {
    if (!on || !url) return undefined;
    let alive = true;
    setList(undefined);
    look(url).then((r) => { if (alive) setList(r); });
    return () => { alive = false; };
  }, [on, url]);
  if (!on || list === undefined) return null;
  const now = Date.now();
  const note = list == null ? t('frame.discussions.failed') : list.length === 0 ? t('frame.discussions.none') : null;
  return (
    <section class="fr-discussions" aria-labelledby="fr-discussions-title">
      <h2 class="fr-label" id="fr-discussions-title">{t('frame.discussions.title')}</h2>
      {note ? <p class="fr-hint">{note}</p>
        : (
            <ul class="fr-rows">
              {(list ?? []).map((d) => (
                <li key={d.url} class="fr-rows__row">
                  <div class="fr-rows__body">
                    <p class="fr-rows__title"><a href={d.url} target="_blank" rel="noopener noreferrer" referrerPolicy="no-referrer">{d.title || d.site}</a></p>
                    <p class="fr-rows__meta">{[d.where ? `${d.site} ${d.where}` : d.site, t('frame.discussions.comments', { n: d.comments }), d.at ? when(d.at, now) : ''].filter(Boolean).join(' · ')}</p>
                  </div>
                </li>
              ))}
            </ul>
          )}
    </section>
  );
}
