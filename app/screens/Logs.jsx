// Logs (docs/logs.md): Needs attention first, each problem with its tip and fix
// buttons; then the timeline. Words come from the log catalog, so the logbook and the
// screen can't disagree.

import { t } from '@core/catalog.js';
import { useQuery } from '@core/use-query.js';
import { library } from '@core/library.js';
import { when, exact } from '@core/time.js';
import { setting } from '@core/settings.js';
import { render, help } from '../../db/log-catalog.js';
import { Icon } from '../components/Icon.jsx';
import { Sidebar, MenuButton } from '../components/Drawer.jsx';
import { route, navigate } from '@core/router.js';
import { syncNow, reconnect } from '@core/sync.js';
import { LEVELS, AREAS } from '../../db/log-catalog.js';
import { protect, retryCopies, downloadDialog } from '@core/offline.js';

const VIEWS = ['attention', 'workedAround', 'timeline'];
/** The fix buttons this version can carry out (db/log-catalog.js names them). */
const FIXES = ['check-now', 'open-feed', 'sync-now', 'reconnect', 'sync-settings', 'open-storage', 'retry-download', 'redownload', 'request-protection', 'save-to-device', 'open-original', 'continue-older-items'];
import { EmptyState } from '../components/EmptyState.jsx';

const parse = (/** @type {string | null} */ s) => { try { return s ? JSON.parse(s) : {}; } catch { return {}; } };

/** @param {{ p: any }} props */
function Problem({ p }) {
  const params = parse(p.params);
  const h = help(p.code, params);
  const danger = p.level === 'Error';
  async function fix(/** @type {string} */ action) {
    if (action === 'check-now') await library.request('check', p.feedKey ? { keys: [p.feedKey] } : { all: true }, { write: true });
    else if (action === 'open-feed' && p.feedKey) location.assign(`/feeds/${encodeURIComponent(p.feedKey)}`);
    else if (action === 'sync-now') await syncNow();
    else if (action === 'reconnect') { if (!(await reconnect())) navigate('/settings/data'); }
    else if (action === 'sync-settings') navigate('/settings/data');
    // Offline and downloads (0.3): an item's problem names it in its subject (item:<key>).
    else if (action === 'open-storage') navigate('/settings/storage');
    else if (action === 'request-protection') await protect();
    else if (action === 'retry-download' || action === 'redownload') {
      const key = String(p.subject ?? '').startsWith('item:') ? String(p.subject).slice(5) : null;
      const rows = key ? await library.query('offline.forItem', { key }) : await library.query('offline.files');
      await retryCopies(rows.filter((/** @type {any} */ r) => r.status === 'Failed' && (key || r.error === 'cleared') && !r.trashedAt).map((/** @type {any} */ r) => r.id));
    } else if (action === 'save-to-device' && String(p.subject ?? '').startsWith('item:')) downloadDialog.value = { key: String(p.subject).slice(5), where: 'device' };
    // An item's own page, in a new tab (a video that can't play inside Seymour opens on YouTube).
    else if (action === 'open-original' && String(p.subject ?? '').startsWith('item:')) {
      const row = await library.query('items.one', { key: String(p.subject).slice(5) });
      if (row?.url) open(row.url, '_blank', 'noopener,noreferrer');
    } else if (action === 'continue-older-items' && p.feedKey) await library.request('older', { key: p.feedKey }, { write: true });
  }
  return (
    <div class={`sy-problem ${danger ? 'sy-problem--danger' : 'sy-problem--warn'}`}>
      <div class="sy-problem__head caption">
        <span class="sy-problem__level label"><Icon name="warn" />{t(`logs.level.${p.level}`)}</span>
        <span class="sy-problem__area">{p.area}</span>
        {p.feedKey && <a class="sy-problem__area" href={`/feeds/${encodeURIComponent(p.feedKey)}`}>{p.feedName}</a>}
        <span class="sy-problem__since" title={exact(p.firstAt)}>{t('logs.since', { when: when(p.firstAt), n: p.count })}</span>
      </div>
      <p class="sy-problem__msg body">{render(p.code, { ...params, phase: 'opened' })}</p>
      {h?.tip && <p class="sy-problem__tip meta">{h.tip}</p>}
      {p.detail && <p class="caption muted logs__detail">{p.detail}</p>}
      <div class="sy-problem__actions">
        {(h?.fixes ?? []).filter((/** @type {any} */ f) => FIXES.includes(f.action)).map((/** @type {any} */ f) => <button key={f.action} class="sy-btn label" type="button" onClick={() => fix(f.action)}>{f.label}</button>)}
        <span class="sy-gap" />
        <button class="sy-btn sy-btn--quiet label" type="button" onClick={() => library.request('logDismiss', { problemId: p.id }, { write: true })}>{t('logs.dismiss')}</button>
        <button class="sy-btn sy-btn--quiet label" type="button" onClick={() => library.request('logClose', { problemId: p.id }, { write: true })}>{t('logs.close')}</button>
      </div>
    </div>
  );
}

