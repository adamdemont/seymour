// Help search in the ? sheet (Adam's review, December 3): "What do you need help with?"
// finds the answer among the help pages' headings (app/public/help/topics.json, written by
// scripts/help-topics.mjs) and shows it right there, over the screen you were on, so closing
// the sheet puts you back where you were; Read it all opens the page in a new tab. Below the
// search: this screen's tip again, and Getting started back on Home.

import { useEffect, useRef, useState } from 'preact/hooks';
import { t } from '@core/catalog.js';
import { useWords } from './words.js';
import { tipAsked } from './Help.jsx';
import { setPref } from './prefs.js';
import { navigate } from './router.js';
import { Icon } from './Icon.jsx';

/** @typedef {{ p: string, h: string, t: string, w: string }} Topic */

/** @type {Promise<Topic[]> | null} */
let topics = null;
const load = () => (topics ??= fetch('/help/topics.json', { credentials: 'omit' }).then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status))))).catch((e) => { topics = null; throw e; }));

/** A word as searched: lowercase, without a plural s. @param {string} w */
const stem = (w) => (w.length > 4 ? w.toLowerCase().replace(/e?s$/, '') : w.toLowerCase());

/**
 * The topics that answer a search best: every word found (in the title counts most), then
 * those with some of them; at most six.
 * @param {Topic[]} all @param {string} q
 */
export function findTopics(all, q) {
  const words = q.split(/[^\p{L}\p{N}]+/u).filter((w) => w.length > 1).map(stem);
  if (!words.length) return [];
  const scored = all.map((x) => {
    const title = x.t.toLowerCase();
    const body = x.w.toLowerCase();
    let score = 0;
    let found = 0;
    for (const w of words) {
      const inTitle = title.includes(w);
      const inBody = body.includes(w);
      if (inTitle || inBody) found += 1;
      score += (inTitle ? 3 : 0) + (inBody ? 1 : 0);
    }
    return { x, score: score + (found === words.length ? 10 : 0) + (x.h ? 0.5 : 0), found };
  }).filter((s) => s.found > 0);
  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, 6).map((s) => s.x);
}

/** @param {{ onClose: () => void }} props */
export function HelpSearch({ onClose }) {
  const words = useWords('guide');
  const [q, setQ] = useState('');
  const [found, setFound] = useState(/** @type {Topic[] | null} */ (null));
  const [failed, setFailed] = useState(false);
  const input = useRef(/** @type {HTMLInputElement | null} */ (null));
  useEffect(() => {
    if (!q.trim()) { setFound(null); return; }
    const timer = setTimeout(() => {
      load().then((all) => { setFailed(false); setFound(findTopics(all, q)); }, () => setFailed(true));
    }, 150);
    return () => clearTimeout(timer);
  }, [q]);
  if (!words) return null;
  return (
    <section class="fr-helpsearch" aria-labelledby="fr-helpsearch">
      <label class="fr-label" id="fr-helpsearch" for="fr-helpsearch-q">{t('frame.guide.search.label')}</label>
      <div class="fr-helpsearch__field">
        <Icon name="search" />
        <input ref={input} id="fr-helpsearch-q" class="fr-input" type="search" autocomplete="off" enterkeyhint="search"
          placeholder={t('frame.guide.search.placeholder')} value={q} onInput={(e) => setQ(/** @type {HTMLInputElement} */ (e.currentTarget).value)} />
      </div>
      {failed && <p class="fr-hint" role="status">{t('frame.guide.search.offline')}</p>}
      {!failed && found && (
        <div role="status" class="fr-helpsearch__results">
          <p class="sy-visually-hidden">{t('frame.guide.search.results', { n: found.length })}</p>
          {!found.length ? <p class="fr-hint">{t('frame.guide.search.none')}</p> : (
            <ul class="fr-helpsearch__list">
              {found.map((x) => (
                <li key={`${x.p}#${x.h}`}>
                  <details>
                    <summary>{x.t}</summary>
                    {x.w && <p>{x.w}</p>}
                    <a class="fr-link" href={`/help/${x.p}${x.h ? `#${x.h}` : ''}`} target="_blank" rel="noopener" aria-label={t('frame.guide.search.readLabel', { title: x.t })}>{t('frame.guide.search.read')}<Icon name="ext" /></a>
                  </details>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
      <p class="fr-help-links">
        <button type="button" class="fr-link" onClick={() => { onClose(); tipAsked.value += 1; }}>{t('frame.guide.again.tip')}</button>
        <button type="button" class="fr-link" onClick={() => { onClose(); setPref('guide.hidden', false); navigate('/home'); }}>{t('frame.guide.again.guide')}</button>
      </p>
    </section>
  );
}
