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
        {(h?.fixes ?? []).filter((/** @type {any} */ f) => ['check-now', 'open-feed'].includes(f.action)).map((/** @type {any} */ f) => <button key={f.action} class="sy-btn label" type="button" onClick={() => fix(f.action)}>{f.label}</button>)}
        <span class="sy-gap" />
        <button class="sy-btn sy-btn--quiet label" type="button" onClick={() => library.request('logDismiss', { problemId: p.id }, { write: true })}>{t('logs.dismiss')}</button>
        <button class="sy-btn sy-btn--quiet label" type="button" onClick={() => library.request('logClose', { problemId: p.id }, { write: true })}>{t('logs.close')}</button>
      </div>
    </div>
  );
}

export function LogsScreen() {
  const debug = setting('log_level') === 'Debug';
  const problems = useQuery('problems.open');
  const logs = useQuery('logs.recent', { debug });
  const open = /** @type {any[]} */ (problems.result.value ?? []);
  const rows = /** @type {any[]} */ (logs.result.value ?? []);
  return (
    <>
    <Sidebar label={t('logs.title')} title={t('logs.title')}><div class="sy-side side__list" /></Sidebar>
    <main class="frame__main" aria-labelledby="screen-title">
      <div class="toolbar">
        <MenuButton />
        <h1 class="screen-title toolbar__title" id="screen-title">{t('logs.title')}</h1>
        <span class="toolbar__gap" />
        <a class="sy-btn sy-btn--quiet label" href="/settings/logs"><Icon name="settings" />{t('logs.settings')}</a>
      </div>
      <div class="list logs">
        {open.length > 0 && (
          <section class="logs__section" aria-labelledby="logs-attention">
            <h2 class="section-title" id="logs-attention">{t('logs.attention', { n: open.length })}</h2>
            <div class="logs__problems">{open.map((p) => <Problem key={p.id} p={p} />)}</div>
          </section>
        )}
        <section class="logs__section" aria-labelledby="logs-timeline">
          <h2 class="section-title" id="logs-timeline">{t('logs.timeline')}</h2>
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
        </section>
      </div>
    </main>
    </>
  );
}
