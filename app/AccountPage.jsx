// An account's page, its own part (modules/social.md, An account's page; 9.4): who it is as
// its network says (picture, name, handle, server, bio, how many follow it), and what you
// set for it: its boosts and its replies shown or not, and a daily cap past which the
// timeline folds the rest into one line. Hashtags, Bluesky feeds and lists get the same
// page, with what their network says of them.

import { useEffect, useState } from 'preact/hooks';
import { t } from '@core/catalog.js';
import { ItemText } from './components/ItemText.jsx';
import { profileOf } from './social-reader.js';
import { connectedNetworks, followThere, SocialRefused } from './social-accounts.js';
import { say } from './toast.jsx';

const CAPS = [0, 3, 5, 10, 20];

/** @param {{ s: any, options: any, change: (options: any) => void }} props */
export function AccountFacts({ s, options, change }) {
  const [who, setWho] = useState(/** @type {Awaited<ReturnType<typeof profileOf>> | undefined} */ (undefined));
  useEffect(() => {
    let gone = false;
    setWho(undefined);
    profileOf(s.address).then((p) => { if (!gone) setWho(p); }).catch(() => { if (!gone) setWho(null); });
    return () => { gone = true; };
  }, [s.key, s.address]);
  const [nets, setNets] = useState(/** @type {Set<string>} */ (new Set()));
  const [followed, setFollowed] = useState(false);
  useEffect(() => { connectedNetworks().then(setNets).catch(() => 0); }, []);
  const set = (/** @type {string} */ k, /** @type {any} */ v) => change({ ...options, [k]: v });
  const account = s.kind === 'Account';
  // Your account on its network connected: follow it there too.
  const there = account && nets.has(s.platform) && ['Mastodon', 'Bluesky'].includes(s.platform);
  const followIt = async () => {
    try { await followThere({ network: s.platform, address: s.address }); setFollowed(true); say(t('frame.account.followedThere', { network: s.platform })); }
    catch (e) { say(t(`frame.connect.error.${e instanceof SocialRefused ? e.code : 'unreachable'}`)); }
  };
  return (
    <section class="fr-setcard fr-account" aria-labelledby="src-account">
      <h2 class="fr-setcard__title" id="src-account">{t(account ? 'frame.account.title' : 'frame.account.titleOther')}</h2>
      <div class="fr-account__who">
        {who?.avatar ? <img class="fr-account__avatar" src={who.avatar} alt="" width={56} height={56} loading="lazy" referrerPolicy="no-referrer" /> : null}
        <div>
          <p class="fr-account__name"><b>{who?.name ?? s.name}</b>{who?.handle ? <span class="fr-muted">{` ${who.handle}`}</span> : null}</p>
          <p class="fr-hint">{[s.platform, who?.server, who?.followers != null ? t(account ? 'frame.account.followers' : 'frame.account.likes', { n: who.followers }) : null].filter(Boolean).join(' · ')}</p>
          {who === undefined && <p class="fr-hint" role="status">{t('frame.account.reading', { network: s.platform ?? '' })}</p>}
        </div>
      </div>
      {who?.bio ? <ItemText html={who.bio} base={who.url} class="fr-account__bio" /> : null}
      {there && <div class="fr-toolbar"><button type="button" class="fr-btn" disabled={followed} onClick={followIt}>{followed ? t('frame.account.followingThere', { network: s.platform }) : t('frame.account.followThere', { network: s.platform })}</button></div>}
      <label class="fr-setrow">
        <span class="fr-setrow__text"><span class="fr-setrow__label">{t('frame.account.boosts')}</span><span class="fr-setrow__help">{t('frame.account.boostsHelp')}</span></span>
        <input type="checkbox" role="switch" class="fr-switch" checked={options.boosts !== false} onChange={(e) => set('boosts', /** @type {HTMLInputElement} */ (e.currentTarget).checked)} />
      </label>
      <label class="fr-setrow">
        <span class="fr-setrow__text"><span class="fr-setrow__label">{t('frame.account.replies')}</span><span class="fr-setrow__help">{t('frame.account.repliesHelp')}</span></span>
        <input type="checkbox" role="switch" class="fr-switch" checked={options.replies !== false} onChange={(e) => set('replies', /** @type {HTMLInputElement} */ (e.currentTarget).checked)} />
      </label>
      <label class="fr-setrow">
        <span class="fr-setrow__text"><span class="fr-setrow__label">{t('frame.account.cap')}</span><span class="fr-setrow__help">{t('frame.account.capHelp')}</span></span>
        <select class="fr-select" value={String(options.cap ?? 0)} onChange={(e) => set('cap', Number(/** @type {HTMLSelectElement} */ (e.currentTarget).value) || undefined)}>
          {CAPS.map((n) => <option key={n} value={String(n)}>{n ? t('frame.account.capN', { n }) : t('frame.account.capSetting')}</option>)}
        </select>
      </label>
    </section>
  );
}
