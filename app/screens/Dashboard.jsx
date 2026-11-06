// The Dashboard (docs/screens.md, "Dashboard"; 0.9): a one-sentence summary, then the
// widgets, every one under the same time range and category (0.9.2); a bar or a cell
// opens the matching items. Widgets show, hide and reorder from Customize (0.9.3), kept
// on this device. Charts are plain bars drawn with CSS, so nothing is fetched.

import { useState } from 'preact/hooks';
import { t, num, firstDayOfWeek } from '@core/catalog.js';
import { route, navigate } from '@core/router.js';
import { useQuery } from '@core/use-query.js';
import { setting, setSetting } from '@core/settings.js';
import { colorOf } from '@core/taxonomy.js';
import { when, dayLabel, hourLabel } from '@core/time.js';

/** The days of the week (0 is Sunday) from the first one, as General settings or the device say (0.12.2). */
export const weekdays = () => { const first = firstDayOfWeek() % 7; return Array.from({ length: 7 }, (_, i) => (first + i) % 7); };
import { hrefFor } from '../components/Filters.jsx';
import { CategoryPicker } from '../components/Filing.jsx';
import { Sidebar, MenuButton } from '../components/Drawer.jsx';
import { Icon } from '../components/Icon.jsx';
import { EmptyState } from '../components/EmptyState.jsx';
import { Chart, MEASURES, GROUPINGS, STYLES } from '../components/Chart.jsx';
import { library } from '@core/library.js';
import { randomKey } from '@db/keys.js';
import { between } from '@core/position.js';
import { askText } from '@core/dialog.js';
import { notify } from '@core/notices.js';

const DAY = 24 * 3600_000;
const RANGES = /** @type {const} */ ([['7', 7], ['30', 30], ['90', 90], ['365', 365], ['all', 0]]);
export const WIDGETS = ['activity', 'byCategory', 'byFeed', 'byType', 'heatmap', 'progress', 'authors', 'attention', 'favorites', 'problems'];

/** @param {{ title: string, id: string, children: import('preact').ComponentChildren, empty?: boolean }} props */
function Widget({ title, id, children, empty = false }) {
  return (
    <section class="widget sy-panel" aria-labelledby={`w-${id}`} data-widget={id}>
      <h2 class="label widget__title" id={`w-${id}`}>{title}</h2>
      {empty ? <p class="caption muted">{t('dashboard.widget.empty')}</p> : children}
    </section>
  );
}

/** Horizontal bars; each opens somewhere. @param {{ rows: { label: string, value: number, href?: string, color?: string | null, sub?: string }[] }} props */
function Bars({ rows }) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  return (
    <ul class="bars">
      {rows.map((r) => (
        <li key={r.label} class="bars__row">
          <a class="bars__label body" href={r.href ?? '#'} onClick={(e) => { if (!r.href) e.preventDefault(); }}>{r.label}</a>
          <span class="bars__track"><span class="bars__fill" style={`width:${Math.round((r.value / max) * 100)}%;${r.color ? `background:${r.color}` : ''}`} /></span>
          <span class="caption sy-num bars__value">{num(r.value)}{r.sub ? <span class="muted"> {r.sub}</span> : null}</span>
        </li>
      ))}
    </ul>
  );
}

