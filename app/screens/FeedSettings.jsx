// A feed's own settings (0.4.15, 0.4.14, 1.1.2, 0.3.3), with its type's own below them (a
// podcast's playback, 3.5.5), and Find its new address (0.4.13). Keeping its new items
// offline is this device's choice (Feeds.KeepOffline), so it's written on this device only.

import { useEffect, useState } from 'preact/hooks';
import { feedType, loadPart } from '@core/modules.js';
import { t } from '@core/catalog.js';
import { setFeed, updateAddress } from '@core/feed-actions.js';
import { discoverFeeds } from '@core/discover.js';
import { sanitizer$ } from '@core/clean.js';
import { library } from '@core/library.js';
import { route } from '@core/router.js';
import { Icon } from '../components/Icon.jsx';

const INTERVALS = ['', '15', '30', '60', '180', '360', '720', '1440', '0'];

/** The feed type's own settings, loaded the first time a feed of that type shows them. @param {{ feed: any }} props */
function TypeSettings({ feed }) {
  const loader = feedType(feed.type)?.feedSettings;
  const [Part, setPart] = useState(/** @type {any} */ (null));
  useEffect(() => {
    let alive = true;
    setPart(null);
    loadPart(loader).then((p) => { if (alive) setPart(() => p); });
    return () => { alive = false; };
  }, [loader]);
  return Part ? <Part feed={feed} /> : null;
}

/** @param {{ feed: any }} props */
export function FeedSettings({ feed }) {
  const [name, setName] = useState(feed.name);
  const [notes, setNotes] = useState(feed.notes ?? '');
  const [address, setAddress] = useState(feed.url);
  const id = `feed-${feed.key.replace(/\W/g, '')}`;
  // Change the address (feed.refused's fix, 0.14.2) opens here with the address chosen.
  useEffect(() => {
    if (route.value.query.get('edit') !== 'address') return;
    const box = /** @type {HTMLInputElement | null} */ (document.getElementById(`${id}-address`));
    box?.focus();
    box?.select();
  }, [id]);
  const previous = (() => { try { return JSON.parse(feed.previousUrls ?? '[]'); } catch { return []; } })();
  return (
    <details class="feed__settings" open>
      <summary class="label">{t('feeds.settings')}</summary>
      <div class="sy-panel settings__group feed__settingsBody">
        <div class="sy-setting">
          <label class="body" for={`${id}-name`}>{t('feeds.rename')}</label>
          <span class="caption sy-setting__help">{t('feeds.rename.help')}</span>
          <input id={`${id}-name`} class="sy-input body" type="text" value={name} onInput={(e) => setName(/** @type {HTMLInputElement} */ (e.currentTarget).value)} onChange={() => { if (name.trim() && name.trim() !== feed.name) setFeed(feed.key, { Name: name.trim() }); }} />
        </div>
        <div class="sy-setting">
          <label class="body" for={`${id}-address`}>{t('feeds.address')}</label>
          <span class="caption sy-setting__help">{t('feeds.address.help')}</span>
          <input id={`${id}-address`} class="sy-input body" type="url" inputMode="url" spellcheck={false} value={address} onInput={(e) => setAddress(/** @type {HTMLInputElement} */ (e.currentTarget).value)}
            onChange={() => { const next = address.trim(); if (/^https?:\/\/\S+$/i.test(next) && next !== feed.url) updateAddress(feed.key, feed.name, feed.url, next, previous); }} />
        </div>
        <div class="sy-setting">
          <label class="body" for={`${id}-every`}>{t('feeds.checkEvery')}</label>
          <span class="caption sy-setting__help">{t('feeds.checkEvery.help')}</span>
          <span class="sy-select"><select id={`${id}-every`} class="body" value={feed.status === 'Paused' ? '0' : String(feed.checkEvery ?? '')} onChange={(e) => { const v = /** @type {HTMLSelectElement} */ (e.currentTarget).value; setFeed(feed.key, v === '0' ? { Status: 'Paused' } : { CheckEveryMinutes: v ? Number(v) : null, ...(feed.status === 'Paused' ? { Status: 'Active' } : {}) }); }}>
            {INTERVALS.map((m) => <option key={m} value={m}>{t(`feeds.every.${m || 'default'}`)}</option>)}
          </select><Icon name="down" /></span>
        </div>
        <div class="sy-setting">
          <label class="body" for={`${id}-notices`}>{t('feeds.notices')}</label>
          <span class="caption sy-setting__help">{t('feeds.notices.help')}</span>
          <label class="sy-switch" for={`${id}-notices`}><input id={`${id}-notices`} type="checkbox" role="switch" checked={feed.sendNotices === 1} onChange={(e) => setFeed(feed.key, { SendNotices: /** @type {HTMLInputElement} */ (e.currentTarget).checked ? 1 : 0 })} /><span /></label>
        </div>
        <div class="sy-setting">
          <label class="body" for={`${id}-full`}>{t('feeds.fullText')}</label>
          <span class="caption sy-setting__help">{t('feeds.fullText.help')}</span>
          <span class="sy-select"><select id={`${id}-full`} class="body" value={feed.fullText ?? 'Follow setting'} onChange={(e) => setFeed(feed.key, { FullText: /** @type {HTMLSelectElement} */ (e.currentTarget).value })}>
            {['Follow setting', 'Always', 'Never'].map((v) => <option key={v} value={v}>{t(`feeds.fullText.${v.replace(' ', '')}`)}</option>)}
          </select><Icon name="down" /></span>
        </div>
        <div class="sy-setting">
          <label class="body" for={`${id}-offline`}>{t('feeds.keepOffline')}</label>
          <span class="caption sy-setting__help">{t('feeds.keepOffline.help')}</span>
          <label class="sy-switch" for={`${id}-offline`}><input id={`${id}-offline`} type="checkbox" role="switch" checked={feed.keepOffline === 1} onChange={(e) => library.deviceWrite([{ table: 'Feeds', key: feed.key, values: { KeepOffline: /** @type {HTMLInputElement} */ (e.currentTarget).checked ? 1 : 0 } }])} /><span /></label>
        </div>
        <div class="sy-setting sy-setting--tall">
          <label class="body" for={`${id}-notes`}>{t('feeds.notes')}</label>
          <span class="caption sy-setting__help">{t('feeds.notes.help')}</span>
          <textarea id={`${id}-notes`} class="sy-input body add__textarea feed__notes" rows={3} value={notes} onInput={(e) => setNotes(/** @type {HTMLTextAreaElement} */ (e.currentTarget).value)} onChange={() => setFeed(feed.key, { Notes: notes.trim() ? String(sanitizer$().note(notes.trim().replace(/\n/g, '<br>')).html) : null })} />
        </div>
        <TypeSettings feed={feed} />
      </div>
    </details>
  );
}

