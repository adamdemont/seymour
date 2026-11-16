// A link shared to Seymour from the phone's share sheet (R9 step 5; modules/saved.md 3.9,
// the manifest's share target, /share?title&text&url). As Settings, Sections, Saved says:
// favorited with its section guessed, or Seymour asks where it goes. Then Open it, or tag it.

import { useEffect, useState } from 'preact/hooks';
import { t } from '@core/catalog.js';
import { guessSection } from '@core/saved-io.js';
import { route, href, navigate } from '../router.js';
import { pref, loaded } from '../prefs.js';
import { ScreenHead, Empty } from '../ui.jsx';
import { keepLinks } from '../saved-import.js';
import { itemPath } from './Saved.jsx';

/** The link a share carries: its url, or the first link in its text (some apps send it there). @param {URLSearchParams} q */
export function sharedLink(q) {
  const direct = q.get('url')?.trim();
  if (direct && /^https?:\/\//i.test(direct)) return direct;
  return /https?:\/\/[^\s<>"']+/i.exec(`${q.get('text') ?? ''} ${q.get('title') ?? ''}`)?.[0]?.replace(/[).,;!?]+$/, '') ?? null;
}

const CHOICES = ['articles', 'videos', 'forums', 'social'];

export function ShareScreen() {
  const q = route.value.query;
  const url = sharedLink(q);
  const title = (q.get('title') ?? '').trim() || (q.get('text') ?? '').replace(url ?? '', '').trim() || url || '';
  const [kept, setKept] = useState(/** @type {{ key: string, section: string } | null} */ (null));
  const guess = url ? guessSection(url) : null;
  const ask = pref('saved.share') === 'ask';
  const keep = async (/** @type {string | undefined} */ as = undefined) => {
    if (!url) return;
    const r = await keepLinks([{ url, title, savedAt: null, tags: [], note: null }], as ? { as } : {});
    setKept({ key: r.keys[0], section: as ?? guess?.section ?? 'articles' });
  };
  // Favorite it and guess: done on arrival, once settings are read.
  useEffect(() => { if (loaded.value && url && !ask && !kept) keep(); }, [loaded.value, url, ask]);
  if (!url) {
    return (
      <div class="fr-screen">
        <ScreenHead title={t('frame.share.title')} />
        <Empty title={t('frame.share.noLink')} text={t('frame.share.noLinkText')}><a class="fr-btn" href={href('/saved')}>{t('frame.section.saved')}</a></Empty>
      </div>
    );
  }
  // What it can be: the guess, else an article; a video or post only when the link says so.
  const can = CHOICES.filter((c) => c === 'articles' || c === guess?.section);
  return (
    <div class="fr-screen fr-share">
      <ScreenHead title={t('frame.share.title')} sub={url} />
      <p class="fr-share__what">{title}</p>
      {kept && (
        <div class="fr-setcard">
          <p>{t('frame.share.kept', { section: t(`frame.section.${kept.section}`) })}</p>
          <div class="fr-toolbar">
            <button type="button" class="fr-btn fr-btn--primary" onClick={() => navigate(itemPath(kept))}>{t('frame.share.open')}</button>
            <a class="fr-btn" href={href('/saved')}>{t('frame.share.toSaved')}</a>
          </div>
          <p class="fr-hint">{t('frame.share.tagHint')}</p>
        </div>
      )}
      {!kept && ask && (
        <div class="fr-setcard">
          <p>{t('frame.share.where')}</p>
          <div class="fr-toolbar">
            {can.map((c) => <button key={c} type="button" class={`fr-btn ${c === guess?.section ? 'fr-btn--primary' : ''}`} onClick={() => keep(c)}>{t('frame.share.as', { section: t(`frame.section.${c}`) })}</button>)}
            <a class="fr-btn fr-btn--quiet" href={href('/home')}>{t('frame.share.cancel')}</a>
          </div>
        </div>
      )}
      {!kept && !ask && <p class="fr-muted" aria-busy="true">{t('frame.share.keeping')}</p>}
    </div>
  );
}
