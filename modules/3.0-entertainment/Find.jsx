// Find a title (3.0.2): words, an ISBN or a pasted link, asked of each of the section's
// sources (a tab each when there are several; arrow keys move between them). Each result
// shows its cover, maker and year, and either the list it's already on or Add to, which
// puts it on a list straight away.

import { useEffect, useRef, useState } from 'preact/hooks';
import { t } from '../../core/catalog.js';
import { useQuery } from '../../core/use-query.js';
import { loadPart } from '../../core/modules.js';
import { serviceUsable } from '../../core/services.js';
import { notify } from '../../core/notices.js';
import { Icon } from '../../app/components/Icon.jsx';
import { Cover } from './Cover.jsx';
import { LISTS, addTitle, listName, listOf } from './titles.js';
import { normalizeFeedUrl } from '../../core/checker.js';

/** @typedef {import('../../core/modules.js').TitleSectionPlug} Section */
/** @typedef {import('../../core/modules.js').TitleSourcePlug} Source */
/** @typedef {import('../../core/modules.js').FoundTitle} FoundTitle */
/** @typedef {{ state: 'looking' | 'done' | 'failed', rows: FoundTitle[] }} Found */

/** A feed's address as the library keeps it, or the address as it was when that fails. */
const feedAddress = (/** @type {string} */ url) => { try { return normalizeFeedUrl(url); } catch { return url; } };

/** @param {{ section: Section, words: string, onClose: () => void }} props */
export function FindTitle({ section, words, onClose }) {
  const [sources, setSources] = useState(/** @type {Source[] | null} */ (null));
  const [results, setResults] = useState(/** @type {Record<string, Found>} */ ({}));
  const [tab, setTab] = useState('');
  const mine = useQuery('titles.found', { section: section.section });
  // A title you have, by its source's id, or a feed's by its address (a podcast found again).
  /** @type {Map<string, any>} */ const have = new Map();
  for (const r of /** @type {any[]} */ (mine.result.value ?? [])) { have.set(`${r.source}\n${r.sourceId}`, r); if (r.feedUrl) have.set(`url\n${r.feedUrl}`, r); }
  const had = (/** @type {Source} */ s, /** @type {FoundTitle} */ f) => have.get(s.feeds ? `url\n${feedAddress(f.url ?? f.sourceId)}` : `${s.id}\n${f.sourceId}`) ?? null;
  const asked = useRef('');
  useEffect(() => {
    let alive = true;
    const now = `${section.section}\n${words}`;
    asked.current = now;
    (async () => {
      // A source shows only when its service is on in Connections and not paused (0.11).
      const ready = (await Promise.all(section.sources.map(async (s) => (!s.service || (await serviceUsable(s.service)) ? s : null)))).filter((s) => s !== null);
      if (!alive) return;
      setSources(ready);
      setTab((cur) => (ready.some((s) => s.id === cur) ? cur : ready[0]?.id ?? ''));
      setResults(Object.fromEntries(ready.map((s) => [s.id, /** @type {Found} */ ({ state: 'looking', rows: [] })])));
      for (const s of ready) {
        loadPart(s.run).then((part) => (part ? part.search(words) : Promise.reject(new Error('no source'))))
          .then((rows) => { if (asked.current === now) setResults((r) => ({ ...r, [s.id]: { state: 'done', rows } })); })
          .catch(() => { if (asked.current === now) setResults((r) => ({ ...r, [s.id]: { state: 'failed', rows: [] } })); });
      }
    })();
    return () => { alive = false; };
  }, [section.section, words]);
  if (!sources) return <p class="body find__status" role="status">{t('entertainment.find.looking', { words })}</p>;
  const close = <button class="sy-btn sy-btn--quiet sy-btn--icon" type="button" aria-label={t('entertainment.find.close')} onClick={onClose}><Icon name="close" /></button>;
  if (!sources.length) {
    return (
      <section class="find sy-panel" aria-labelledby="find-title">
        <div class="find__head"><h2 class="section-title" id="find-title">{t('entertainment.find.title', { words })}</h2>{close}</div>
        <div class="sy-banner sy-banner--danger body" role="alert"><Icon name="warn" /><span class="sy-banner__text">{t('entertainment.find.noSources')}</span><a class="sy-btn label" href="/settings/connections">{t('entertainment.find.openConnections')}</a></div>
      </section>
    );
  }
  const move = (/** @type {KeyboardEvent} */ e) => {
    const i = sources.findIndex((s) => s.id === tab);
    const to = e.key === 'ArrowRight' ? i + 1 : e.key === 'ArrowLeft' ? i - 1 : e.key === 'Home' ? 0 : e.key === 'End' ? sources.length - 1 : null;
    if (to === null) return;
    e.preventDefault();
    const next = sources[(to + sources.length) % sources.length];
    setTab(next.id);
    /** @type {HTMLElement | null} */ (document.getElementById(`find-tab-${next.id}`))?.focus();
  };
  const shown = results[tab];
  const source = sources.find((s) => s.id === tab) ?? sources[0];
  return (
    <section class="find sy-panel" aria-labelledby="find-title">
      <div class="find__head"><h2 class="section-title" id="find-title">{t('entertainment.find.title', { words })}</h2>{close}</div>
      {sources.length > 1 && (
        <div class="sy-seg find__sources" role="tablist" aria-label={t('entertainment.find.sources')} onKeyDown={move}>
          {sources.map((s) => (
            <button key={s.id} id={`find-tab-${s.id}`} type="button" role="tab" class="label" aria-selected={tab === s.id ? 'true' : 'false'} aria-controls="find-panel" tabIndex={tab === s.id ? 0 : -1} onClick={() => setTab(s.id)}>
              {s.label()}{results[s.id]?.state === 'done' ? ` (${results[s.id].rows.length})` : ''}
            </button>
          ))}
        </div>
      )}
      <div id="find-panel" role={sources.length > 1 ? 'tabpanel' : undefined} aria-labelledby={sources.length > 1 ? `find-tab-${tab}` : undefined}>
        {shown?.state === 'looking' && <p class="body find__status" role="status">{t('entertainment.find.looking', { words })}</p>}
        {shown?.state === 'failed' && <p class="body find__status" role="status">{t('entertainment.find.failed', { source: source.label() })}</p>}
        {shown?.state === 'done' && !shown.rows.length && <p class="body find__status" role="status">{t('entertainment.find.none', { words })}</p>}
        {shown?.state === 'done' && shown.rows.length > 0 && (
          <>
            {sources.length === 1 && <p class="caption muted find__from">{t('entertainment.find.from', { source: source.label() })}</p>}
            <ul class="find__list">
              {shown.rows.map((r) => <Result key={r.sourceId} section={section} source={source} found={r} had={had(source, r)} />)}
            </ul>
          </>
        )}
      </div>
    </section>
  );
}

