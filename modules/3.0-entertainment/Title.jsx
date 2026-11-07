// A title's page (docs/screens.md, "A title"; 3.0.2 to 3.0.5): its cover and details from
// the source, read again when they're a month old; the list it's on, with when you started
// and finished it; your rating in half stars, notes, favorite, category and tags; Follow,
// for a title its source can follow, with its releases coming and lately; its section's
// own part (a book's pages and subjects); a link to it at the source.

import { useEffect, useRef, useState } from 'preact/hooks';
import { t } from '../../core/catalog.js';
import { route, navigate } from '../../core/router.js';
import { useQuery } from '../../core/use-query.js';
import { loadPart } from '../../core/modules.js';
import { exact, when } from '../../core/time.js';
import { notify } from '../../core/notices.js';
import { restore } from '../../core/actions.js';
import { fileTitle } from '../../core/taxonomy.js';
import { Icon } from '../../app/components/Icon.jsx';
import { EmptyState } from '../../app/components/EmptyState.jsx';
import { CategoryPicker, TagPicker } from '../../app/components/Filing.jsx';
import { Cover } from './Cover.jsx';
import { Stars, ratingText } from './Stars.jsx';
import { LISTS, REFRESH_AFTER, favorite, finishedAgain, listName, listOf, notesToText, parse, rate, refreshTitle, saveNotes, sectionOf, setList, trashTitle,
  addTitle, canFollow, followAddress, followTitle, unfollowTitle, dayOf, startOfToday } from './titles.js';

/** @typedef {import('../../core/modules.js').ListId} ListId */

