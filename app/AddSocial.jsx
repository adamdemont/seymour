// Add, for Social (modules/social.md, Add; 9.6; R7 step 4): follow an account by its handle
// or profile's address (@name@server, name.bsky.social, a profile link), a hashtag, a
// Bluesky feed, list or starter pack (its accounts, each to tick), a Tumblr blog or tag, a
// Pinterest board, a Nostr key, or any feed a bridge you host makes; the account shown
// first, with its bio and how often it posts, and its boosts and replies switches. Accounts
// by name (Bluesky's and a Mastodon server's search). Add one post from its link. Import who
// you follow from a Mastodon export or a Bluesky handle. What can't be followed says why.

import { useEffect, useState } from 'preact/hooks';
import { t } from '@core/catalog.js';
import * as store from '@db/v2/store.js';
import { library } from './library.js';
import { storeNew, noteChecked, checkDue } from './checker.js';
import { navigate } from './router.js';
import { ItemText } from './components/ItemText.jsx';
import { socialAddress, candidateAt, accountsNamed, blueskyFollows, mastodonFollows, postAt, networkOf } from './social-finder.js';
import { accountPath, postPath } from './screens/Social.jsx';

/** @typedef {import('./social-finder.js').Candidate} Candidate */
/** @typedef {import('./social-finder.js').Someone} Someone */
/** @typedef {import("./social-finder.js").Getter} Getter */

const NOT_HERE = ['tiktok', 'linkedin', 'snapchat', 'instagram', 'facebook', 'substackNotes', 'telegram', 'x'];

/** Follows what was shown, with its switches, and brings what it holds now. @param {Candidate} c @param {{ boosts: boolean, replies: boolean }} o */
export async function followCandidate(c, o) {
  const now = Date.now();
  const s = await store.followSource({ section: 'Social', kind: c.kind, name: c.name, address: c.address, format: c.format, website: c.bioBase ?? undefined,
    platform: c.network, imageUrl: c.avatar ?? undefined, now });
  const options = { ...(o.boosts ? {} : { boosts: false }), ...(o.replies ? {} : { replies: false }) };
  await library.change([...s.changes, ...(Object.keys(options).length ? store.editSource(s.key, { options }) : [])]);
  const added = await storeNew({ key: s.key, section: 'social', kind: c.kind, name: c.name, address: c.address, platform: c.network }, c.feed, now);
  await noteChecked(s.key, c.result, now);
  return { key: s.key, name: c.name, added };
}

/** Follows several accounts at once; their posts come with the next check. @param {(Someone & { boosts?: boolean })[]} list */
export async function followMany(list) {
  const now = Date.now();
  /** @type {any[]} */ const changes = [];
  for (const p of list) {
    const s = await store.followSource({ section: 'Social', kind: 'Account', name: p.name || p.handle, address: p.address, format: 'RSS', platform: networkOf(p.address),
      imageUrl: p.avatar ?? undefined, now });
    changes.push(...s.changes, ...(p.boosts === false ? store.editSource(s.key, { options: { boosts: false } }) : []));
  }
  if (changes.length) await library.change(changes);
  checkDue().catch(() => 0);
  return list.length;
}

/** Those of some accounts you don't follow yet. @param {Someone[]} list */
async function notYet(list) {
  const known = await Promise.all(list.map((p) => library.query('frame.sourceByAddress', { address: p.address })));
  return list.filter((_, i) => !known[i]);
}

/** Accounts to tick, all ticked to start, and Follow the ticked ones. @param {{ people: Someone[], onFollow: (list: Someone[]) => void, busy: boolean, label: string }} props */
function Ticks({ people, onFollow, busy, label }) {
  const [off, setOff] = useState(/** @type {Set<string>} */ (new Set()));
  const chosen = people.filter((p) => !off.has(p.address));
  return (
    <div class="fr-social-ticks">
      <ul class="fr-rows" aria-label={label}>
        {people.map((p) => (
          <li key={p.address} class="fr-rows__row">
            <label class="fr-social-tick">
              <input type="checkbox" checked={!off.has(p.address)} onChange={(e) => {
                const n = new Set(off); if (/** @type {HTMLInputElement} */ (e.currentTarget).checked) n.delete(p.address); else n.add(p.address); setOff(n);
              }} />
              {p.avatar ? <img class="fr-social-tick__pic" src={p.avatar} alt="" width={28} height={28} loading="lazy" referrerPolicy="no-referrer" /> : null}
              <span class="fr-rows__body"><span class="fr-rows__title">{p.name || p.handle}</span>{p.name ? <span class="fr-rows__meta">{p.handle}</span> : null}</span>
            </label>
          </li>
        ))}
      </ul>
      <div class="fr-toolbar">
        <button type="button" class="fr-btn fr-btn--primary" disabled={busy || !chosen.length} onClick={() => onFollow(chosen)}>{t('frame.addSocial.followN', { n: chosen.length })}</button>
      </div>
    </div>
  );
}

