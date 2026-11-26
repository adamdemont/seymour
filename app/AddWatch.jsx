// Adding a movie or show (R13 step 3), in Videos' Add: results come as you type, from TMDB;
// an IMDb or TMDB link finds its title at once. A show opens its page to follow it (with
// where you are); a movie or special goes on your watchlist, or in as watched, from here.
// Bring your history: Letterboxd, IMDb or Trakt export files (app/watch-import.js). And take
// it with you: your watched films with their days and ratings as Letterboxd's import file.

import { useEffect, useState } from 'preact/hooks';
import { t } from '@core/catalog.js';
import { library, useQuery } from './library.js';
import { letterboxdCsv } from '@core/watch-import.js';
import { download } from './reading.js';
import { dayValue } from './tasks.js';
import { href, navigate } from './router.js';
import { Icon } from './Icon.jsx';
import { say } from './toast.jsx';
import { search, findImdb, linkIn, details } from './tmdb.js';
import { addMovie } from './screen-reader.js';
import { Poster } from './Poster.jsx';
import { readFiles, bringHistory, bringing } from './watch-import.js';

/** @param {{ onClose: () => void, start?: string }} props */
export function AddWatch({ onClose, start = '' }) {
  const [text, setText] = useState(start);
  const [got, setGot] = useState(/** @type {any} */ (null));
  const [busy, setBusy] = useState(false);
  const [link, setLink] = useState(/** @type {string | null} */ (null));
  const titles = /** @type {any[]} */ (useQuery('screen.titles', { which: 'all' }).result.value ?? []);
  const shows = /** @type {any[]} */ (useQuery('screen.shows').result.value ?? []);
  useEffect(() => {
    const words = text.trim();
    if (words.length < 2) { setGot(null); setLink(null); return undefined; }
    let alive = true;
    const id = setTimeout(async () => {
      setBusy(true);
      const l = linkIn(words);
      let r;
      if (l && 'imdb' in l) { r = await findImdb(l.imdb); setLink('imdb'); }
      else if (l && l.type !== 'person') { const d = await details(l.type, l.id); r = d?.error ? d : { results: [{ type: l.type, id: l.id, name: d.name, year: d.year, overview: d.overview, poster: d.poster }] }; setLink('tmdb'); }
      else if (l) { r = { results: [{ type: 'person', id: l.id, name: '', year: null }] }; setLink('tmdb'); }
      else { r = await search(words); setLink(null); }
      if (alive) { setGot(r); setBusy(false); }
    }, 250);
    return () => { alive = false; clearTimeout(id); };
  }, [text]);
  const open = (/** @type {string} */ path) => { onClose(); navigate(path); };
  const have = (/** @type {any} */ r) => (r.type === 'tv' ? shows.find((s) => s.platformId === `tv/${r.id}`) : r.type === 'movie' ? titles.find((x) => x.videoId === `movie/${r.id}`) : null);
  const quick = async (/** @type {any} */ r, /** @type {{ watchlist?: boolean, watched?: boolean }} */ how) => {
    const d = await details('movie', r.id);
    if (d?.error) return;
    await addMovie(d, how);
    say(how.watched ? t('frame.watch.addedWatched', { name: d.name }) : t('frame.watch.addedList', { name: d.name }));
  };
  const results = /** @type {any[]} */ (got?.results ?? []);
  return (
    <div class="fr-sheet__body">
      <p class="fr-hint">{t('frame.watch.addLead')}</p>
      <input class="fr-input" type="search" value={text} autoComplete="off" spellcheck={false} placeholder={t('frame.watch.addPlaceholder')} aria-label={t('frame.watch.addLabel')}
        onInput={(e) => setText(/** @type {HTMLInputElement} */ (e.currentTarget).value)} />
      {link && results.length > 0 && <p class="fr-hint">{t(`frame.watch.foundBy.${link}`)}</p>}
      {busy && !got && <p class="fr-hint" role="status">{t('frame.watch.asking')}</p>}
      {got?.error && <p class="fr-error" role="alert">{t(`frame.watch.error.${got.error === 'not_configured' || got.error === 'offline' ? got.error : 'unavailable'}`)}</p>}
      {got && !got.error && !results.length && <p class="fr-muted">{t('frame.watch.noResults')}</p>}
      {results.length > 0 && <ul class="fr-watch-list" aria-label={t('frame.watch.results')}>
        {results.map((r) => {
          const mine = have(r);
          const path = r.type === 'person' ? `/videos/person/${r.id}` : mine ? (r.type === 'tv' ? `/videos/show/${encodeURIComponent(mine.key)}` : `/videos/title/${encodeURIComponent(mine.key)}`) : `/videos/tmdb/${r.type}/${r.id}`;
          return (
            <li key={`${r.type}-${r.id}`} class="fr-watch-row">
              <a class="fr-watch-row__open" href={href(path)} onClick={(e) => { e.preventDefault(); open(path); }}>
                <Poster src={r.poster} name={r.name || '?'} size="fr-poster--small" />
                <span class="fr-watch-row__body">
                  <span class="fr-watch-row__title">{r.name}</span>
                  <span class="fr-rows__meta">{[t(`frame.watch.kind.${r.type === 'tv' ? 'Series' : r.type === 'person' ? 'Person' : 'Movie'}`), r.year, r.type === 'person' ? (r.known ?? []).join(', ') : r.overview?.slice(0, 90)].filter(Boolean).join(' · ')}</span>
                </span>
              </a>
              {mine ? <span class="fr-badge">{t('frame.watch.inLibrary')}</span>
                : r.type === 'tv' ? <button type="button" class="fr-btn fr-btn--primary" onClick={() => open(path)}><Icon name="plus" />{t('frame.watch.follow')}</button>
                : r.type === 'movie' ? (
                  <span class="fr-toolbar">
                    <button type="button" class="fr-btn fr-btn--primary" onClick={() => quick(r, { watchlist: true })} aria-label={t('frame.watch.addToListOne', { name: r.name })}><Icon name="saved" />{t('frame.watch.watchlist')}</button>
                    <button type="button" class="fr-btn" onClick={() => quick(r, { watched: true })} aria-label={t('frame.watch.watchedOne', { name: r.name, code: '' })}><Icon name="check" />{t('frame.watch.watched')}</button>
                  </span>
                ) : null}
            </li>
          );
        })}
      </ul>}
      {!text.trim() && <BringHistory />}
      <p class="fr-hint fr-watch-credit">{t('frame.watch.credit')}</p>
    </div>
  );
}

