// Feeds (docs/screens.md, "The Feeds table" and "A feed"): every feed with its type,
// counts and health; a feed's own screen with its items and the actions on it.

import { t, num } from '@core/catalog.js';
import { route, navigate } from '@core/router.js';
import { useQuery } from '@core/use-query.js';
import { when, exact } from '@core/time.js';
import { library } from '@core/library.js';
import { trashFeed } from '@core/actions.js';
import { notify } from '@core/notices.js';
import { Icon } from '../components/Icon.jsx';
import { Sidebar, MenuButton } from '../components/Drawer.jsx';
import { CategoryPicker } from '../components/Filing.jsx';
import { fileFeed } from '@core/taxonomy.js';
import { setFeed, unsubscribe, resubscribe, changeFeedType } from '@core/feed-actions.js';
import { feedTypes, platformNamed } from '@core/modules.js';
import { cursorOf } from '@core/older-items.js';
import { ask } from '@core/dialog.js';
import { FeedSettings, FindAddress } from './FeedSettings.jsx';
import { useState } from 'preact/hooks';
import { EmptyState } from '../components/EmptyState.jsx';
import { ItemRow } from '../components/ItemRow.jsx';

/** @param {any} f */
function health(f) {
  if (f.trashedAt) return 'trash';
  if (f.status === 'Paused') return 'paused';
  if (f.errors >= 3) return 'broken';
  if (f.errors > 0) return 'failing';
  return 'ok';
}