export default function TitleScreen() {
  const { section: slug = '', key = '' } = route.value.params;
  const section = sectionOf(slug);
  const q = useQuery('titles.one', { key });
  const title = /** @type {any} */ (q.result.value);
  const [refreshing, setRefreshing] = useState(/** @type {'no' | 'yes' | 'failed'} */ ('no'));
  const tried = useRef('');
  const back = section ? `/entertainment/${section.slug}` : '/entertainment';
  async function refresh(/** @type {boolean} */ asked) {
    if (!title) return;
    setRefreshing('yes');
    const r = await refreshTitle(title).catch(() => /** @type {const} */ ('unavailable'));
    setRefreshing(r === 'refreshed' ? 'no' : asked ? 'failed' : 'no');
    if (asked && r === 'refreshed') notify(t('entertainment.title.refreshed'), { kind: 'ok' });
  }
  // Details a month old, or never read beyond what Find a title showed, are read again as it opens.
  useEffect(() => {
    if (!title || tried.current === title.key || title.trashedAt) return;
    tried.current = title.key;
    if (navigator.onLine !== false && (!title.refreshedAt || Date.now() - title.refreshedAt > REFRESH_AFTER)) refresh(false);
  }, [title?.key]);
  if (q.loading.value && !title) return <main class="frame__main" aria-busy="true" />;
  if (!title) {
    return (
      <main class="frame__main" aria-labelledby="screen-title">
        <div class="toolbar"><a class="sy-btn sy-btn--quiet sy-btn--icon" href={back} aria-label={t('entertainment.title.back')}><Icon name="back" /></a><h1 class="screen-title toolbar__title" id="screen-title">{t('entertainment.title.gone')}</h1></div>
        <EmptyState icon="entertainment" title={t('entertainment.title.gone')} text={t('entertainment.title.goneText')} actions={<a class="sy-btn label" href={back}>{section?.label() ?? t('rail.entertainment')}</a>} />
      </main>
    );
  }
  const list = listOf(title.status);
  const details = parse(title.details) ?? {};
  const year = title.released ? String(title.released).slice(0, 4) : null;
  const source = section?.sources.find((s) => s.id === title.source) ?? null;
  return (
    <main class="frame__main" aria-labelledby="screen-title">
      <div class="toolbar">
        <a class="sy-btn sy-btn--quiet sy-btn--icon" href={list ? `${back}/${list}` : back} aria-label={t('entertainment.title.backTo', { list: list && section ? listName(section, list) : section?.label() ?? t('rail.entertainment') })}><Icon name="back" /></a>
        <span class="toolbar__gap" />
        <button class="sy-btn sy-btn--quiet label title-page__favorite" type="button" aria-pressed={title.favorite ? 'true' : 'false'} onClick={() => favorite(title.key, !title.favorite)}><Icon name="star" />{t('entertainment.favorite')}</button>
        {source && <button class="sy-btn sy-btn--quiet sy-btn--icon" type="button" aria-label={t('entertainment.title.refresh')} title={t('entertainment.title.refresh')} disabled={refreshing === 'yes'} onClick={() => refresh(true)}><Icon name="refresh" /></button>}
        {!title.trashedAt && <button class="sy-btn sy-btn--quiet sy-btn--icon" type="button" aria-label={t('entertainment.title.delete')} title={t('entertainment.title.delete')} onClick={async () => { await trashTitle(title.key, title.name); navigate(list ? `${back}/${list}` : back); }}><Icon name="trash" /></button>}
      </div>
      <div class="list">
        <article class="title-page">
          {title.trashedAt && (
            <div class="sy-banner body title-page__banner" role="status"><Icon name="trash" /><span class="sy-banner__text">{t('entertainment.title.inTrash', { when: when(title.trashedAt) })}</span>
              <button class="sy-btn label" type="button" onClick={() => restore('Titles', [title.key])}>{t('trash.restoreOne')}</button></div>
          )}
          <div class="title-page__cover"><Cover src={title.image} name={title.name} size="large" /></div>
          <div class="title-page__about">
            <h1 class="screen-title title-page__name" id="screen-title">{title.name}</h1>
            <p class="meta title-page__by">
              {title.creator && <span>{title.creator}</span>}
              {year && <span class="sy-num">{year}</span>}
              <span>{t(`entertainment.kind.${title.kind}`)}</span>
            </p>
            <section class="title-page__mine sy-panel" aria-label={t('entertainment.title.yours')}>
              <div class="title-page__row">
                <label class="label" for="title-list">{t('entertainment.title.list')}</label>
                <span class="sy-select"><select id="title-list" class="body" value={list ?? ''} onChange={(e) => setList(title, /** @type {any} */ (/** @type {HTMLSelectElement} */ (e.currentTarget).value || null))}>
                  <option value="">{t('entertainment.title.noList')}</option>
                  {LISTS.map((l) => <option key={l} value={l}>{listName(section, l)}</option>)}
                </select><Icon name="down" /></span>
                {list === 'done' && <button class="sy-btn sy-btn--quiet label" type="button" onClick={() => finishedAgain(title)}><Icon name="undo" />{t('entertainment.title.again')}</button>}
              </div>
              <p class="caption muted title-page__when">
                {title.startedAt && <span title={exact(title.startedAt)}>{t('entertainment.title.started', { when: when(title.startedAt) })}</span>}
                {title.finishedAt && <span title={exact(title.finishedAt)}>{t('entertainment.title.finished', { when: when(title.finishedAt) })}</span>}
                {title.times > 1 && <span>{t('entertainment.title.times', { n: title.times })}</span>}
              </p>
              <div class="title-page__row">
                <span class="label" aria-hidden="true">{t('entertainment.title.rating')}</span>
                <Stars id="title-rating" value={title.rating} label={t('entertainment.title.rating')} onChange={(n) => rate(title.key, n)} />
                <span class="caption muted" aria-hidden="true">{ratingText(title.rating)}</span>
                {title.rating && <button class="sy-btn sy-btn--quiet label" type="button" onClick={() => rate(title.key, null)}>{t('entertainment.title.clearRating')}</button>}
              </div>
            </section>
            {title.description && <div class="body title-page__description">{String(title.description).split(/\n\s*\n/).map((p, i) => <p key={i}>{p.trim()}</p>)}</div>}
            <Follow title={title} />
            {section?.titlePart && <TitlePart loader={section.titlePart} title={{ ...title, details }}
              add={(/** @type {import('../../core/modules.js').FoundTitle} */ found, /** @type {ListId | null} */ to) => addTitle({ section: section.section, source: title.source, found, list: to })} />}
            <Notes title={title} />
            <div class="title-page__filing">
              <CategoryPicker id="title-filing" value={title.categoryKey ?? null} onChange={(k) => fileTitle(title.key, k)} compact />
              <TagPicker titleKey={title.key} />
            </div>
            <footer class="title-page__foot">
              {title.source === 'Feed' && title.feedKey && <a class="sy-btn label" href={`/feeds/${encodeURIComponent(title.feedKey)}`}><Icon name="feeds" />{t('entertainment.title.itsFeed')}</a>}
              {details.url && <a class="sy-btn label" href={details.url} target="_blank" rel="noopener noreferrer"><Icon name="external" />{title.source === 'Feed' ? t('entertainment.title.itsSite') : t('entertainment.title.atSource', { source: source?.label() ?? title.source })}</a>}
              <span class="caption muted">
                {refreshing === 'yes' ? t('entertainment.title.refreshing') : refreshing === 'failed' ? t('entertainment.title.refreshFailed', { source: source?.label() ?? title.source ?? '' })
                  : title.refreshedAt ? t('entertainment.title.from', { source: source?.label() ?? title.source ?? '', when: when(title.refreshedAt) }) : ''}
              </span>
              <span class="caption muted">{t('entertainment.title.added', { when: when(title.createdAt) })}</span>
            </footer>
          </div>
        </article>
      </div>
    </main>
  );
}