/** Your watched films as Letterboxd's import file (core/watch-import.js letterboxdCsv), saved. */
async function saveForLetterboxd() {
  const rows = /** @type {any[]} */ (await library.query('screen.titles', { which: 'watched', limit: 100_000 }));
  const films = rows.filter((r) => r.readAt && String(r.videoId ?? '').startsWith('movie/'));
  if (!films.length) { say(t('frame.watch.export.none')); return; }
  download('seymour-for-letterboxd.csv', letterboxdCsv(films, (ms) => dayValue(ms)), 'text/csv');
  say(t('frame.watch.export.saved', { n: films.length }));
}

/** Your history from another app: the files, what's in them, then in it comes. */
function BringHistory() {
  const [found, setFound] = useState(/** @type {import('@core/watch-import.js').Found | null} */ (null));
  const [bad, setBad] = useState(false);
  const read = async (/** @type {Event} */ e) => {
    const input = /** @type {HTMLInputElement} */ (e.currentTarget);
    const files = [...(input.files ?? [])];
    input.value = '';
    if (!files.length) return;
    try {
      const f = await readFiles(files);
      setFound(f);
      setBad(!f);
    } catch { setFound(null); setBad(true); }
  };
  const go = async () => {
    if (!found) return;
    const titles = found.titles;
    setFound(null);
    const r = await bringHistory(titles);
    say(r.failed ? t(`frame.watch.error.${r.failed}`) : t('frame.watch.import.done', { added: r.added, already: r.already, missed: r.missed.length }));
  };
  const movies = found?.titles.filter((x) => x.kind === 'movie') ?? [];
  const shows = found?.titles.filter((x) => x.kind === 'show') ?? [];
  const now = bringing.value;
  return (
    <section class="fr-watch-bring" aria-labelledby="fr-watch-bring">
      <h3 class="fr-label" id="fr-watch-bring">{t('frame.watch.import.title')}</h3>
      {now ? <p class="fr-hint" role="status">{t('frame.watch.import.going', { done: now.done, total: now.total })}</p> : (
        <>
          <p class="fr-hint">{t('frame.watch.import.lead')}</p>
          <label class="fr-btn fr-file">{t('frame.watch.import.choose')}<input type="file" multiple accept=".zip,.csv,.json,application/zip,text/csv,application/json" onChange={read} /></label>
        </>
      )}
      {!now && (
        <>
          <p class="fr-hint">{t('frame.watch.export.lead')}</p>
          <button type="button" class="fr-btn" onClick={saveForLetterboxd}>{t('frame.watch.export.save')}</button>
        </>
      )}
      {bad && <p class="fr-error" role="alert">{t('frame.watch.import.notHistory')}</p>}
      {found && (
        <div class="fr-done" role="status">
          <p>{t(`frame.watch.import.from.${found.app}`)}: {[
            movies.some((x) => x.watchedAt) ? t('frame.watch.import.watched', { n: movies.filter((x) => x.watchedAt).length }) : '',
            movies.some((x) => x.watchlist) ? t('frame.watch.import.listed', { n: movies.filter((x) => x.watchlist).length }) : '',
            shows.length ? t('frame.watch.import.shows', { n: shows.length }) : '',
          ].filter(Boolean).join(', ')}</p>
          {found.skipped > 0 && <p class="fr-hint">{t('frame.watch.import.skipped', { n: found.skipped })}</p>}
          <p class="fr-hint">{t('frame.watch.import.pace')}</p>
          <div class="fr-toolbar"><button type="button" class="fr-btn fr-btn--primary" onClick={go}>{t('frame.watch.import.go')}</button></div>
        </div>
      )}
    </section>
  );
}