/** @param {{ section: Section, source: Source, found: FoundTitle, had: any }} props */
function Result({ section, source, found, had }) {
  const [busy, setBusy] = useState(false);
  const id = `find-add-${source.id}-${found.sourceId}`.replace(/[^\w-]/g, '_');
  const list = had ? listOf(had.status) : null;
  const href = had ? `/entertainment/${section.slug}/title/${encodeURIComponent(had.key)}` : null;
  async function add(/** @type {string} */ to) {
    if (!to) return;
    setBusy(true);
    try {
      const key = await addTitle({ section: section.section, source: source.id, found, list: /** @type {any} */ (to), feeds: !!source.feeds });
      notify(t('entertainment.notice.added', { name: found.name, list: listName(section, /** @type {any} */ (to)) }), { kind: 'ok', href: `/entertainment/${section.slug}/title/${encodeURIComponent(key)}`, hrefLabel: t('entertainment.notice.open') });
    } catch (e) {
      notify(String(/** @type {any} */ (e)?.message ?? e), { kind: 'warn' });
    } finally { setBusy(false); }
  }
  return (
    <li class="find__found">
      <Cover src={found.imageUrl} name={found.name} size="small" />
      <div class="find__about">
        <div class="item-title">{href ? <a href={href}>{found.name}</a> : found.name}</div>
        <div class="meta find__meta">
          {found.creator && <span>{found.creator}</span>}
          {found.releaseDate && <span class="sy-num">{String(found.releaseDate).slice(0, 4)}</span>}
          {found.line && <span>{found.line}</span>}
        </div>
      </div>
      {had ? (
        <a class="sy-btn sy-btn--quiet label find__on" href={href ?? undefined}><Icon name="check" />{list ? t('entertainment.find.onList', { list: listName(section, list) }) : t('entertainment.find.have')}</a>
      ) : (
        <span class="sy-select find__add">
          <select id={id} class="body" disabled={busy} aria-label={t('entertainment.find.addTo', { name: found.name })} value="" onChange={(e) => add(/** @type {HTMLSelectElement} */ (e.currentTarget).value)}>
            <option value="">{t('entertainment.find.addToShort')}</option>
            {LISTS.map((l) => <option key={l} value={l}>{listName(section, l)}</option>)}
          </select>
          <Icon name="down" />
        </span>
      )}
    </li>
  );
}