/** Follow (3.0.5): a title its source can follow, with its releases coming and lately. @param {{ title: any }} props */
function Follow({ title }) {
  const address = followAddress(title);
  const q = useQuery('titles.releases', { feedKey: title.feedKey ?? '' });
  const [busy, setBusy] = useState(false);
  if (!address) return null;
  const following = !!title.feedKey && title.feedStatus === 'Active';
  const rows = /** @type {any[]} */ (q.result.value ?? []);
  const today = startOfToday();
  const ahead = rows.filter((r) => r.start >= today).reverse().slice(0, 5);
  const lately = rows.filter((r) => !(r.start >= today)).slice(0, 3);
  async function follow() {
    setBusy(true);
    try {
      const r = await followTitle(title);
      notify(r.ok ? t('entertainment.follow.done', { name: title.name }) : r.reason ?? t('entertainment.follow.failed'), { kind: r.ok ? 'ok' : 'warn' });
    } finally { setBusy(false); }
  }
  const releases = (/** @type {any[]} */ list) => (
    <ul class="releases">
      {list.map((r) => (
        <li key={r.key} class="releases__one"><a href={`/item/${encodeURIComponent(r.key)}`}>{r.name}</a><span class="meta sy-num">{dayOf(r.start, !!r.allDay)}</span></li>
      ))}
    </ul>
  );
  return (
    <section class="title-page__follow" aria-labelledby="follow-head">
      <h2 class="section-title title-page__followHead" id="follow-head">{t('entertainment.follow.title')}</h2>
      {!canFollow() && <p class="caption muted">{t('entertainment.follow.needsCalendars')} <a href="/settings/modules">{t('app.moduleOff.open')}</a></p>}
      {canFollow() && following && (
        <div class="title-page__row">
          <span class="label title-page__following"><Icon name="check" />{t('entertainment.follow.following')}</span>
          <a class="sy-btn sy-btn--quiet label" href={`/feeds/${encodeURIComponent(title.feedKey)}`}>{t('entertainment.follow.feed')}</a>
          <button class="sy-btn sy-btn--quiet label" type="button" onClick={() => unfollowTitle(title)}>{t('entertainment.follow.stop')}</button>
        </div>
      )}
      {canFollow() && !following && (
        <>
          <p class="caption muted">{t('entertainment.follow.text')}</p>
          <button class="sy-btn label title-page__followButton" type="button" disabled={busy} onClick={follow}><Icon name="plus" />{busy ? t('entertainment.follow.busy') : t('entertainment.follow.button')}</button>
        </>
      )}
      {following && !ahead.length && !lately.length && <p class="caption muted">{t('entertainment.follow.none')}</p>}
      {following && ahead.length > 0 && <><h3 class="label">{t('entertainment.follow.ahead')}</h3>{releases(ahead)}</>}
      {following && lately.length > 0 && <><h3 class="label">{t('entertainment.follow.lately')}</h3>{releases(lately)}</>}
    </section>
  );
}

/** Notes (3.0.4): kept as you type stops, the way an item's are. @param {{ title: any }} props */
function Notes({ title }) {
  const [text, setText] = useState(/** @type {string | null} */ (null));
  useEffect(() => { setText(null); }, [title.key]);
  return (
    <section class="title-page__notes">
      <label class="label" for="title-notes">{t('entertainment.title.notes')}</label>
      <textarea id="title-notes" class="sy-input body add__textarea" rows={4} value={text ?? notesToText(title.notes)} placeholder={t('entertainment.title.notesPlaceholder')}
        onInput={(e) => setText(/** @type {HTMLTextAreaElement} */ (e.currentTarget).value)}
        onChange={() => { if (text !== null) saveNotes(title.key, text); }} />
    </section>
  );
}

/** @typedef {NonNullable<import('../../core/modules.js').TitleSectionPlug['titlePart']>} PartLoader */
/** @typedef {import('../../core/modules.js').AddTitle} AddTitle */
/** A section's own part of the page (a book's pages and subjects), loaded the first time. @param {{ loader: PartLoader, title: any, add: AddTitle }} props */
function TitlePart({ loader, title, add }) {
  const [Part, setPart] = useState(/** @type {any} */ (null));
  useEffect(() => {
    let alive = true;
    loadPart(loader).then((p) => { if (alive) setPart(() => p); });
    return () => { alive = false; };
  }, [loader]);
  return Part ? <Part title={title} add={add} /> : null;
}
