// Settings, Advanced (round 17; 12.15): what helps when something goes wrong. Diagnostics
// says which Seymour this is, on what, how full the device is, how big the library is,
// whether it syncs and whether Seymour's server answers; Copy for a report puts it all
// (and the latest problems) on the clipboard as plain text. The developer log lists what
// Seymour recorded, newest first, all of it or only what went wrong. Nothing here leaves
// the device unless you copy or send it. Loads with Settings, Advanced, so the log's
// messages (db/log-catalog.js) don't weigh on Settings.

import { useEffect, useState } from 'preact/hooks';
import { t } from '@core/catalog.js';
import { when } from '@core/time.js';
import { browserWords, versionWords, installed, feedbackHref } from '@core/feedback.js';
import { openFeedback } from './feedback-open.js';
import { render, formatSize } from '@db/log-catalog.js';
import { useQuery } from './library.js';
import { useSync, placeName } from './sync.js';
import { updateReady } from './app-shell.js';
import { say } from './toast.jsx';
import { useWords } from './words.js';

/** Seymour's server, asked if it's there: its answer time, or null when it doesn't answer. */
async function serverAnswers() {
  const ctl = new AbortController();
  const timer = setTimeout(() => ctl.abort(), 6000);
  const t0 = performance.now();
  try {
    const r = await fetch('/api/health', { cache: 'no-store', signal: ctl.signal });
    return r.ok ? Math.round(performance.now() - t0) : null;
  } catch { return null; } finally { clearTimeout(timer); }
}

/** A log entry's message, from the log's own catalog. @param {any} e */
function message(e) {
  let params = {};
  try { params = e.params ? JSON.parse(e.params) : {}; } catch { /* as none */ }
  return render(e.code, params) + (e.detail ? ` (${String(e.detail).slice(0, 300)})` : '');
}

const stamp = (/** @type {number} */ at) => new Date(at).toISOString().slice(0, 16).replace('T', ' ');

export function Diagnostics() {
  const words = useWords('settings');
  const lib = /** @type {any} */ (useQuery('diag.library').result.value);
  const sync = useSync();
  const [problemsOnly, setProblemsOnly] = useState(false);
  const log = /** @type {any[]} */ (useQuery('logs.recent', { problems: problemsOnly, limit: 100 }).result.value ?? []);
  const [storage, setStorage] = useState(/** @type {{ used: number, quota: number, kept: boolean } | null} */ (null));
  const [server, setServer] = useState(/** @type {number | null | undefined} */ (undefined));
  const ask = () => { setServer(undefined); serverAnswers().then(setServer); };
  useEffect(() => {
    ask();
    Promise.all([navigator.storage?.estimate?.() ?? null, navigator.storage?.persisted?.() ?? false])
      .then(([e, kept]) => setStorage(e ? { used: e.usage ?? 0, quota: e.quota ?? 0, kept: Boolean(kept) } : null)).catch(() => setStorage(null));
  }, []);
  if (!words) return null;
  const lines = /** @type {[string, string][]} */ ([
    [t('frame.setting.diag.seymour'), versionWords(__APP_VERSION__, __BUILT_AT__)],
    [t('frame.setting.diag.device'), browserWords(navigator.userAgent) + (installed() ? t('frame.setting.diag.installed') : t('frame.setting.diag.inTab'))],
    [t('frame.setting.diag.storage'), storage ? t(storage.kept ? 'frame.setting.diag.storageKept' : 'frame.setting.diag.storageMay', { used: formatSize(storage.used), quota: formatSize(storage.quota) }) : t('frame.setting.diag.unknown')],
    [t('frame.setting.diag.library'), lib ? t('frame.setting.diag.libraryIs', { items: lib.items, sources: lib.sources, tasks: lib.tasks, journal: lib.journal, problems: lib.problems }) : '…'],
    [t('frame.setting.diag.sync'), sync.connected
      ? [t('frame.setting.diag.syncTo', { place: placeName(sync.folder.provider), library: sync.folder.library }),
        sync.syncedAt ? t('frame.setting.diag.syncedWhen', { when: when(sync.syncedAt) }) : t('frame.setting.diag.notSynced'),
        sync.error ? t('frame.setting.diag.syncError', { code: sync.error.code }) : ''].filter(Boolean).join(' · ')
      : t('frame.setting.diag.syncOff')],
    [t('frame.setting.diag.server'), server === undefined ? t('frame.setting.diag.asking') : server == null ? t('frame.setting.diag.serverNo') : t('frame.setting.diag.serverYes', { ms: server })],
    [t('frame.setting.diag.update'), updateReady.value ? t('frame.setting.diag.updateReady') : t('frame.setting.diag.upToDate')],
  ]);
  const copy = async () => {
    const problems = log.filter((e) => e.level === 'Warning' || e.level === 'Error').slice(0, 20)
      .map((e) => `${stamp(e.at)} ${e.level} ${e.area} ${e.code}${e.n > 1 ? ` ×${e.n}` : ''}: ${message(e)}`);
    const text = [...lines.map(([k, v]) => `${k}: ${v}`), '', t('frame.setting.diag.recentProblems'), ...(problems.length ? problems : [t('frame.setting.diag.none')])].join('\n');
    try { await navigator.clipboard.writeText(text); say(t('frame.setting.diag.copied')); } catch { say(t('frame.setting.diag.cantCopy')); }
  };
  return (
    <>
      <section class="fr-setcard" aria-labelledby="group-diag">
        <h2 class="fr-setcard__title" id="group-diag">{t('frame.setting.diag.title')}</h2>
        <p class="fr-setrow__help">{t('frame.setting.diag.help')}</p>
        <dl class="fr-diag">
          {lines.map(([k, v]) => <div key={k} class="fr-diag__row"><dt>{k}</dt><dd>{v}</dd></div>)}
        </dl>
        <div class="fr-toolbar">
          <button type="button" class="fr-btn fr-btn--primary" onClick={copy}>{t('frame.setting.diag.copy')}</button>
          <button type="button" class="fr-btn" onClick={ask}>{t('frame.setting.diag.askAgain')}</button>
          <a class="fr-btn fr-btn--quiet" href={feedbackHref({ screen: '/settings/advanced', installed: installed() })} onClick={openFeedback('/settings/advanced')}>{t('frame.feedback.send')}</a>
        </div>
      </section>
      <section class="fr-setcard" aria-labelledby="group-log">
        <h2 class="fr-setcard__title" id="group-log">{t('frame.setting.diag.log')}</h2>
        <p class="fr-setrow__help">{t('frame.setting.diag.logHelp', { n: lib?.logs ?? 0 })}</p>
        <label class="fr-check"><input type="checkbox" checked={problemsOnly} onChange={(e) => setProblemsOnly(/** @type {HTMLInputElement} */ (e.currentTarget).checked)} />{t('frame.setting.diag.problemsOnly')}</label>
        {log.length ? (
          <ol class="fr-log" aria-label={t('frame.setting.diag.log')}>
            {log.map((e) => (
              <li key={e.id} class={`fr-log__entry is-${String(e.level).toLowerCase()}`}>
                <span class="fr-log__when fr-num" title={stamp(e.at)}>{when(e.lastAt ?? e.at)}</span>
                <span class="fr-log__level">{e.level}</span>
                <span class="fr-log__area">{e.area}</span>
                <span class="fr-log__text">{message(e)}{e.n > 1 ? ` ×${e.n}` : ''}</span>
              </li>
            ))}
          </ol>
        ) : <p class="fr-hint">{t('frame.setting.diag.logEmpty')}</p>}
      </section>
    </>
  );
}
