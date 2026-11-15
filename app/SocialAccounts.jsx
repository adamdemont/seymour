// Settings, Connections: your social accounts (modules/social.md, Connect your account; R7
// step 5). Connect Mastodon by signing in on your server, Bluesky with an app password;
// each connected account with Import who you follow and Disconnect. Its sign-in stays on
// this device (app/social-accounts.js); each device connects on its own. And the return
// from your server's sign-in page (/connect/social), which finishes it and comes back here.

import { useEffect, useState } from 'preact/hooks';
import { t } from '@core/catalog.js';
import { when } from '@core/time.js';
import { route, navigate } from './router.js';
import { say } from './toast.jsx';
import { connected, startMastodon, finishMastodon, connectBluesky, disconnect, followsOf, SocialRefused } from './social-accounts.js';
import { followMany } from './AddSocial.jsx';
import { library } from './library.js';

const why = (/** @type {unknown} */ e) => t(`frame.connect.error.${e instanceof SocialRefused ? e.code : 'unreachable'}`);

export function SocialAccounts() {
  const [list, setList] = useState(/** @type {import('./social-accounts.js').Connected[] | null} */ (null));
  const [server, setServer] = useState('');
  const [handle, setHandle] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState('');
  const [error, setError] = useState(/** @type {string | null} */ (null));
  const load = () => connected().then(setList).catch(() => setList([]));
  useEffect(() => { load(); }, []);
  const mastodon = async (/** @type {Event} */ e) => {
    e.preventDefault();
    setBusy('mastodon'); setError(null);
    try { location.assign(await startMastodon(server)); } catch (err) { setError(why(err)); setBusy(''); }
  };
  const bluesky = async (/** @type {Event} */ e) => {
    e.preventDefault();
    setBusy('bluesky'); setError(null);
    try { const c = await connectBluesky(handle, password); setPassword(''); setHandle(''); say(t('frame.connect.connected', { handle: c.handle })); await load(); }
    catch (err) { setError(why(err)); } finally { setBusy(''); }
  };
  const bring = async (/** @type {string} */ id) => {
    setBusy(id); setError(null);
    try {
      const all = await followsOf(id);
      const known = await Promise.all(all.map((p) => library.query('frame.sourceByAddress', { address: p.address })));
      const fresh = all.filter((_, i) => !known[i]);
      say(fresh.length ? t('frame.addSocial.followedN', { n: await followMany(fresh) }) : t('frame.addSocial.error.allFollowed'));
    } catch (err) { setError(why(err)); } finally { setBusy(''); }
  };
  return (
    <section class="fr-setcard" aria-labelledby="group-social-accounts">
      <h2 class="fr-setcard__title" id="group-social-accounts">{t('frame.connect.title')}</h2>
      <p class="fr-setrow__help">{t('frame.connect.lead')}</p>
      {list && list.length > 0 && (
        <ul class="fr-rows" aria-label={t('frame.connect.listLabel')}>
          {list.map((c) => (
            <li key={c.id} class="fr-rows__row">
              <div class="fr-rows__body"><p class="fr-rows__title">{c.handle}</p><p class="fr-rows__meta">{[c.network, c.server, t('frame.connect.since', { when: when(c.connectedAt) })].join(' · ')}</p></div>
              <button type="button" class="fr-btn" disabled={Boolean(busy)} onClick={() => bring(c.id)}>{busy === c.id ? t('frame.add.finding') : t('frame.connect.import')}</button>
              <button type="button" class="fr-btn fr-btn--quiet fr-btn--dangerText" disabled={Boolean(busy)}
                onClick={async () => { await disconnect(c.id); say(t('frame.connect.disconnected', { handle: c.handle })); load(); }}>{t('frame.connect.disconnect')}</button>
            </li>
          ))}
        </ul>
      )}
      <form class="fr-setrow fr-connect" onSubmit={mastodon}>
        <span class="fr-setrow__text"><span class="fr-setrow__label">{t('frame.connect.mastodon')}</span><span class="fr-setrow__help">{t('frame.connect.mastodonHelp')}</span></span>
        <span class="fr-connect__fields">
          <input class="fr-input" type="text" autoComplete="off" autoCapitalize="off" spellcheck={false} value={server} placeholder={t('frame.connect.serverPlaceholder')}
            aria-label={t('frame.connect.server')} onInput={(e) => setServer(/** @type {HTMLInputElement} */ (e.currentTarget).value)} />
          <button type="submit" class="fr-btn" disabled={Boolean(busy) || !server.trim()}>{busy === 'mastodon' ? t('frame.connect.going') : t('frame.connect.signIn')}</button>
        </span>
      </form>
      <form class="fr-setrow fr-connect" onSubmit={bluesky}>
        <span class="fr-setrow__text"><span class="fr-setrow__label">{t('frame.connect.bluesky')}</span><span class="fr-setrow__help">{t('frame.connect.blueskyHelp')}</span></span>
        <span class="fr-connect__fields">
          <input class="fr-input" type="text" autoComplete="username" autoCapitalize="off" spellcheck={false} value={handle} placeholder={t('frame.addSocial.blueskyHandle')}
            aria-label={t('frame.connect.handle')} onInput={(e) => setHandle(/** @type {HTMLInputElement} */ (e.currentTarget).value)} />
          <input class="fr-input" type="password" autoComplete="off" value={password} placeholder="xxxx-xxxx-xxxx-xxxx"
            aria-label={t('frame.connect.appPassword')} onInput={(e) => setPassword(/** @type {HTMLInputElement} */ (e.currentTarget).value)} />
          <button type="submit" class="fr-btn" disabled={Boolean(busy) || !handle.trim() || !password.trim()}>{busy === 'bluesky' ? t('frame.connect.going') : t('frame.connect.connect')}</button>
        </span>
      </form>
      {error && <p class="fr-error" role="alert">{error}</p>}
    </section>
  );
}

/** The return from your server's sign-in page: finished, then Settings, Connections. */
export function ConnectSocialScreen() {
  const [problem, setProblem] = useState(/** @type {string | null} */ (null));
  useEffect(() => {
    const search = location.search;
    history.replaceState(null, '', location.pathname);
    finishMastodon(search).then((c) => { say(t('frame.connect.connected', { handle: c.handle })); navigate('/settings/connections'); }).catch((e) => setProblem(why(e)));
  }, [route.value.path]);
  return (
    <div class="fr-screen" aria-busy={problem ? undefined : 'true'}>
      <h1 class="fr-player__title" id="fr-title" tabIndex={-1}>{t('frame.connect.title')}</h1>
      <p class="fr-hint" role="status">{problem ?? t('frame.connect.finishing')}</p>
      {problem && <a class="fr-btn" href="/settings/connections">{t('frame.settings.group.connections')}</a>}
    </div>
  );
}
