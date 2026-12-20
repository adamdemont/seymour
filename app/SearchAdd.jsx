// Search's other answers (R10 step 2; modules/search.md 2.2.3, 2.2.4): things you could
// add, found by name the way the main Add finds them (each with Follow, which opens Add on
// it, or Following when you do already), a pasted link recognized at once, and a task from
// the words typed.

import { useEffect, useState } from 'preact/hooks';
import { t } from '@core/catalog.js';
import { looksLikeAddress } from '@core/addresses.js';
import { library } from './library.js';
import { navigate } from './router.js';
import { addOpen } from './add-open.js';
import { say } from './toast.jsx';
import { Icon } from './Icon.jsx';
import { searchByName, isName } from './name-search.js';
import { forumsByName } from './forum-finder.js';
import { accountsNamed } from './social-finder.js';
import { quickTask, readQuick } from './quick-task.js';

/** Opens Add on these words or this address, and finds at once. @param {string} text */
export const addFor = (text) => { addOpen.value = { text }; };

/** @typedef {{ name: string, by: string, url: string, section: string }} Could */

/**
 * Things you could follow, by name: blogs and sites, shows, channels, forums and accounts.
 * Searched after a pause, so typing doesn't spend the services' allowances.
 * @param {{ text: string }} props
 */
export function CouldAdd({ text }) {
  const words = text.trim();
  const plain = isName(words) && !/\w+:/.test(words) && words.length >= 3;
  const [found, setFound] = useState(/** @type {Could[] | null} */ (null));
  const [following, setFollowing] = useState(/** @type {Set<string>} */ (new Set()));
  useEffect(() => {
    setFound(null);
    if (!plain) return undefined;
    let alive = true;
    const id = setTimeout(async () => {
      const [named, forums, people] = await Promise.all([searchByName(words, null), forumsByName(words).catch(() => []), accountsNamed(words).catch(() => [])]);
      /** @type {Could[]} */ const list = [
        ...named.sites.slice(0, 4).map((x) => ({ name: x.title, by: new URL(x.url).hostname.replace(/^www\./, ''), url: x.url, section: 'articles' })),
        ...named.shows.slice(0, 3).map((x) => ({ name: x.title, by: x.author ?? '', url: x.url, section: 'podcasts' })),
        ...named.channels.slice(0, 2).map((x) => ({ name: x.title, by: x.handle, url: x.url, section: 'videos' })),
        ...forums.slice(0, 3).map((x) => ({ name: x.name, by: x.by, url: x.url, section: 'forums' })),
        ...people.slice(0, 3).map((/** @type {any} */ x) => ({ name: x.name || x.handle, by: `${x.network} · ${x.handle}`, url: x.address, section: 'social' })),
      ];
      const have = /** @type {any[]} */ (await library.query('search.followed', { addresses: list.map((x) => x.url) }).catch(() => []));
      if (!alive) return;
      setFollowing(new Set(have.map((x) => x.address)));
      setFound(list);
    }, 900);
    return () => { alive = false; clearTimeout(id); };
  }, [words]);
  if (looksLikeAddress(words)) {
    return (
      <section class="fr-setcard fr-could" aria-labelledby="fr-could">
        <h2 class="fr-label" id="fr-could">{t('frame.search.couldAdd')}</h2>
        <p>{t('frame.search.aLink')}</p>
        <div class="fr-toolbar"><button type="button" class="fr-btn fr-btn--primary" onClick={() => addFor(words)}><Icon name="plus" />{t('frame.search.addLink')}</button></div>
      </section>
    );
  }
  if (!plain || !found?.length) return null;
  return (
    <section class="fr-setcard fr-could" aria-labelledby="fr-could">
      <h2 class="fr-label" id="fr-could">{t('frame.search.couldAdd')}</h2>
      <ul class="fr-rows">
        {found.map((x) => (
          <li key={x.url} class="fr-rows__row">
            <span class="fr-saved-row__body">
              <span class="fr-saved-row__title">{x.name}</span>
              <span class="fr-rows__meta"><Icon name={x.section} /> {t('frame.search.goesTo', { section: t(`frame.section.${x.section}`) })}{x.by ? ` · ${x.by}` : ''}</span>
            </span>
            {following.has(x.url)
              ? <span class="fr-chip fr-chip--static is-on"><Icon name="check" />{t('frame.search.following')}</span>
              : <button type="button" class="fr-btn" onClick={() => addFor(x.url)}>{t('frame.search.follow')}</button>}
          </li>
        ))}
      </ul>
      <p class="fr-hint">{t('frame.search.couldHint')}</p>
    </section>
  );
}

/** The words typed, as a task: what quick add reads in them, and Add Task (Shift+Enter). @param {{ text: string, onAdded?: () => void }} props */
export function TaskFromWords({ text }) {
  const words = text.trim();
  if (!words || /\w+:/.test(words) || looksLikeAddress(words)) return null;
  const q = readQuick(words);
  if (!q.title) return null;
  return (
    <div class="fr-setcard fr-task-words">
      <span><Icon name="tasks" /> {t('frame.search.asTask')} <b>{q.title}</b>{q.found.length ? <span class="fr-muted">{` · ${q.found.map((f) => f.text).join(' · ')}`}</span> : null}</span>
      <button type="button" class="fr-btn" onClick={() => addTaskFromWords(words)} title={t('frame.search.asTaskKey')}>{t('frame.search.addTask')}</button>
    </div>
  );
}

/** Makes the task, and says so with Open. @param {string} words */
export async function addTaskFromWords(words) {
  const made = await quickTask(words);
  if (made) say(t('frame.search.taskAdded', { title: made.title }), () => navigate(`/tasks/${encodeURIComponent(made.key)}`), t('frame.search.open'));
}