export function FeedsScreen() {
  const q = useQuery('feeds.list');
  const cats = useQuery('categories.all');
  // ?q= opens it searched (a site's Feed settings, a fix in Logs, 0.14.2).
  const [search, setSearch] = useState(route.value.query.get('q') ?? '');
  const [only, setOnly] = useState(/** @type {'all' | 'failing' | 'paused' | 'unsubscribed' | 'favorites'} */ ('all'));
  const needle = search.trim().toLowerCase();
  const feeds = /** @type {any[]} */ (q.result.value ?? []).filter((f) => !f.trashedAt)
    .filter((f) => (only === 'all' ? true : only === 'failing' ? f.errors > 0 : only === 'paused' ? f.status === 'Paused' : only === 'unsubscribed' ? f.status === 'Unsubscribed' : !!f.favorite))
    .filter((f) => !needle || String(f.name).toLowerCase().includes(needle) || String(f.url).toLowerCase().includes(needle) || String(f.categoryName ?? '').toLowerCase().includes(needle));
  async function exportOpml() {
    const { writeOpml } = await import('@core/opml.js');
    const rows = /** @type {any[]} */ (cats.result.value ?? []);
    const byKey = new Map(rows.map((c) => [c.key, c]));
    const folderOf = (/** @type {string | null} */ key) => { const out = []; for (let c = key ? byKey.get(key) : null; c; c = c.parentKey ? byKey.get(c.parentKey) : null) out.unshift(c.name); return out; };
    const text = writeOpml(feeds.map((f) => ({ name: f.name, url: f.url, site: f.site, type: f.type, folder: folderOf(f.categoryKey ?? null) })));
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([text], { type: 'text/x-opml' }));
    a.download = 'seymour-subscriptions.opml';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
    library.logEvent('data.exported', { what: t('feeds.title'), file: a.download }, {});
  }
  return (
    <>
    <Sidebar label={t('feeds.title')} title={t('feeds.title')}><nav class="sy-side side__list"><a href="/feeds" class="body" aria-current="page"><span class="sy-side__name">{t('feeds.title')}</span></a><a href="/feeds/health" class="body"><span class="sy-side__name">{t('feeds.health')}</span></a></nav></Sidebar>
    <main class="frame__main" aria-labelledby="screen-title">
      <div class="toolbar">
        <MenuButton />
        <h1 class="screen-title toolbar__title" id="screen-title">{t('feeds.title')} <span class="meta toolbar__count sy-num">{feeds.length ? num(feeds.length) : ''}</span></h1>
        <span class="toolbar__gap" />
        <form class="sy-search items__search" role="search" onSubmit={(e) => e.preventDefault()}><Icon name="search" /><input type="search" class="body" value={search} placeholder={t('feeds.search')} aria-label={t('feeds.search')} onInput={(e) => setSearch(/** @type {HTMLInputElement} */ (e.currentTarget).value)} /></form>
        <span class="sy-select"><select class="body" aria-label={t('feeds.only')} value={only} onChange={(e) => setOnly(/** @type {any} */ (/** @type {HTMLSelectElement} */ (e.currentTarget).value))}>{['all', 'failing', 'paused', 'unsubscribed', 'favorites'].map((o) => <option key={o} value={o}>{t(`feeds.only.${o}`)}</option>)}</select><Icon name="down" /></span>
        {feeds.length > 0 && <button class="sy-btn sy-btn--quiet label" type="button" onClick={exportOpml}><Icon name="share" />{t('feeds.export')}</button>}
        <a class="sy-btn sy-btn--quiet label" href="/add?what=import&back=/feeds"><Icon name="download" />{t('feeds.import')}</a>
        <a class="sy-btn sy-btn--primary label" href="/add?back=/feeds"><Icon name="plus" />{t('items.add')}</a>
      </div>
      <div class="list">
        {q.loading.value ? null : feeds.length === 0 ? (
          <EmptyState icon="feeds" title={t('feeds.empty.title')} text={t('feeds.empty.text')} actions={<><a class="sy-btn sy-btn--primary label" href="/add?back=/feeds">{t('items.empty.addFeed')}</a><a class="sy-btn label" href="/add?what=import&back=/feeds">{t('feeds.import')}</a></>} />
        ) : (
          <table class="sy-table" aria-label={t('feeds.title')}>
            <thead>
              <tr>
                <th class="label">{t('feeds.column.name')}</th>
                <th class="label">{t('feeds.column.type')}</th>
                <th class="label feeds__num">{t('feeds.column.unread')}</th>
                <th class="label feeds__num">{t('feeds.column.items')}</th>
                <th class="label">{t('feeds.column.checked')}</th>
                <th class="label">{t('feeds.column.health')}</th>
              </tr>
            </thead>
            <tbody>
              {feeds.map((f) => (
                <tr key={f.key} class="sy-row" data-type={String(f.type).toLowerCase()} onClick={() => navigate(`/feeds/${encodeURIComponent(f.key)}`)}>
                  <td class="item-title"><a class="items__link" href={`/feeds/${encodeURIComponent(f.key)}`}>{f.name}</a></td>
                  <td class="meta"><span class="sy-type sy-type--bare"><Icon name={`type-${String(f.type).toLowerCase()}`} />{t(`feedType.${f.type}`)}</span></td>
                  <td class="meta sy-num feeds__num">{f.unread ? num(f.unread) : ''}</td>
                  <td class="meta sy-num feeds__num">{num(f.items)}</td>
                  <td class="meta">{f.lastFetchedAt ? when(f.lastFetchedAt) : t('feeds.never')}</td>
                  <td class="meta"><span class={`feeds__health feeds__health--${health(f)}`}>{t(`feeds.health.${health(f)}`)}</span></td>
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

const QUIET_DAYS = 90;

/** Feed health (0.4.13): broken and quiet feeds with their fixes. */
export function FeedHealthScreen() {
  const q = useQuery('feeds.list');
  const feeds = /** @type {any[]} */ (q.result.value ?? []).filter((f) => !f.trashedAt && f.status === 'Active');
  const cutoff = Date.now() - QUIET_DAYS * 24 * 3600_000;
  const isSick = (/** @type {any} */ f) => Boolean(f.errors) || !f.lastSuccessAt || cutoff > Number(f.newestAt ?? 0);
  const sick = feeds.filter(isSick);
  return (
    <>
    <Sidebar label={t('feeds.title')} title={t('feeds.title')}><nav class="sy-side side__list"><a href="/feeds" class="body"><span class="sy-side__name">{t('feeds.title')}</span></a><a href="/feeds/health" class="body" aria-current="page"><span class="sy-side__name">{t('feeds.health')}</span></a></nav></Sidebar>
    <main class="frame__main" aria-labelledby="screen-title">
      <div class="toolbar">
        <MenuButton />
        <h1 class="screen-title toolbar__title" id="screen-title">{t('feeds.health')} <span class="meta toolbar__count sy-num">{sick.length ? num(sick.length) : ''}</span></h1>
      </div>
      <div class="list org">
        <p class="meta muted settings__intro">{t('feeds.health.intro')}</p>
        {q.loading.value ? null : sick.length === 0 ? <EmptyState icon="feeds" title={t('feeds.health.none.title')} text={t('feeds.health.none.text')} /> : (
          <ul class="org__list" aria-label={t('feeds.health')}>
            {sick.map((f) => (
              <li key={f.key} class="org__row health__row" data-type={String(f.type).toLowerCase()}>
                <Icon name={`type-${String(f.type).toLowerCase()}`} />
                <a class="body org__name" href={`/feeds/${encodeURIComponent(f.key)}`}>{f.name}</a>
                <span class={`caption feeds__health feeds__health--${health(f)}`}>{f.errors > 0 ? t('feeds.health.failingRun', { n: f.errors }) : !f.lastSuccessAt ? t('feeds.health.neverFetched') : t('feeds.health.quietSince', { when: f.newestAt ? when(f.newestAt) : t('feeds.never') })}</span>
                <button class="sy-btn sy-btn--quiet label" type="button" onClick={async () => { const r = await library.request('check', { keys: [f.key] }, { write: true }); notify(t('feeds.checkedOne', { name: f.name, n: r.newItems }), { kind: r.failed ? 'warn' : 'ok' }); }}><Icon name="refresh" />{t('feeds.checkNow')}</button>
                {f.errors > 0 && <FindAddress feed={f} />}
                <button class="sy-btn sy-btn--quiet label" type="button" onClick={() => unsubscribe(f.key, f.name, { keepItems: true })}>{t('feeds.unsubscribe')}</button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </main>
    </>
  );
}

export function FeedScreen() {
  const key = route.value.params.key;
  const q = useQuery('feeds.one', { key });
  const items = useQuery('items.feed', { feedKey: key });
  const problems = useQuery('problems.open');
  const f = /** @type {any} */ (q.result.value);
  const rows = /** @type {any[]} */ (items.result.value ?? []);
  const open = /** @type {any[]} */ (problems.result.value ?? []).filter((p) => p.feedKey === key);
  if (q.loading.value) return <main class="frame__main" aria-busy="true" />;
  if (!f) return <main class="frame__main"><EmptyState icon="feeds" title={t('feeds.missing.title')} text={t('feeds.missing.text')} actions={<a class="sy-btn label" href="/feeds">{t('feeds.title')}</a>} /></main>;
  const type = String(f.type).toLowerCase();
  async function checkThis() {
    const r = await library.request('check', { keys: [key] }, { write: true });
    notify(t('feeds.checkedOne', { name: f.name, n: r.newItems }), { kind: r.failed ? 'warn' : 'ok' });
  }
  async function pause() {
    await library.change([{ o: 'set', t: 'Feeds', k: key, v: { Status: f.status === 'Paused' ? 'Active' : 'Paused' } }]);
  }
  const unsubscribed = f.status === 'Unsubscribed';
  // Older items from the feed's platform (10.1.1, 3.10.3): how far a run has got, and the
  // button that starts one again, or carries on one that stopped.
  const older = cursorOf(f.olderCursor);
  const canOlder = !unsubscribed && f.status === 'Active' && !!platformNamed(f.platform);
  async function fetchOlderItems() {
    await library.request('older', { key, fresh: !older }, { write: true });
    notify(t('feeds.older.started', { name: f.name }), { kind: 'ok' });
  }
  return (
    <main class="frame__main" aria-labelledby="screen-title" data-type={type}>
      <div class="toolbar">
        <a class="sy-btn sy-btn--quiet sy-btn--icon" href="/feeds" aria-label={t('reader.back')}><Icon name="back" /></a>
        <h1 class="screen-title toolbar__title" id="screen-title">{f.name}</h1>
        <button class="sy-star sy-btn sy-btn--quiet sy-btn--icon" type="button" aria-pressed={f.favorite ? 'true' : 'false'} aria-label={t('feeds.favorite')} title={t('feeds.favorite')} onClick={() => setFeed(key, { IsFavorite: f.favorite ? 0 : 1 })}><Icon name="star" /></button>
        <span class="toolbar__gap" />
        {!unsubscribed && <button class="sy-btn label" type="button" onClick={checkThis}><Icon name="refresh" />{t('feeds.checkNow')}</button>}
        {canOlder && <button class="sy-btn label" type="button" onClick={fetchOlderItems}><Icon name="download" />{t('feeds.older.fetch')}</button>}
        {!unsubscribed && <button class="sy-btn label" type="button" aria-pressed={f.status === 'Paused' ? 'true' : 'false'} onClick={pause}>{f.status === 'Paused' ? t('feeds.resume') : t('feeds.pause')}</button>}
        {!unsubscribed && <button class="sy-btn label" type="button" onClick={async () => { const keep = await ask({ title: t('feeds.unsubscribe'), text: t('feeds.unsubscribeKeep', { n: f.items }), yes: t('feeds.unsubscribe.keep'), no: t('feeds.unsubscribe.trash') }); await unsubscribe(key, f.name, { keepItems: keep, itemKeys: keep ? [] : rows.map((r) => r.key) }); }}>{t('feeds.unsubscribe')}</button>}
        {unsubscribed && <button class="sy-btn sy-btn--primary label" type="button" onClick={async () => resubscribe(key, f.name, { restoreDeleted: await ask({ title: t('feeds.resubscribe'), text: t('feeds.resubscribeRestore'), yes: t('feeds.resubscribe.restore'), no: t('feeds.resubscribe.carryOn') }) })}><Icon name="plus" />{t('feeds.resubscribe')}</button>}
        <button class="sy-btn sy-btn--danger label" type="button" onClick={async () => { await trashFeed(key, f.name, f.items); navigate('/feeds'); }}><Icon name="trash" />{t('feeds.delete')}</button>
      </div>
      <div class="list">
        <section class="feed__about">
          <dl class="feed__facts meta">
            {unsubscribed && <div><dt>{t('feeds.status')}</dt><dd>{t('feeds.unsubscribedNote')}</dd></div>}
            <div><dt>{t('feeds.column.type')}</dt><dd class="feed__type">
              <span class="sy-select"><select class="body" aria-label={t('feeds.column.type')} value={f.type} onChange={async (e) => {
                const to = /** @type {HTMLSelectElement} */ (e.currentTarget).value;
                if (to === f.type) return;
                const move = rows.length && !(await ask({ title: t('feeds.column.type'), text: t('feeds.typeMoveAll', { n: rows.length }), yes: t('feeds.typeMove.all'), no: t('feeds.typeMove.new') })) ? 'new' : 'all';
                await changeFeedType({ key, name: f.name, from: f.type, to, move, itemKeys: rows.map((r) => r.key) });
              }}>{[...feedTypes().map((ft) => ft.type), ...(feedTypes().some((ft) => ft.type === f.type) ? [] : [f.type])].map((type) => <option key={type} value={type}>{t(`feedType.${type}`)}</option>)}</select><Icon name="down" /></span>
              {f.typeReason && <span class="caption muted feed__reason">{f.typeSource === 'You' ? t('add.youChose') : f.typeReason}</span>}
            </dd></div>
            <div><dt>{t('feeds.address')}</dt><dd class="feed__url"><a href={f.url} target="_blank" rel="noopener noreferrer">{f.url}</a></dd></div>
            {f.site && <div><dt>{t('feeds.site')}</dt><dd><a href={f.site} target="_blank" rel="noopener noreferrer">{f.site}</a></dd></div>}
            <div><dt>{t('feeds.column.items')}</dt><dd class="sy-num">{t('feeds.counts', { items: f.items, unread: f.unread })}</dd></div>
            {canOlder && (older || f.olderFetchedAt) && <div><dt>{t('feeds.older.fetch')}</dt><dd aria-live="polite">{older ? t('feeds.older.fetching', { n: older.count }) : t('feeds.older.done', { when: when(f.olderFetchedAt) })}</dd></div>}
            <div><dt>{t('feeds.column.checked')}</dt><dd>{f.lastFetchedAt ? exact(f.lastFetchedAt) : t('feeds.never')}{f.nextFetchAt ? ` · ${t('feeds.next', { when: when(f.nextFetchAt) })}` : ''}</dd></div>
            {f.trackers > 0 && <div><dt>{t('feeds.trackers')}</dt><dd class="sy-num">{num(f.trackers)}</dd></div>}
            {f.description && <div><dt>{t('feeds.about')}</dt><dd>{f.description}</dd></div>}
            <div><dt>{t('feeds.category')}</dt><dd><CategoryPicker id="feed-filing" value={f.categoryKey ?? null} compact onChange={async (key) => {
              const move = rows.length > 0 && await ask({ title: t('feeds.category'), text: t('feeds.fileExisting', { n: rows.length }), yes: t('feeds.typeMove.all'), no: t('feeds.typeMove.new') });
              await fileFeed(f.key, key, { itemKeys: move ? rows.map((r) => r.key) : [] });
            }} /></dd></div>
          </dl>
          {open.map((p) => (
            <div key={p.id} class={`sy-banner body ${p.level === 'Error' ? 'sy-banner--danger' : ''}`} role="status">
              <Icon name="warn" />
              <span class="sy-banner__text">{t('feeds.problem', { code: p.code, detail: p.detail ?? '' })}</span>
              {/^feed\.(gone|unreachable|not-a-feed)$/.test(p.code) && <FindAddress feed={f} />}
            </div>
          ))}
          <FeedSettings feed={f} />
        </section>
        {rows.length === 0 ? <p class="body muted feed__none">{t('feeds.noItems')}</p> : (
          <table class="sy-table" aria-label={t('items.title')}>
            <tbody>
              {rows.map((row) => <ItemRow key={row.key} row={row} href={`/items/all/${encodeURIComponent(row.key)}`} />)}
            </tbody>
          </table>
        )}
      </div>
    </main>
  );
}