/** Find its new address (0.4.13): looks on the site, offers what it finds. */
/** @param {{ feed: any }} props */
export function FindAddress({ feed }) {
  const [state, setState] = useState(/** @type {'idle' | 'looking' | 'found' | 'none'} */ ('idle'));
  const [found, setFound] = useState(/** @type {import('@core/discover.js').Found[]} */ ([]));
  // Find its new address from Logs (0.14.2) starts looking as the feed's screen opens.
  useEffect(() => { if (route.value.query.get('find') === '1') look(); }, []);
  async function look() {
    setState('looking');
    // The feed's own site first (where it lives), then the site it names.
    const places = [...new Set([(() => { try { return new URL(feed.url).origin; } catch { return null; } })(), feed.site].filter(Boolean))];
    const seen = new Set([feed.url]);
    /** @type {import('@core/discover.js').Found[]} */ const fresh = [];
    for (const place of places) {
      const r = await discoverFeeds(/** @type {string} */ (place)).catch(() => ({ found: [] }));
      for (const x of r.found) if (!seen.has(x.url)) { seen.add(x.url); fresh.push(x); }
    }
    setFound(fresh);
    setState(fresh.length ? 'found' : 'none');
  }
  const previous = (() => { try { return JSON.parse(feed.previousUrls ?? '[]'); } catch { return []; } })();
  return (
    <span class="feed__find">
      {state !== 'found' && <button class="sy-btn label" type="button" disabled={state === 'looking'} onClick={look}><Icon name="search" />{state === 'looking' ? t('feeds.find.looking') : t('feeds.find')}</button>}
      {state === 'none' && <span class="caption muted">{t('feeds.find.none')}</span>}
      {state === 'found' && found.map((x) => (
        <button key={x.url} class="sy-btn sy-btn--primary label" type="button" onClick={() => updateAddress(feed.key, feed.name, feed.url, x.url, previous)}>{t('feeds.find.use', { title: x.title, n: x.items })}</button>
      ))}
    </span>
  );
}