/** Following them done: how many, and Done. @param {{ n: number, onClose: () => void }} props */
function Followed({ n, onClose }) {
  return (
    <div class="fr-sheet__body" role="status">
      <p class="fr-sheet__lead">{t('frame.addSocial.followedN', { n })}</p>
      <p class="fr-hint">{t('frame.addSocial.comingSoon')}</p>
      <div class="fr-toolbar"><button type="button" class="fr-btn fr-btn--primary" onClick={onClose}>{t('frame.add.close')}</button></div>
    </div>
  );
}

/** @param {{ onClose: () => void, start?: string, onPost: (url: string) => void }} props */
export function FollowSocial({ onClose, start = '', onPost }) {
  const [text, setText] = useState(start);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(/** @type {string | null} */ (null));
  const [found, setFound] = useState(/** @type {Candidate | null} */ (null));
  const [pack, setPack] = useState(/** @type {{ name: string | null, accounts: Someone[] } | null} */ (null));
  const [named, setNamed] = useState(/** @type {any[] | null} */ (null));
  const [boosts, setBoosts] = useState(true);
  const [replies, setReplies] = useState(true);
  const [already, setAlready] = useState(/** @type {string | null} */ (null));
  const [done, setDone] = useState(/** @type {{ key: string, name: string, added: number } | null} */ (null));
  const [many, setMany] = useState(0);
  const clear = () => { setError(null); setFound(null); setPack(null); setNamed(null); setAlready(null); };
  const show = async (/** @type {string} */ address) => {
    setBusy(true);
    clear();
    try {
      const known = /** @type {any} */ (await library.query('frame.sourceByAddress', { address }));
      if (known) { setAlready(known.key); return; }
      const r = await candidateAt(address);
      if ('error' in r) setError(r.error);
      else if ('pack' in r) setPack({ ...r.pack, accounts: await notYet(r.pack.accounts) });
      else { setFound(r.candidate); setBoosts(true); setReplies(true); }
    } catch (e) { console.error('Add', e); setError('unreachable'); } finally { setBusy(false); }
  };
  const submit = async (/** @type {Event} */ e) => {
    e.preventDefault();
    const raw = text.trim();
    if (!raw) return;
    const at = socialAddress(raw);
    if (at && 'error' in at) { clear(); setError(`no.${at.error}`); return; }
    if (at && 'post' in at) { onPost(at.post); return; }
    if (at) { await show(at.address); return; }
    if (/^https?:\/\//i.test(raw) || /^[\w-]+(\.[\w-]+)+\//.test(raw)) { await show(/^https?:/i.test(raw) ? raw : `https://${raw}`); return; }
    // A name: accounts by that name on Bluesky and Mastodon.
    setBusy(true);
    clear();
    try {
      const people = await accountsNamed(raw);
      setNamed(people);
      if (!people.length) setError('noNames');
    } catch { setError('unreachable'); } finally { setBusy(false); }
  };
  useEffect(() => { if (start) submit(new Event('submit')); }, []);
  const follow = async () => {
    if (!found) return;
    setBusy(true);
    try { setDone(await followCandidate(found, { boosts, replies })); } catch (e) { console.error('Add', e); setError('unreachable'); } finally { setBusy(false); }
  };
  if (done) {
    return (
      <div class="fr-sheet__body" role="status">
        <p class="fr-sheet__lead">{t('frame.add.done', { name: done.name, section: t('frame.section.social') })}</p>
        <p class="fr-hint">{t('frame.add.came', { n: done.added })}</p>
        <div class="fr-toolbar">
          <button type="button" class="fr-btn fr-btn--primary" onClick={onClose}>{t('frame.add.close')}</button>
          <button type="button" class="fr-btn" onClick={() => { onClose(); navigate(accountPath(done.key)); }}>{t('frame.addSocial.openAccount')}</button>
        </div>
      </div>
    );
  }
  if (many) return <Followed n={many} onClose={onClose} />;
  const account = found?.kind === 'Account';
  return (
    <div class="fr-sheet__body">
      <p class="fr-hint">{t('frame.addSocial.lead')}</p>
      <form class="fr-addform" onSubmit={submit}>
        <input class="fr-input" type="text" autoComplete="off" autoCapitalize="off" spellcheck={false} value={text} placeholder={t('frame.addSocial.placeholder')}
          aria-label={t('frame.addSocial.what')} aria-describedby={error ? 'fr-addsocial-error' : undefined} onInput={(e) => setText(/** @type {HTMLInputElement} */ (e.currentTarget).value)} />
        <button type="submit" class="fr-btn fr-btn--primary" disabled={busy}>{busy ? t('frame.add.finding') : t('frame.add.find')}</button>
      </form>
      {error && <p class="fr-error" id="fr-addsocial-error" role="alert">{t(`frame.addSocial.error.${error}`)}</p>}
      {already && (
        <div class="fr-card"><p class="fr-card__text">{t('frame.addSocial.already')}</p>
          <div class="fr-toolbar"><button type="button" class="fr-btn" onClick={() => { onClose(); navigate(accountPath(already)); }}>{t('frame.addSocial.openAccount')}</button></div></div>
      )}
      {found && (
        <section class="fr-social-found" aria-labelledby="fr-social-found">
          <div class="fr-account__who">
            {found.avatar ? <img class="fr-account__avatar" src={found.avatar} alt="" width={56} height={56} loading="lazy" referrerPolicy="no-referrer" /> : null}
            <div>
              <p class="fr-rows__title" id="fr-social-found">{found.name}</p>
              <p class="fr-hint">{[found.handle, found.network, t(`frame.addSocial.kind.${found.kind}`), found.followers != null ? t('frame.account.followers', { n: found.followers }) : null,
                t('frame.addSocial.perWeek', { n: found.perWeek })].filter(Boolean).join(' · ')}</p>
            </div>
          </div>
          {found.bio ? <ItemText html={found.bio} base={found.bioBase} class="fr-account__bio" /> : null}
          {account && (
            <>
              <label class="fr-setrow">
                <span class="fr-setrow__text"><span class="fr-setrow__label">{t('frame.account.boosts')}</span></span>
                <input type="checkbox" role="switch" class="fr-switch" checked={boosts} onChange={(e) => setBoosts(/** @type {HTMLInputElement} */ (e.currentTarget).checked)} />
              </label>
              <label class="fr-setrow">
                <span class="fr-setrow__text"><span class="fr-setrow__label">{t('frame.account.replies')}</span></span>
                <input type="checkbox" role="switch" class="fr-switch" checked={replies} onChange={(e) => setReplies(/** @type {HTMLInputElement} */ (e.currentTarget).checked)} />
              </label>
            </>
          )}
          <div class="fr-toolbar"><button type="button" class="fr-btn fr-btn--primary" disabled={busy} onClick={follow}>{t('frame.add.follow')}</button></div>
        </section>
      )}
      {pack && (
        <section aria-labelledby="fr-social-pack">
          <p class="fr-rows__title" id="fr-social-pack">{t('frame.addSocial.pack', { name: pack.name ?? '', n: pack.accounts.length })}</p>
          {pack.accounts.length ? <Ticks people={pack.accounts} busy={busy} label={t('frame.addSocial.packLabel')} onFollow={async (list) => { setBusy(true); setMany(await followMany(list)); setBusy(false); }} />
            : <p class="fr-hint">{t('frame.addSocial.packAll')}</p>}
        </section>
      )}
      {named && named.length > 0 && (
        <ul class="fr-rows" aria-label={t('frame.addSocial.namedLabel')}>
          {named.map((p) => (
            <li key={p.address} class="fr-rows__row">
              {p.avatar ? <img class="fr-social-tick__pic" src={p.avatar} alt="" width={28} height={28} loading="lazy" referrerPolicy="no-referrer" /> : null}
              <div class="fr-rows__body"><p class="fr-rows__title">{p.name || p.handle}</p><p class="fr-rows__meta">{[p.handle, p.network, p.bio].filter(Boolean).join(' · ')}</p></div>
              <button type="button" class="fr-btn" disabled={busy} onClick={() => show(p.address)}>{t('frame.addSocial.see')}</button>
            </li>
          ))}
        </ul>
      )}
      <details class="fr-social-not">
        <summary class="fr-link">{t('frame.addSocial.notHere')}</summary>
        <ul class="fr-hint">{NOT_HERE.map((k) => <li key={k}>{t(`frame.addSocial.error.no.${k}`)}</li>)}</ul>
        <p class="fr-hint">{t('frame.addSocial.bridge')}</p>
      </details>
    </div>
  );
}

/** One post from its link, kept without following its account. @param {{ onClose: () => void, start?: string }} props */
export function AddSocialPost({ onClose, start = '' }) {
  const [text, setText] = useState(start);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(/** @type {string | null} */ (null));
  const [got, setGot] = useState(/** @type {any} */ (null));
  const [done, setDone] = useState(/** @type {string | null} */ (null));
  const fetchIt = async (/** @type {Event | null} */ e) => {
    e?.preventDefault();
    if (!text.trim()) return;
    setBusy(true); setError(null); setGot(null);
    try { const r = await postAt(text.trim()); if ('error' in r) setError(r.error); else setGot(r.fetched); } catch { setError('unreachable'); } finally { setBusy(false); }
  };
  useEffect(() => { if (start) fetchIt(null); }, []);
  const keep = async () => {
    const a = await store.addPost(got, Date.now());
    await library.change(a.changes);
    setDone(a.key);
  };
  if (done) {
    return (
      <div class="fr-sheet__body" role="status">
        <p class="fr-sheet__lead">{t('frame.addSocial.postKept')}</p>
        <div class="fr-toolbar">
          <button type="button" class="fr-btn fr-btn--primary" onClick={() => { onClose(); navigate(postPath(done)); }}>{t('frame.addSocial.openPost')}</button>
          <button type="button" class="fr-btn" onClick={onClose}>{t('frame.add.close')}</button>
        </div>
      </div>
    );
  }
  return (
    <div class="fr-sheet__body">
      <p class="fr-hint">{t('frame.addSocial.postLead')}</p>
      <form class="fr-addform" onSubmit={fetchIt}>
        <input class="fr-input" type="url" inputMode="url" autoComplete="off" value={text} placeholder={t('frame.addSocial.postPlaceholder')} aria-label={t('frame.addSocial.postAddress')}
          onInput={(e) => setText(/** @type {HTMLInputElement} */ (e.currentTarget).value)} />
        <button type="submit" class="fr-btn fr-btn--primary" disabled={busy}>{busy ? t('frame.add.finding') : t('frame.add.find')}</button>
      </form>
      {error && <p class="fr-error" role="alert">{t(`frame.addSocial.error.${error}`)}</p>}
      {got && (
        <section class="fr-card" aria-labelledby="fr-social-post">
          <p class="fr-rows__title" id="fr-social-post">{got.author ?? got.details?.Account}</p>
          <p class="fr-hint">{[got.details?.Account, got.details?.Network].filter(Boolean).join(' · ')}</p>
          <ItemText html={got.content ?? ''} base={got.url} class="fr-post-text" />
          <div class="fr-toolbar"><button type="button" class="fr-btn fr-btn--primary" onClick={keep}>{t('frame.addSocial.keepPost')}</button></div>
        </section>
      )}
    </div>
  );
}

/** Who you follow elsewhere: a Mastodon export, or a Bluesky handle's follows. @param {{ onClose: () => void }} props */
export function ImportFollows({ onClose }) {
  const [handle, setHandle] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(/** @type {string | null} */ (null));
  const [people, setPeople] = useState(/** @type {Someone[] | null} */ (null));
  const [many, setMany] = useState(0);
  const load = async (/** @type {Getter} */ get) => {
    setBusy(true); setError(null); setPeople(null);
    try {
      const list = await get();
      if (!list) { setError('unreachable'); return; }
      const fresh = await notYet(list);
      setPeople(fresh);
      if (!fresh.length) setError(list.length ? 'allFollowed' : 'noneThere');
    } catch { setError('unreachable'); } finally { setBusy(false); }
  };
  if (many) return <Followed n={many} onClose={onClose} />;
  return (
    <div class="fr-sheet__body">
      <p class="fr-hint">{t('frame.addSocial.importLead')}</p>
      <label class="fr-setrow">
        <span class="fr-setrow__text"><span class="fr-setrow__label">{t('frame.addSocial.mastodonFile')}</span><span class="fr-setrow__help">{t('frame.addSocial.mastodonFileHelp')}</span></span>
        <input type="file" accept=".csv,text/csv" class="fr-file" onChange={(e) => {
          const file = /** @type {HTMLInputElement} */ (e.currentTarget).files?.[0];
          if (file) load(async () => mastodonFollows(await file.text()));
        }} />
      </label>
      <form class="fr-addform" onSubmit={(e) => { e.preventDefault(); if (handle.trim()) load(() => blueskyFollows(handle)); }}>
        <input class="fr-input" type="text" autoComplete="off" autoCapitalize="off" spellcheck={false} value={handle} placeholder={t('frame.addSocial.blueskyHandle')}
          aria-label={t('frame.addSocial.blueskyHandleLabel')} onInput={(e) => setHandle(/** @type {HTMLInputElement} */ (e.currentTarget).value)} />
        <button type="submit" class="fr-btn" disabled={busy}>{busy ? t('frame.add.finding') : t('frame.addSocial.readFollows')}</button>
      </form>
      {error && <p class="fr-error" role="alert">{t(`frame.addSocial.error.${error}`)}</p>}
      {people && people.length > 0 && <Ticks people={people} busy={busy} label={t('frame.addSocial.importLabel')} onFollow={async (list) => { setBusy(true); setMany(await followMany(list)); setBusy(false); }} />}
    </div>
  );
}
