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
  const feeds = /** @type {any[]} */ (q.result.value ?? []).filter((f) => !f.trashedAt);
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
    <Sidebar label={t('feeds.title')} title={t('feeds.title')}><div class="sy-side side__list" /></Sidebar>
    <main class="frame__main" aria-labelledby="screen-title">
      <div class="toolbar">
        <MenuButton />
        <h1 class="screen-title toolbar__title" id="screen-title">{t('feeds.title')} <span class="meta toolbar__count sy-num">{feeds.length ? num(feeds.length) : ''}</span></h1>
        <span class="toolbar__gap" />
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
  return (
    <main class="frame__main" aria-labelledby="screen-title" data-type={type}>
      <div class="toolbar">
        <a class="sy-btn sy-btn--quiet sy-btn--icon" href="/feeds" aria-label={t('reader.back')}><Icon name="back" /></a>
        <h1 class="screen-title toolbar__title" id="screen-title">{f.name}</h1>
        <span class="toolbar__gap" />
        <button class="sy-btn label" type="button" onClick={checkThis}><Icon name="refresh" />{t('feeds.checkNow')}</button>
        <button class="sy-btn label" type="button" aria-pressed={f.status === 'Paused' ? 'true' : 'false'} onClick={pause}>{f.status === 'Paused' ? t('feeds.resume') : t('feeds.pause')}</button>
        <button class="sy-btn sy-btn--danger label" type="button" onClick={async () => { await trashFeed(key, f.name, f.items); navigate('/feeds'); }}><Icon name="trash" />{t('feeds.delete')}</button>
      </div>
      <div class="list">
        <section class="feed__about">
          <dl class="feed__facts meta">
            <div><dt>{t('feeds.column.type')}</dt><dd><span class="sy-type sy-type--bare"><Icon name={`type-${type}`} />{t(`feedType.${f.type}`)}</span>{f.typeReason && <span class="caption muted feed__reason"> · {f.typeSource === 'You' ? t('add.youChose') : f.typeReason}</span>}</dd></div>
            <div><dt>{t('feeds.address')}</dt><dd class="feed__url"><a href={f.url} target="_blank" rel="noopener noreferrer">{f.url}</a></dd></div>
            {f.site && <div><dt>{t('feeds.site')}</dt><dd><a href={f.site} target="_blank" rel="noopener noreferrer">{f.site}</a></dd></div>}
            <div><dt>{t('feeds.column.items')}</dt><dd class="sy-num">{t('feeds.counts', { items: f.items, unread: f.unread })}</dd></div>
            <div><dt>{t('feeds.column.checked')}</dt><dd>{f.lastFetchedAt ? exact(f.lastFetchedAt) : t('feeds.never')}{f.nextFetchAt ? ` · ${t('feeds.next', { when: when(f.nextFetchAt) })}` : ''}</dd></div>
            {f.trackers > 0 && <div><dt>{t('feeds.trackers')}</dt><dd class="sy-num">{num(f.trackers)}</dd></div>}
            {f.description && <div><dt>{t('feeds.about')}</dt><dd>{f.description}</dd></div>}
            <div><dt>{t('feeds.category')}</dt><dd><CategoryPicker id="feed-filing" value={f.categoryKey ?? null} compact onChange={async (key) => {
              const move = rows.length > 0 && confirm(t('feeds.fileExisting', { n: rows.length }));
              await fileFeed(f.key, key, { itemKeys: move ? rows.map((r) => r.key) : [] });
            }} /></dd></div>
          </dl>
          {open.map((p) => (
            <div key={p.id} class={`sy-banner body ${p.level === 'Error' ? 'sy-banner--danger' : ''}`} role="status">
              <Icon name="warn" />
              <span class="sy-banner__text">{t('feeds.problem', { code: p.code, detail: p.detail ?? '' })}</span>
            </div>
          ))}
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
