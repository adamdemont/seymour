// The Entertainment tab (3.0.1; docs/screens.md, "Entertainment"): what you read, watch,
// listen to and play, followed by title rather than by feed. The sidebar lists each
// section a module adds (Books...) with its lists (3.0.3); the main part shows a section's
// titles, or one list's, as covers or a table, with Find a title at the top (3.0.2).

import { useEffect, useRef, useState } from 'preact/hooks';
import { t, num } from '../../core/catalog.js';
import { route, navigate } from '../../core/router.js';
import { useQuery } from '../../core/use-query.js';
import { setting, setSetting } from '../../core/settings.js';
import { titleSections } from '../../core/modules.js';
import { when } from '../../core/time.js';
import { Sidebar, MenuButton } from '../../app/components/Drawer.jsx';
import { Icon } from '../../app/components/Icon.jsx';
import { EmptyState } from '../../app/components/EmptyState.jsx';
import { LISTS, STATUS, listName, listOf, sectionOf, dayOf, startOfToday, makeFeedTitles } from './titles.js';
import { FindTitle } from './Find.jsx';
import { Cover } from './Cover.jsx';
import { StarsShown } from './Stars.jsx';

/** @typedef {import('../../core/modules.js').TitleSectionPlug} Section */
/** @typedef {import('../../core/modules.js').ListId} ListId */

const SORTS = ['changed', 'added', 'name', 'creator', 'rating', 'released'];

/** @type {Record<string, (a: any, b: any) => number>} */
const ORDER = {
  changed: (a, b) => (b.statusAt ?? b.createdAt) - (a.statusAt ?? a.createdAt),
  added: (a, b) => b.createdAt - a.createdAt,
  name: (a, b) => String(a.name).localeCompare(String(b.name), undefined, { sensitivity: 'base', numeric: true }),
  creator: (a, b) => String(a.creator ?? '￿').localeCompare(String(b.creator ?? '￿'), undefined, { sensitivity: 'base' }) || ORDER.name(a, b),
  rating: (a, b) => (b.rating ?? 0) - (a.rating ?? 0) || ORDER.name(a, b),
  released: (a, b) => String(b.released ?? '').localeCompare(String(a.released ?? '')) || ORDER.name(a, b),
};

export const titleHref = (/** @type {Section} */ section, /** @type {string} */ key) => `/entertainment/${section.slug}/title/${encodeURIComponent(key)}`;

