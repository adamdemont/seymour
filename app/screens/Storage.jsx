// Settings → Storage (0.3.7 to 0.3.11): what Seymour holds on this device, added up from
// its own files (the library's file and each offline copy's, which the tab in charge
// recounts as this opens), and the space left from the browser's estimate, as a meter in
// the levels you set; protected storage; then every item kept offline with its real size,
// sorted, with quick picks, and removing just the copies or the items too. The storage
// settings follow below it (app/screens/Settings.jsx); Clean up now runs the daily
// housekeeping at once.

import { useEffect, useState } from 'preact/hooks';
import { t, num } from '@core/catalog.js';
import { useQuery } from '@core/use-query.js';
import { runHousekeeping } from '@core/housekeeping.js';
import { notify } from '@core/notices.js';
import { setting } from '@core/settings.js';
import { when, exact } from '@core/time.js';
import { space, levelOf, size, GB, MB, protect, isIPhone, installed, removeCopies, removeItems, deleteCopies, sweepSoon, kept } from '@core/offline.js';
import { library } from '@core/library.js';
import { Icon } from '../components/Icon.jsx';

const TICK = <span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 6 9 17l-5-5" /></svg></span>;
const SORTS = ['largest', 'smallest', 'newest', 'oldest', 'name', 'feed'];
const MONTH = 30 * 86_400_000;

/** @param {any[]} rows @param {string} by */
function sorted(rows, by) {
  const list = [...rows];
  const name = (/** @type {any} */ r) => String(r.name ?? '');
  if (by === 'smallest') list.sort((a, b) => a.bytes - b.bytes);
  else if (by === 'newest') list.sort((a, b) => b.savedAt - a.savedAt);
  else if (by === 'oldest') list.sort((a, b) => a.savedAt - b.savedAt);
  else if (by === 'name') list.sort((a, b) => name(a).localeCompare(name(b)));
  else if (by === 'feed') list.sort((a, b) => String(a.feedName ?? '').localeCompare(String(b.feedName ?? '')) || b.bytes - a.bytes);
  else list.sort((a, b) => b.bytes - a.bytes);
  return list;
}

/** What a copy's kinds say, in words: "Text, images, episode, Word document". */
function kindsOf(/** @type {string} */ kinds) {
  return [...new Set(String(kinds ?? '').split(' ').filter(Boolean))].map((k) => {
    const [kind, format] = k.split(':');
    return kind === 'Download' && format ? t(`download.format.${format}`) : t(`offline.kind.${kind}`);
  }).join(', ');
}

/** Protect Seymour's storage (0.3.11): the browser's answer, or the way to ask; on iPhone, install first. @param {{ persisted: boolean | null, onAsked: (ok: boolean) => void }} props */
function Protection({ persisted, onAsked }) {
  if (persisted) return <p class="meta storage__protect"><Icon name="check" />{t('storage.isProtected')}</p>;
  if (isIPhone() && !installed()) return <p class="meta storage__protect"><Icon name="info" />{t('storage.iphoneInstall')}</p>;
  const asked = setting('storage_protect_asked') === true;
  return (
    <p class="meta storage__protect">
      <Icon name={asked ? 'warn' : 'info'} />
      <span>{asked ? t('storage.notProtected') : t('storage.protectWhy')}</span>
      <button class="sy-btn label" type="button" onClick={async () => { const ok = await protect(); notify(t(`storage.${ok ? 'protected' : 'notProtected'}`), { kind: ok ? 'ok' : 'warn' }); onAsked(ok); }}>{asked ? t('storage.askAgain') : t('storage.protect')}</button>
    </p>
  );
}

