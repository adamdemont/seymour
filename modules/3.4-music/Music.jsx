// Music's part of a title's page (3.4): an artist's kind, where it's from, its years and
// genres, and its albums and EPs, asked of MusicBrainz only when you press Show releases,
// each with Add to; an album's type and genres; a song's length and album.

import { useState } from 'preact/hooks';
import { t } from '../../core/catalog.js';
import { notify } from '../../core/notices.js';
import { Icon } from '../../app/components/Icon.jsx';
import { idOf } from './addresses.js';
import { releasesOf } from './search.js';

/** @typedef {import('../../core/modules.js').FoundTitle} FoundTitle */
/** @typedef {import('../../core/modules.js').ListId} ListId */
/** @typedef {import('../../core/modules.js').AddTitle} AddTitle */

const LISTS = /** @type {ListId[]} */ (['want', 'doing', 'paused', 'done', 'dropped']);

/** @param {{ title: any, add: AddTitle }} props */
export default function MusicPart({ title, add }) {
  const d = title.details ?? {};
  const id = idOf(title.sourceId);
  const genres = /** @type {string[]} */ (Array.isArray(d.genres) ? d.genres : []);
  const facts = [
    d.artistType ? [t('music.page.kind'), t(`music.artist.${d.artistType}`)] : null,
    d.area ? [t('music.page.from'), String(d.area)] : null,
    d.began ? [d.artistType === 'person' ? t('music.page.born') : t('music.page.began'), d.ended ? `${d.began}–${d.ended}` : String(d.began)] : null,
    d.releaseType ? [t('music.page.type'), String(d.releaseType)] : null,
    d.length ? [t('music.page.length'), String(d.length)] : null,
    d.album ? [t('music.page.album'), String(d.album)] : null,
    d.note ? [t('music.page.note'), String(d.note)] : null,
  ].filter((f) => f !== null);
  return (
    <section class="book music" aria-labelledby="music-about">
      {(facts.length > 0 || genres.length > 0) && <h2 class="section-title book__head" id="music-about">{t(`music.page.about.${id?.kind ?? 'album'}`)}</h2>}
      {facts.length > 0 && <dl class="book__facts">{facts.map(([k, v]) => <div key={k} class="book__fact"><dt class="caption muted">{k}</dt><dd class="body">{v}</dd></div>)}</dl>}
      {genres.length > 0 && <div class="book__subjects" role="group" aria-label={t('music.page.genres')}>{genres.map((g) => <span key={g} class="sy-tag label book__subject">{g}</span>)}</div>}
      {id?.kind === 'artist' && <Releases title={title} add={add} />}
    </section>
  );
}

/** An artist's albums and EPs, newest first, asked when wanted. @param {{ title: any, add: AddTitle }} props */
function Releases({ title, add }) {
  const [state, setState] = useState(/** @type {'idle' | 'looking' | 'done' | 'failed'} */ ('idle'));
  const [rows, setRows] = useState(/** @type {FoundTitle[]} */ ([]));
  const [added, setAdded] = useState(/** @type {Record<string, string>} */ ({}));
  async function look() {
    setState('looking');
    try { setRows(await releasesOf(title.sourceId)); setState('done'); } catch { setState('failed'); }
  }
  async function put(/** @type {FoundTitle} */ found, /** @type {string} */ to) {
    if (!to) return;
    await add(found, /** @type {ListId} */ (to));
    setAdded((a) => ({ ...a, [found.sourceId]: to }));
    notify(t('music.page.added', { name: found.name }), { kind: 'ok' });
  }
  return (
    <div class="book__audio music__releases">
      <h3 class="label book__audioHead">{t('music.page.releases')}</h3>
      {state === 'idle' && <button class="sy-btn label" type="button" onClick={look}><Icon name="search" />{t('music.page.showReleases')}</button>}
      {state === 'looking' && <p class="caption muted" role="status">{t('music.page.looking')}</p>}
      {state === 'failed' && <p class="caption muted" role="status">{t('music.page.failed')} <button class="sy-btn sy-btn--quiet label" type="button" onClick={look}>{t('music.page.showReleases')}</button></p>}
      {state === 'done' && !rows.length && <p class="caption muted" role="status">{t('music.page.noReleases')}</p>}
      {state === 'done' && rows.length > 0 && (
        <ul class="find__list music__list">
          {rows.map((r) => (
            <li key={r.sourceId} class="find__found">
              <div class="find__about">
                <div class="item-title">{r.name}</div>
                <div class="meta find__meta">{r.releaseDate && <span class="sy-num">{String(r.releaseDate).slice(0, 4)}</span>}{r.line && <span>{r.line}</span>}</div>
              </div>
              {added[r.sourceId] ? <span class="label muted"><Icon name="check" />{t('music.page.addedShort')}</span> : (
                <span class="sy-select find__add">
                  <select class="body" aria-label={t('music.page.addTo', { name: r.name })} value="" onChange={(e) => put(r, /** @type {HTMLSelectElement} */ (e.currentTarget).value)}>
                    <option value="">{t('entertainment.find.addToShort')}</option>
                    {LISTS.map((l) => <option key={l} value={l}>{t(`music.list.${l}`)}</option>)}
                  </select>
                  <Icon name="down" />
                </span>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