export default function EntertainmentScreen() {
  const sections = titleSections();
  const { section: slug = '', list: rawList = '' } = route.value.params;
  const section = sectionOf(slug);
  const list = /** @type {ListId | null} */ (LISTS.includes(/** @type {any} */ (rawList)) ? rawList : null);
  // /entertainment, or a section that's gone, opens the first section.
  useEffect(() => { if (!section && sections[0]) navigate(`/entertainment/${sections[0].slug}`, { replace: true }); }, [slug, sections.length]);
  const counts = useQuery('titles.counts');
  const q = useQuery('titles.section', { section: section?.section ?? '', status: list ? STATUS[list] : null, from: startOfToday() });
  // What's being found belongs to the section it was typed in, so moving to another
  // section never asks that section's sources the same words.
  const [found, setFound] = useState({ slug, words: route.value.query.get('find') ?? '' });
  const words = found.slug === slug ? found.words : '';
  const setWords = (/** @type {string} */ w) => setFound({ slug, words: w });
  const [box, setBox] = useState(words);
  const input = useRef(/** @type {HTMLInputElement | null} */ (null));
  // A new section starts without a search, unless the address asks for one (Add's link).
  useEffect(() => { const w = route.value.query.get('find') ?? ''; setWords(w); setBox(w); }, [slug]);
  // The podcasts and channels you follow are titles too (3.5, 3.10): any new ones get theirs as the tab opens.
  useEffect(() => { for (const s of sections) makeFeedTitles(s).catch((e) => console.error('titles from feeds', e)); }, [sections.map((s) => s.slug).join()]);
  if (!sections.length) {
    return (
      <>
        <Sidebar label={t('rail.entertainment')} title={t('rail.entertainment')}><div class="sy-side side__list" /></Sidebar>
        <main class="frame__main" aria-labelledby="screen-title">
          <div class="toolbar"><MenuButton /><h1 class="screen-title toolbar__title" id="screen-title">{t('rail.entertainment')}</h1></div>
          <EmptyState icon="entertainment" title={t('entertainment.noSections.title')} text={t('entertainment.noSections.text')} actions={<a class="sy-btn label" href="/settings/modules">{t('app.moduleOff.open')}</a>} />
        </main>
      </>
    );
  }
  if (!section) return <main class="frame__main" aria-busy="true" />;
  const layout = setting('entertainment_layout') === 'table' ? 'table' : 'covers';
  const sort = SORTS.includes(String(setting('entertainment_sort'))) ? String(setting('entertainment_sort')) : 'changed';
  const all = /** @type {any[]} */ (q.result.value ?? []);
  const rows = (list || setting('entertainment_dropped_in_all') ? all : all.filter((r) => r.status !== STATUS.dropped)).slice().sort(ORDER[sort]);
  const title = list ? listName(section, list) : section.label();
  const following = rows.some((r) => r.following && r.source !== 'Feed');
  // A section with nowhere to look (Video: channels are followed in Add) has no Find a title.
  const findable = section.sources.length > 0;
  const find = (/** @type {Event} */ e) => { e.preventDefault(); setWords(box.trim()); };
  return (
    <>
      <Shelves sections={sections} counts={/** @type {any[]} */ (counts.result.value ?? [])} current={section} list={list} />
      <main class="frame__main" aria-labelledby="screen-title">
        <div class="toolbar">
          <MenuButton />
          <h1 class="screen-title toolbar__title" id="screen-title">{title} {list && <span class="meta toolbar__count">{section.label()}</span>} <span class="meta toolbar__count sy-num">{q.loading.value ? '' : num(rows.length)}</span></h1>
          <span class="toolbar__gap" />
          {findable && (
            <form class="sy-search ent__find" role="search" onSubmit={find}>
              <Icon name="search" />
              <input ref={input} id="find-title-box" type="search" class="body" value={box} placeholder={section.hint?.() ?? t('entertainment.find.placeholder')}
                aria-label={t('entertainment.find.label', { section: section.label() })} onInput={(e) => setBox(/** @type {HTMLInputElement} */ (e.currentTarget).value)} />
              <button class="sy-btn sy-btn--quiet label" type="submit">{t('entertainment.find.go')}</button>
            </form>
          )}
          <span class="sy-select"><select class="body" aria-label={t('entertainment.layout')} value={layout} onChange={(e) => setSetting('entertainment_layout', /** @type {HTMLSelectElement} */ (e.currentTarget).value)}>
            {['covers', 'table'].map((l) => <option key={l} value={l}>{t(`settings.entertainment_layout.${l}`)}</option>)}
          </select><Icon name="down" /></span>
          <span class="sy-select"><select class="body" aria-label={t('entertainment.sort')} value={sort} onChange={(e) => setSetting('entertainment_sort', /** @type {HTMLSelectElement} */ (e.currentTarget).value)}>
            {SORTS.map((s) => <option key={s} value={s}>{t(`settings.entertainment_sort.${s}`)}</option>)}
          </select><Icon name="down" /></span>
        </div>
        <div class="list ent">
          {words && findable && <FindTitle section={section} words={words} onClose={() => { setWords(''); setBox(''); input.current?.focus(); }} />}
          {q.loading.value ? null : rows.length === 0 ? (
            <EmptyState icon={section.icon} title={list ? t('entertainment.empty.listTitle', { list: title }) : t('entertainment.empty.title', { section: title })}
              text={list ? t('entertainment.empty.listText') : section.empty?.() ?? t('entertainment.empty.text')}
              actions={findable ? <button class="sy-btn label" type="button" onClick={() => input.current?.focus()}><Icon name="search" />{t('entertainment.find.button')}</button>
                : <a class="sy-btn label" href="/add"><Icon name="plus" />{t('entertainment.empty.add')}</a>} />
          ) : layout === 'covers' ? (
            <ul class="shelf" aria-label={title}>
              {rows.map((r) => (
                <li key={r.key} class="shelf__title">
                  <a class="shelf__link" href={titleHref(section, r.key)}>
                    <Cover src={r.image} name={r.name} />
                    <span class="shelf__name item-title">{r.name}</span>
                    {r.creator && <span class="meta shelf__by">{r.creator}</span>}
                    <span class="caption shelf__state">
                      {!list && listOf(r.status) && <span>{listName(section, /** @type {ListId} */ (listOf(r.status)))}</span>}
                      <StarsShown rating={r.rating} />
                      {r.favorite && <Icon name="star" label={t('entertainment.favorite')} class="shelf__favorite" />}
                    </span>
                    {r.next && <span class="caption shelf__next">{t('entertainment.next', { when: dayOf(r.next) })}</span>}
                  </a>
                </li>
              ))}
            </ul>
          ) : (
            <table class="sy-table ent__table" aria-label={title}>
              <thead>
                <tr>
                  <th class="label">{t('entertainment.column.name')}</th>
                  <th class="label">{t('entertainment.column.creator')}</th>
                  {!list && <th class="label">{t('entertainment.column.list')}</th>}
                  <th class="label">{t('entertainment.column.rating')}</th>
                  <th class="label">{t('entertainment.column.released')}</th>
                  {following && <th class="label">{t('entertainment.column.next')}</th>}
                  <th class="label">{t('entertainment.column.changed')}</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.key} class="sy-row">
                    <td class="item-title"><a href={titleHref(section, r.key)}>{r.name}</a>{r.favorite && <Icon name="star" label={t('entertainment.favorite')} class="shelf__favorite" />}</td>
                    <td class="meta">{r.creator ?? ''}</td>
                    {!list && <td class="meta">{listOf(r.status) ? listName(section, /** @type {ListId} */ (listOf(r.status))) : ''}</td>}
                    <td><StarsShown rating={r.rating} /></td>
                    <td class="meta sy-num">{r.released ? String(r.released).slice(0, 4) : ''}</td>
                    {following && <td class="meta">{r.next ? dayOf(r.next) : ''}</td>}
                    <td class="meta">{when(r.statusAt ?? r.createdAt)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </main>
    </>
  );
}

/** The sidebar: each section, with its lists and how many each holds. @param {{ sections: Section[], counts: any[], current: Section, list: ListId | null }} props */
function Shelves({ sections, counts, current, list }) {
  const n = (/** @type {Section} */ s, /** @type {ListId | null} */ l) => counts.filter((c) => c.section === s.section && (l ? c.status === STATUS[l] : true)).reduce((sum, c) => sum + c.n, 0);
  return (
    <Sidebar label={t('rail.entertainment')} title={t('rail.entertainment')}>
      <nav class="sy-side side__list" aria-label={t('rail.entertainment')}>
        {sections.map((s) => (
          <div key={s.slug} class="ent__shelf">
            <a href={`/entertainment/${s.slug}`} class="body ent__section" aria-current={current.slug === s.slug && !list ? 'page' : undefined}>
              <Icon name={s.icon} />
              <span class="sy-side__name">{s.label()}</span>
              <span class="sy-count caption sy-num">{n(s, null) ? num(n(s, null)) : ''}</span>
            </a>
            {LISTS.map((l) => (
              <a key={l} href={`/entertainment/${s.slug}/${l}`} class="body side__cat" style="--depth:1" aria-current={current.slug === s.slug && list === l ? 'page' : undefined}>
                <span class="sy-side__name">{listName(s, l)}</span>
                <span class="sy-count caption sy-num">{n(s, l) ? num(n(s, l)) : ''}</span>
              </a>
            ))}
          </div>
        ))}
      </nav>
    </Sidebar>
  );
}