export function StoragePanel() {
  const counts = useQuery('storage.counts');
  const summary = useQuery('offline.summary');
  const list = useQuery('offline.list');
  const c = /** @type {any} */ (counts.result.value ?? {});
  const s = /** @type {any} */ (summary.result.value ?? {});
  const [estimate, setEstimate] = useState(/** @type {Awaited<ReturnType<typeof space>> | undefined} */ (undefined));
  const refresh = () => space().then(setEstimate);
  // Recount from the files themselves as the screen opens, then ask the browser what's free.
  useEffect(() => { sweepSoon().finally(refresh); }, []);
  useEffect(() => { refresh(); }, [s.files, s.library]);
  // Google Fonts kept on the device (0.8.7, v0.5) are Seymour's too.
  const [fontBytes, setFontBytes] = useState(0);
  useEffect(() => { if (typeof caches !== 'undefined') caches.has('seymour.fonts').then((has) => (has ? import('@core/fonts.js').then((m) => m.keptBytes()).then(setFontBytes) : null)).catch(() => {}); }, []);
  const own = (s.library ?? c.bytes ?? 0) + (s.files ?? 0) + fontBytes;
  const free = estimate?.free ?? 0;
  const level = estimate ? levelOf(free) : null;
  const share = estimate ? Math.min(100, Math.round((own / Math.max(1, own + free)) * 100)) : 0;
  // The list (0.3.7): sorted, quick picks, ticked rows, and what removing them frees.
  const rows = /** @type {any[]} */ (list.result.value ?? []);
  void kept.value;
  const [by, setBy] = useState('largest');
  const [picked, setPicked] = useState(/** @type {Set<string>} */ (new Set()));
  const [feed, setFeed] = useState('');
  const shown = sorted(rows, by);
  const chosen = shown.filter((r) => picked.has(r.key));
  const chosenBytes = chosen.reduce((n, r) => n + (r.bytes ?? 0), 0);
  const pick = (/** @type {(r: any) => boolean} */ test) => setPicked(new Set(shown.filter(test).map((r) => r.key)));
  const toggle = (/** @type {string} */ k) => { const n = new Set(picked); if (n.has(k)) n.delete(k); else n.add(k); setPicked(n); };
  const feeds = [...new Map(rows.filter((r) => r.feedKey).map((r) => [r.feedKey, r.feedName])).entries()].sort((a, b) => String(a[1]).localeCompare(String(b[1])));
  const trashIds = async () => /** @type {any[]} */ (await library.query('offline.trash')).flatMap((r) => String(r.ids).split(',').map(Number));
  return (
    <section class="storage" aria-labelledby="storage-title">
      <h2 class="section-title" id="storage-title">{t('storage.title')}</h2>
      <div class={`sy-panel storage__meter sy-meter${level ? ` sy-meter--${level}` : ''}`}>
        <div class="sy-meter__head">
          <span class="label">{t('storage.uses', { size: size(own) })}</span>
          {level && <span class="sy-meter__level label"><Icon name={level === 'ok' ? 'check' : 'warn'} />{t(`storage.level.${level}`, { red: t('storage.gb', { n: Number(setting('storage_red_gb')) || 1 }) })}</span>}
        </div>
        <div class="sy-meter__bar storage__bar" role="meter" aria-valuemin={0} aria-valuemax={100} aria-valuenow={share} aria-label={t('storage.meterLabel')} aria-valuetext={t('storage.meterText', { used: size(own), free: size(free) })}><span style={`width:${share}%`} /></div>
        <p class="body">{estimate ? t('storage.free', { free: size(free) }) : estimate === null ? t('storage.level.unknown') : '…'}</p>
        {estimate && free < GB && <p class="body storage__warning"><Icon name="warn" />{t('storage.warning', { free: size(free) })}</p>}
        <ul class="caption muted storage__parts">
          <li>{t('storage.library', { size: s.library ? size(s.library) : '…', items: num(c.items ?? 0), trashed: num(c.trashed ?? 0), logs: num((c.logs ?? 0) + (c.requests ?? 0)) })}</li>
          <li>{t('storage.keptLine', { n: s.kept ?? 0, size: size(s.keptBytes ?? 0) })}</li>
          <li>{Number(setting('recent_cache_items')) ? t('storage.cacheLine', { n: s.cached ?? 0, size: size(s.cachedBytes ?? 0) }) : t('storage.cacheOff')}</li>
          {fontBytes > 0 && <li>{t('storage.fontsLine', { size: size(fontBytes) })}</li>}
          {(s.trashed ?? 0) > 0 && <li>{t('storage.trashLine', { n: s.trashed, size: size(s.trashedBytes ?? 0) })} <button class="sy-btn sy-btn--link caption" type="button" onClick={async () => { await deleteCopies(await trashIds()); refresh(); }}>{t('storage.trashFree')}</button></li>}
        </ul>
        <div class="add__actions">
          <button class="sy-btn label" type="button" onClick={async () => { const r = await runHousekeeping(); notify(t('storage.cleaned', { items: r.cleaned, trash: r.emptied }), { kind: 'ok' }); refresh(); }}><Icon name="refresh" />{t('storage.cleanNow')}</button>
        </div>
        <Protection persisted={estimate ? estimate.persisted : null} onAsked={() => refresh()} />
      </div>

      <div class="storage__offline">
        <div class="toolbar storage__head">
          <h3 class="label" id="offline-title">{t('storage.offlineTitle')} <span class="meta muted sy-num">{t('storage.offlineCount', { n: rows.length, size: size(rows.reduce((n, r) => n + (r.bytes ?? 0), 0)) })}</span></h3>
          <span class="toolbar__gap" />
          {rows.length > 1 && <label class="caption storage__sort">{t('storage.sort')}<span class="sy-select"><select class="body" value={by} onChange={(e) => setBy(/** @type {HTMLSelectElement} */ (e.currentTarget).value)}>{SORTS.map((o) => <option key={o} value={o}>{t(`storage.sort.${o}`)}</option>)}</select><Icon name="down" /></span></label>}
        </div>
        {rows.length === 0 ? <p class="meta muted">{t('storage.offlineNone')}</p> : (
          <>
            <div class="storage__picks" role="group" aria-label={t('storage.picks')}>
              <span class="caption muted">{t('storage.picks')}</span>
              <button class="sy-btn sy-btn--quiet label" type="button" onClick={() => pick((r) => r.bytes > 100 * MB)}>{t('storage.pick.big')}</button>
              <button class="sy-btn sy-btn--quiet label" type="button" onClick={() => pick((r) => !!r.read)}>{t('storage.pick.read')}</button>
              <button class="sy-btn sy-btn--quiet label" type="button" onClick={() => pick((r) => Date.now() - r.savedAt > MONTH)}>{t('storage.pick.old')}</button>
              {feeds.length > 0 && <span class="sy-select"><select class="body" aria-label={t('storage.pick.feed')} value={feed} onChange={(e) => { const k = /** @type {HTMLSelectElement} */ (e.currentTarget).value; setFeed(k); if (k) pick((r) => r.feedKey === k); }}>
                <option value="">{t('storage.pick.feed')}</option>
                {feeds.map(([k, name]) => <option key={k} value={k}>{name}</option>)}
              </select><Icon name="down" /></span>}
            </div>
            {chosen.length > 0 && (
              <div class="bulk storage__bulk" role="toolbar" aria-label={t('bulk.label')}>
                <span class="label sy-num">{t('storage.selected', { n: chosen.length, size: size(chosenBytes) })}</span>
                <button class="sy-btn sy-btn--quiet label" type="button" onClick={() => setPicked(new Set())}>{t('bulk.clear')}</button>
                <span class="toolbar__gap" />
                <button class="sy-btn label" type="button" onClick={async () => { await removeCopies(chosen.map((r) => r.key)); setPicked(new Set()); }}><Icon name="offline" />{t('storage.removeCopies')}</button>
                <button class="sy-btn sy-btn--danger label" type="button" onClick={async () => { await removeItems(chosen.map((r) => r.key), chosenBytes); setPicked(new Set()); }}><Icon name="trash" />{t('storage.removeItems')}</button>
              </div>
            )}
            <table class="sy-table storage__table" aria-labelledby="offline-title">
              <thead>
                <tr>
                  <th class="trash__pick"><label class="sy-check"><input type="checkbox" aria-label={t('bulk.selectAll')} checked={chosen.length === shown.length} onChange={(e) => setPicked(/** @type {HTMLInputElement} */ (e.currentTarget).checked ? new Set(shown.map((r) => r.key)) : new Set())} />{TICK}</label></th>
                  <th class="label">{t('feeds.column.name')}</th>
                  <th class="label storage__kinds">{t('storage.column.kept')}</th>
                  <th class="label storage__when">{t('storage.column.saved')}</th>
                  <th class="label storage__size">{t('storage.column.size')}</th>
                </tr>
              </thead>
              <tbody>
                {shown.map((r) => (
                  <tr key={r.key} class="sy-row" aria-selected={picked.has(r.key) ? 'true' : 'false'}>
                    <td class="trash__pick"><label class="sy-check"><input type="checkbox" aria-label={r.name} checked={picked.has(r.key)} onChange={() => toggle(r.key)} />{TICK}</label></td>
                    <td class="item-title"><a href={`/items/offline/${encodeURIComponent(r.key)}`}>{r.name}</a>{r.feedName && <span class="caption muted storage__feed"> {r.feedName}</span>}
                      {r.failed > 0 ? <span class="caption storage__state storage__state--failed"> {t('offline.failed')}</span> : r.waiting > 0 ? <span class="caption muted storage__state"> {t('offline.saving')}</span> : null}</td>
                    <td class="meta storage__kinds">{kindsOf(r.kinds)}</td>
                    <td class="meta storage__when" title={exact(r.savedAt)}>{when(r.savedAt)}</td>
                    <td class="meta sy-num storage__size">{size(r.bytes)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </>
        )}
      </div>
    </section>
  );
}