export function LogsScreen() {
  const debug = setting('log_level') === 'Debug';
  const view = VIEWS.includes(route.value.params.key ?? '') ? /** @type {string} */ (route.value.params.key) : 'attention';
  const level = LEVELS.includes(/** @type {any} */ (route.value.query.get('level'))) ? route.value.query.get('level') : null;
  const area = AREAS.includes(/** @type {any} */ (route.value.query.get('area'))) ? route.value.query.get('area') : null;
  const problems = useQuery('problems.open');
  const logs = useQuery('logs.recent', { debug: debug || level === 'Debug', level, area });
  const allOpen = /** @type {any[]} */ (problems.result.value ?? []);
  const open = allOpen.filter((p) => (view === 'workedAround' ? p.level === 'Warning' : p.level === 'Error') && (!area || p.area === area));
  const rows = /** @type {any[]} */ (logs.result.value ?? []);
  const link = (/** @type {string} */ v, /** @type {Record<string, string | null>} */ q = {}) => { const qs = new URLSearchParams(); const merged = { level, area, ...q }; for (const [k, val] of Object.entries(merged)) if (val) qs.set(k, val); const str = qs.toString(); return `/logs/${v}${str ? `?${str}` : ''}`; };
  return (
    <>
    <Sidebar label={t('logs.title')} title={t('logs.title')}>
      <nav class="sy-side side__list" aria-label={t('logs.title')}>
        {VIEWS.map((v) => <a key={v} href={link(v)} class="body" aria-current={view === v ? 'page' : undefined}><span class="sy-side__name">{t(`logs.view.${v}`)}</span><span class="sy-count caption sy-num">{v === 'attention' ? (allOpen.filter((p) => p.level === 'Error').length || '') : v === 'workedAround' ? (allOpen.filter((p) => p.level === 'Warning').length || '') : ''}</span></a>)}
        <div class="sy-side__group caption">{t('logs.levels')}</div>
        {LEVELS.map((l) => <a key={l} href={link('timeline', { level: level === l ? null : l })} class="body" aria-current={level === l ? 'page' : undefined}><span class="sy-side__name">{t(`logs.level.${l}`)}</span></a>)}
        <div class="sy-side__group caption">{t('logs.areas')}</div>
        {AREAS.map((a) => <a key={a} href={link(view, { area: area === a ? null : a })} class="body" aria-current={area === a ? 'page' : undefined}><span class="sy-side__name">{a}</span></a>)}
      </nav>
    </Sidebar>
    <main class="frame__main" aria-labelledby="screen-title">
      <div class="toolbar">
        <MenuButton />
        <h1 class="screen-title toolbar__title" id="screen-title">{t('logs.title')}</h1>
        <span class="toolbar__gap" />
        <a class="sy-btn sy-btn--quiet label" href="/settings/logs"><Icon name="settings" />{t('logs.settings')}</a>
      </div>
      <div class="list logs">
        {view !== 'timeline' && (
          <section class="logs__section" aria-labelledby="logs-attention">
            <h2 class="section-title" id="logs-attention">{view === 'workedAround' ? t('logs.workedAround', { n: open.length }) : t('logs.attention', { n: open.length })}</h2>
            {open.length === 0 ? <p class="body muted">{t(`logs.${view === 'workedAround' ? 'nothingWorkedAround' : 'nothingAttention'}`)}</p> : <div class="logs__problems">{open.map((p) => <Problem key={p.id} p={p} />)}</div>}
          </section>
        )}
        {view === 'timeline' && <section class="logs__section" aria-labelledby="logs-timeline">
          <h2 class="section-title" id="logs-timeline">{t('logs.timeline')}{level ? ` · ${t(`logs.level.${level}`)}` : ''}{area ? ` · ${area}` : ''}</h2>
          {logs.loading.value ? null : rows.length === 0 ? (
            <EmptyState icon="logs" title={t('logs.empty.title')} text={t('logs.empty.text')} />
          ) : (
            <ol class="logs__list">
              {rows.map((l) => (
                <li key={l.id} class={`logs__entry logs__entry--${String(l.level).toLowerCase()}`}>
                  <time class="caption muted sy-num logs__time" dateTime={new Date(l.at).toISOString()} title={exact(l.at)}>{when(l.at)}</time>
                  <span class="caption logs__area">{l.area}</span>
                  <span class="body logs__text">{render(l.code, parse(l.params))}{l.count > 1 ? ` ${t('logs.times', { n: l.count })}` : ''}</span>
                  {l.detail && <span class="caption muted logs__detail">{l.detail}</span>}
                </li>
              ))}
            </ol>
          )}
        </section>}
      </div>
    </main>
    </>
  );
}
