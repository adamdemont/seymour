// Calendar feeds (R15 step 6; prototype round 7): the sheet to turn each feed on or off,
// with its link and the ways to subscribe to it, or, without a cloud that can make a link,
// a calendar file to download. app/calendar-feeds.js does the work.

import { useEffect, useRef, useState } from 'preact/hooks';
import { signal } from '@preact/signals';
import { t } from '@core/catalog.js';
import { localDay } from '@core/time.js';
import { Icon } from './Icon.jsx';
import { say } from './toast.jsx';
import { download } from './reading.js';
import { useSync, signInTo } from './sync.js';
import { pref } from './prefs.js';
import { FEEDS, turnOn, turnOff, oneOffFile, subscribeLinks } from './calendar-feeds.js';

export const feedsOpen = signal(false);

/** Clouds that make a link with what Seymour may do: Dropbox once it's asked for one more permission. */
const LINKS = new Set(['google', 'dropbox', 'box']);

export function CalendarFeedsSheet() {
  const ref = useRef(/** @type {HTMLDialogElement | null} */ (null));
  const closing = useRef(0);
  const open = feedsOpen.value;
  const sync = useSync();
  const provider = String(sync.folder?.provider ?? '');
  const canLink = sync.connected && LINKS.has(provider);
  const on = /** @type {Record<string, string>} */ (pref('calendar.feeds') ?? {});
  const [busy, setBusy] = useState(/** @type {string | null} */ (null));
  const [problem, setProblem] = useState(/** @type {string | null} */ (null));
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) { closing.current += 1; d.close(); }
    setProblem(null);
  }, [open]);
  const close = () => { feedsOpen.value = false; };
  const closed = () => { if (closing.current > 0) { closing.current -= 1; return; } feedsOpen.value = false; };
  const toggle = async (/** @type {'tasks' | 'events'} */ which) => {
    setBusy(which); setProblem(null);
    if (on[which]) await turnOff(which);
    else {
      const r = await turnOn(which);
      if ('error' in r) setProblem(r.error);
    }
    setBusy(null);
  };
  const copy = async (/** @type {string} */ url) => { try { await navigator.clipboard.writeText(url); say(t('frame.cal.copied')); } catch { say(t('frame.cal.copyFailed')); } };
  const fileOut = async () => download(`Seymour calendar ${localDay()}.ics`, await oneOffFile(), 'text/calendar');
  return (
    <dialog ref={ref} class="fr-sheet" aria-labelledby="fr-cal-title" onClose={closed} onCancel={close}>
      <div class="fr-sheet__head">
        <h2 class="fr-sheet__title" id="fr-cal-title">{t('frame.cal.title')}</h2>
        <button type="button" class="fr-iconbtn" aria-label={t('frame.close')} onClick={close}><Icon name="close" /></button>
      </div>
      <div class="fr-sheet__body">
        <p>{t('frame.cal.lead')}</p>
        {canLink ? (
          <>
            <ul class="fr-cal-feeds">
              {FEEDS.map((which) => {
                const url = on[which];
                const ways = url ? subscribeLinks(url, t(`frame.cal.name.${which}`)) : null;
                return (
                  <li key={which} class="fr-cal-feed">
                    <div class="fr-setrow">
                      <span class="fr-setrow__text">
                        <span class="fr-setrow__label">{t(`frame.cal.feed.${which}`)}</span>
                        <span class="fr-setrow__help">{t(`frame.cal.feedHelp.${which}`)}</span>
                      </span>
                      <button type="button" class={url ? 'fr-btn fr-btn--quiet' : 'fr-btn'} aria-pressed={Boolean(url)} disabled={busy !== null} onClick={() => toggle(which)}>
                        {busy === which ? t('frame.cal.working') : url ? t('frame.cal.turnOff') : t('frame.cal.turnOn')}
                      </button>
                    </div>
                    {url && ways && (
                      <div class="fr-cal-link">
                        <label class="fr-cal-field">
                          <span class="fr-label">{t('frame.cal.link')}</span>
                          <input class="fr-input" type="url" readOnly value={url} onFocus={(e) => /** @type {HTMLInputElement} */ (e.currentTarget).select()} />
                        </label>
                        <div class="fr-toolbar">
                          <button type="button" class="fr-btn fr-btn--quiet" onClick={() => copy(url)}>{t('frame.cal.copy')}</button>
                          <a class="fr-btn fr-btn--quiet" href={ways.google} target="_blank" rel="noopener noreferrer">{t('frame.cal.addGoogle')}</a>
                          <a class="fr-btn fr-btn--quiet" href={ways.apple}>{t('frame.cal.addApple')}</a>
                          <a class="fr-btn fr-btn--quiet" href={ways.outlook} target="_blank" rel="noopener noreferrer">{t('frame.cal.addOutlook')}</a>
                        </div>
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
            {problem === 'scope' && (
              <div class="fr-cal-more" role="alert">
                <p>{t('frame.cal.scope')}</p>
                <button type="button" class="fr-btn fr-btn--primary" onClick={() => signInTo('dropbox', 'sharing')}>{t('frame.cal.scopeGo')}</button>
              </div>
            )}
            {problem && problem !== 'scope' && <p class="fr-error" role="alert">{t('frame.cal.failed')}</p>}
            <p class="fr-hint">{t('frame.cal.anyone')}</p>
            {provider === 'dropbox' && !Object.keys(on).length && <p class="fr-hint">{t('frame.cal.dropboxFirst')}</p>}
          </>
        ) : (
          <>
            <p class="fr-hint">{sync.connected ? t('frame.cal.noLink', { place: t(`frame.sync.place.${provider || 'folder'}`) }) : t('frame.cal.noCloud')}</p>
            <div class="fr-toolbar"><button type="button" class="fr-btn fr-btn--primary" onClick={fileOut}>{t('frame.cal.download')}</button></div>
          </>
        )}
      </div>
    </dialog>
  );
}