export function DashboardScreen() {
  const rangeKey = /** @type {string} */ (RANGES.some(([k]) => k === route.value.query.get('range')) ? route.value.query.get('range') : '30');
  const days = RANGES.find(([k]) => k === rangeKey)?.[1] ?? 30;
  // Stable within the day, so the queries don't re-run on every render.
  const startOfToday = new Date().setHours(0, 0, 0, 0);
  const from = days ? startOfToday - (days - 1) * DAY : 0;
  const categoryKey = route.value.query.get('category') || null;
  const params = { from, categoryKey };
  const go = (/** @type {Record<string, string | null>} */ patch) => { const q = new URLSearchParams(route.value.query); for (const [k, v] of Object.entries(patch)) { if (v) q.set(k, v); else q.delete(k); } navigate(`/dashboard?${q}`); };
  const summary = useQuery('dashboard.summary', { since: startOfToday });
  const activity = useQuery('dashboard.activity', params);
  const byCategory = useQuery('dashboard.byCategory', params);
  const byFeed = useQuery('dashboard.byFeed', params);
  const byType = useQuery('dashboard.byType', params);
  const heatmap = useQuery('dashboard.heatmap', params);
  const authors = useQuery('dashboard.authors', params);
  const progress = useQuery('dashboard.progress', params);
  const favorites = useQuery('dashboard.favorites');
  const feeds = useQuery('feeds.list');
  const problems = useQuery('problems.open');
  const cats = useQuery('categories.all');
  const charts = useQuery('dashboard.charts');
  const [newChart, setNewChart] = useState(/** @type {{ measure: string, grouping: string, style: string } | null} */ (null));
  const catRows = /** @type {any[]} */ (cats.result.value ?? []);
  const sm = /** @type {any} */ (summary.result.value ?? {});
  const [customizing, setCustomizing] = useState(false);
  const order = /** @type {string[]} */ (Array.isArray(setting('dashboard_widgets')) ? setting('dashboard_widgets') : WIDGETS);
  const hidden = new Set(WIDGETS.filter((w) => !order.includes(w)));
  const move = (/** @type {string} */ w, /** @type {number} */ dir) => { const i = order.indexOf(w); const j = i + dir; if (i < 0 || j < 0 || j >= order.length) return; const next = [...order]; [next[i], next[j]] = [next[j], next[i]]; setSetting('dashboard_widgets', next); };
  const toggle = (/** @type {string} */ w) => setSetting('dashboard_widgets', hidden.has(w) ? [...order, w] : order.filter((x) => x !== w));
  const itemsHref = (/** @type {Record<string, any>} */ extra) => hrefFor({ categoryKey, from: from ? new Date(from).toISOString().slice(0, 10) : null, ...extra });
  const act = /** @type {any[]} */ (activity.result.value ?? []);
  const pr = /** @type {any} */ (progress.result.value ?? {});
  const heat = /** @type {any[]} */ (heatmap.result.value ?? []);
  const heatMax = Math.max(1, ...heat.map((h) => h.items));
  const attention = /** @type {any[]} */ (feeds.result.value ?? []).filter((f) => !f.trashedAt && f.status === 'Active' && f.errors > 0);
  const empty = !activity.loading.value && act.length === 0 && !(sm.unread > 0);

  /** @type {Record<string, () => import('preact').JSX.Element>} */ const draw = {
    activity: () => <Widget id="activity" title={t('dashboard.w.activity')} empty={!act.length}>
      <div class="activity" role="group" aria-label={t('dashboard.w.activity')}>
        {act.slice(-60).map((d) => { const max = Math.max(1, ...act.map((x) => x.published)); const said = `${dayLabel(d.day)}: ${t('dashboard.published', { n: d.published })}, ${t('dashboard.read', { n: d.read })}`; return (
          <a key={d.day} class="activity__day" href={itemsHref({ from: d.day, until: d.day })} title={said} aria-label={said}>
            <span class="activity__bar" style={`height:${Math.round((d.published / max) * 100)}%`}><span class="activity__read" style={`height:${d.published ? Math.round((d.read / d.published) * 100) : 0}%`} /></span>
          </a>
        ); })}
      </div>
      <p class="caption muted">{t('dashboard.activity.legend')}</p>
    </Widget>,
    byCategory: () => <Widget id="byCategory" title={t('dashboard.w.byCategory')} empty={!(byCategory.result.value ?? []).length}>
      <Bars rows={/** @type {any[]} */ (byCategory.result.value ?? []).map((r) => ({ label: r.name || t('items.uncategorized'), value: r.items, sub: r.unread ? t('dashboard.unreadOf', { n: r.unread }) : '', color: r.key ? colorOf(r.key, catRows) : null, href: r.key ? itemsHref({ categoryKey: r.key }) : itemsHref({}) }))} />
    </Widget>,
    byFeed: () => <Widget id="byFeed" title={t('dashboard.w.byFeed')} empty={!(byFeed.result.value ?? []).length}>
      <Bars rows={/** @type {any[]} */ (byFeed.result.value ?? []).map((r) => ({ label: r.name, value: r.items, sub: r.unread ? t('dashboard.unreadOf', { n: r.unread }) : '', href: itemsHref({ feedKey: r.key }) }))} />
    </Widget>,
    byType: () => <Widget id="byType" title={t('dashboard.w.byType')} empty={!(byType.result.value ?? []).length}>
      <Bars rows={/** @type {any[]} */ (byType.result.value ?? []).map((r) => ({ label: t(`type.${r.type}`), value: r.items, sub: r.unread ? t('dashboard.unreadOf', { n: r.unread }) : '', href: itemsHref({ type: r.type }) }))} />
    </Widget>,
    heatmap: () => <Widget id="heatmap" title={t('dashboard.w.heatmap')} empty={!heat.length}>
      <div class="heat" role="img" aria-label={t('dashboard.w.heatmap')}>
        {weekdays().map((wd) => (
          <div key={wd} class="heat__row"><span class="caption muted heat__day">{t(`dashboard.weekday.${wd}`)}</span>
            {Array.from({ length: 24 }, (_, h) => { const cell = heat.find((x) => x.weekday === wd && x.hour === h); const v = cell?.items ?? 0; return <span key={h} class="heat__cell" style={`opacity:${v ? 0.2 + 0.8 * (v / heatMax) : 0.06}`} title={`${t(`dashboard.weekday.${wd}`)} ${hourLabel(h)} — ${num(v)}`} />; })}
          </div>
        ))}
      </div>
    </Widget>,
    progress: () => <Widget id="progress" title={t('dashboard.w.progress')} empty={!pr.items}>
      <div class="progress"><div class="storage__bar"><span style={`width:${pr.items ? Math.round((pr.read / pr.items) * 100) : 0}%`} /></div>
        <p class="body">{t('dashboard.progress.text', { read: num(pr.read ?? 0), items: num(pr.items ?? 0), pct: pr.items ? Math.round((pr.read / pr.items) * 100) : 0 })}</p>
        <p class="caption muted">{t('dashboard.progress.more', { favorites: num(pr.favorites ?? 0), saved: num(pr.saved ?? 0) })}</p></div>
    </Widget>,
    authors: () => <Widget id="authors" title={t('dashboard.w.authors')} empty={!(authors.result.value ?? []).length}>
      <Bars rows={/** @type {any[]} */ (authors.result.value ?? []).map((r) => ({ label: r.author, value: r.items, href: itemsHref({ author: r.author }) }))} />
    </Widget>,
    attention: () => <Widget id="attention" title={t('dashboard.w.attention')} empty={!attention.length}>
      <ul class="widget__list">{attention.map((f) => <li key={f.key} class="body"><a href={`/feeds/${encodeURIComponent(f.key)}`}>{f.name}</a> <span class="caption muted">{t('feeds.health.failingRun', { n: f.errors })}</span></li>)}</ul>
      <a class="sy-btn sy-btn--quiet label" href="/feeds/health">{t('feeds.health')}</a>
    </Widget>,
    favorites: () => <Widget id="favorites" title={t('dashboard.w.favorites')} empty={!(favorites.result.value ?? []).length}>
      <ul class="widget__list">{/** @type {any[]} */ (favorites.result.value ?? []).map((i) => <li key={i.key} class="body"><a href={`/items/favorites/${encodeURIComponent(i.key)}`}>{i.name}</a> <span class="caption muted">{i.feedName}</span></li>)}</ul>
    </Widget>,
    problems: () => <Widget id="problems" title={t('dashboard.w.problems')} empty={!(problems.result.value ?? []).length}>
      <ul class="widget__list">{/** @type {any[]} */ (problems.result.value ?? []).slice(0, 6).map((p) => <li key={p.id} class="body"><a href="/logs">{p.feedName ?? p.area}</a> <span class="caption muted">{p.code} · {when(p.lastAt)}</span></li>)}</ul>
    </Widget>,
  };

  return (
    <>
      <Sidebar label={t('rail.dashboard')} title={t('rail.dashboard')}>
        <nav class="sy-side side__list" aria-label={t('rail.dashboard')}>
          <div class="sy-side__group caption">{t('dashboard.range')}</div>
          {RANGES.map(([k]) => <a key={k} href={`/dashboard?range=${k}${categoryKey ? `&category=${encodeURIComponent(categoryKey)}` : ''}`} class="body" aria-current={rangeKey === k ? 'page' : undefined}><span class="sy-side__name">{t(`dashboard.range.${k}`)}</span></a>)}
          <div class="sy-side__group caption">{t('dashboard.jumps')}</div>
          <a href="/items/unread" class="body"><span class="sy-side__name">{t('items.unread')}</span><span class="sy-count caption sy-num">{sm.unread ? num(sm.unread) : ''}</span></a>
          <a href="/items/halfFinished" class="body"><span class="sy-side__name">{t('items.halfFinished')}</span></a>
          <a href="/feeds/health" class="body"><span class="sy-side__name">{t('dashboard.failingFeeds')}</span><span class="sy-count caption sy-num">{sm.failing ? num(sm.failing) : ''}</span></a>
        </nav>
      </Sidebar>
      <main class="frame__main" aria-labelledby="screen-title">
        <div class="toolbar">
          <MenuButton />
          <h1 class="screen-title toolbar__title" id="screen-title">{t('rail.dashboard')}</h1>
          <span class="toolbar__gap" />
          <label class="label filters__field"><span>{t('filters.category')}</span><CategoryPicker id="dash-category" value={categoryKey} compact onChange={(k) => go({ category: k })} /></label>
          <button class="sy-btn sy-btn--quiet label" type="button" onClick={() => setNewChart(newChart ? null : { measure: 'items', grouping: 'category', style: 'bars' })}><Icon name="plus" />{t('dashboard.newChart')}</button>
          <button class="sy-btn sy-btn--quiet label" type="button" aria-pressed={customizing ? 'true' : 'false'} onClick={() => setCustomizing(!customizing)}><Icon name="settings" />{t('dashboard.customize')}</button>
        </div>
        <div class="list dashboard">
          <p class="section-title dashboard__summary">{t('dashboard.summary', { today: num(sm.newToday ?? 0), unread: num(sm.unread ?? 0), problems: sm.problems ?? 0 })}</p>
          {customizing && (
            <div class="sy-panel dashboard__customize">
              {WIDGETS.map((w) => (
                <div key={w} class="dashboard__customRow">
                  <label class="sy-switch"><input type="checkbox" role="switch" checked={!hidden.has(w)} aria-label={t(`dashboard.w.${w}`)} onChange={() => toggle(w)} /><span /></label>
                  <span class="body">{t(`dashboard.w.${w}`)}</span>
                  <button class="sy-btn sy-btn--quiet sy-btn--icon" type="button" aria-label={t('organize.up')} disabled={hidden.has(w)} onClick={() => move(w, -1)}><Icon name="up" /></button>
                  <button class="sy-btn sy-btn--quiet sy-btn--icon" type="button" aria-label={t('organize.down')} disabled={hidden.has(w)} onClick={() => move(w, 1)}><Icon name="down" /></button>
                </div>
              ))}
            </div>
          )}
          {newChart && (
            <form class="sy-panel dashboard__newChart" onSubmit={async (e) => {
              e.preventDefault();
              const name = await askText({ title: t('dashboard.newChart'), label: t('dashboard.chartName'), yes: t('dashboard.addChart') });
              if (!name) return;
              const rows = /** @type {any[]} */ (charts.result.value ?? []);
              await library.change([{ o: 'put', t: 'DashboardWidgets', k: randomKey(), v: { WidgetType: 'chart', Name: name, Definition: JSON.stringify(newChart), Position: between(rows.map((r) => r.position).sort().at(-1) ?? '', ''), IsVisible: 1, CreatedAt: Date.now() } }]);
              notify(t('dashboard.chartAdded', { name }), { kind: 'ok' });
              setNewChart(null);
            }}>
              <span class="label">{t('dashboard.newChart')}</span>
              {/** @type {const} */ ([['measure', MEASURES], ['grouping', GROUPINGS], ['style', STYLES]]).map(([k, opts]) => (
                <label key={k} class="label filters__field"><span>{t(`dashboard.chart.${k}`)}</span><span class="sy-select"><select class="body" value={/** @type {any} */ (newChart)[k]} onChange={(e) => setNewChart({ ...newChart, [k]: /** @type {HTMLSelectElement} */ (e.currentTarget).value })}>{opts.map((o) => <option key={o} value={o}>{t(`dashboard.chart.${k}.${o}`)}</option>)}</select><Icon name="down" /></span></label>
              ))}
              <div class="dashboard__chartPreview"><Chart definition={newChart} from={from} categoryKey={categoryKey} /></div>
              <div class="add__actions"><button class="sy-btn sy-btn--primary label" type="submit"><Icon name="plus" />{t('dashboard.addChart')}</button><button class="sy-btn sy-btn--quiet label" type="button" onClick={() => setNewChart(null)}>{t('rules.cancel')}</button></div>
            </form>
          )}
          {empty ? <EmptyState icon="dashboard" title={t('dashboard.empty.title')} text={t('dashboard.empty.text')} actions={<a class="sy-btn sy-btn--primary label" href="/add">{t('items.empty.addFeed')}</a>} /> : (
            <div class="widgets">
              {order.filter((w) => draw[w]).map((w) => <div key={w}>{draw[w]()}</div>)}
              {/** @type {any[]} */ (charts.result.value ?? []).filter((c) => c.visible).map((c) => {
                /** @type {{ measure: string, grouping: string, style: string }} */ let def;
                try { def = JSON.parse(c.definition); } catch { return null; }
                return (
                  <div key={c.key}><section class="widget sy-panel" aria-labelledby={`w-${c.key}`} data-widget={`chart:${c.key}`}>
                    <h2 class="label widget__title" id={`w-${c.key}`}>{c.name} <button class="sy-btn sy-btn--quiet sy-btn--icon widget__remove" type="button" aria-label={t('organize.delete')} onClick={() => library.change([{ o: 'del', t: 'DashboardWidgets', k: c.key }])}><Icon name="close" /></button></h2>
                    <Chart definition={def} from={from} categoryKey={categoryKey} />
                  </section></div>
                );
              })}
            </div>
          )}
        </div>
      </main>
    </>
  );
}
