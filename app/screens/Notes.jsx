// Notes (R9 step 4; modules/saved.md 3.5, prototype round 3): every Moment in one list:
// highlights, bookmarks, notes on anything, Why I saved it, account notes. Search them,
// narrow by section and kind; a tap goes back to the moment; Add Task and Copy quote on
// each; Export as Markdown, all shown or the ones ticked, with links back; Look again,
// a few older ones at a time (3.5.3; app/LookAgain.jsx).

import { useEffect, useState } from 'preact/hooks';
import { t } from '@core/catalog.js';
import { localDay } from '@core/time.js';
import { notesMarkdown } from '@core/saved-io.js';
import { parseQuery, ftsQuery } from '@db/v2/search.js';
import { useQuery } from '../library.js';
import { href } from '../router.js';
import { myContent } from '../sections-on.js';
import { pref } from '../prefs.js';
import { ScreenHead, Empty } from '../ui.jsx';
import { Icon } from '../Icon.jsx';
import { download } from '../reading.js';
import { NoteRow, MOMENT_KINDS, kindWord, momentPath } from '../notes.jsx';
import { lookOpen, LOOK_COUNT } from '../look.js';

const MORE = 200;

export function NotesScreen() {
  const now = Math.floor(Date.now() / 60_000) * 60_000;
  const [q, setQ] = useState('');
  const [typed, setTyped] = useState('');
  const [section, setSection] = useState('');
  const [kind, setKind] = useState('');
  const [limit, setLimit] = useState(MORE);
  const [picked, setPicked] = useState(/** @type {Set<string>} */ (new Set()));
  // Typing searches after a pause, so each key doesn't run a query.
  useEffect(() => { const id = setTimeout(() => setQ(typed), 250); return () => clearTimeout(id); }, [typed]);
  const fts = q.trim() ? ftsQuery(parseQuery(q)) : '';
  const got = /** @type {any[] | undefined} */ (useQuery('notes.list', { section: section || null, kind: kind || null, fts: fts || null, limit }).result.value);
  const rows = got ?? [];
  const loaded = got !== undefined;
  const shown = rows[0]?.shown ?? 0;
  const narrowed = Boolean(q.trim() || section || kind);
  const pick = (/** @type {string} */ key, /** @type {boolean} */ on) => { const next = new Set(picked); if (on) next.add(key); else next.delete(key); setPicked(next); };
  const out = () => {
    const chosen = picked.size ? rows.filter((m) => picked.has(m.key)) : rows;
    const md = notesMarkdown(chosen.map((m) => ({ ...m, link: new URL(momentPath(m), location.origin).href })));
    download(`seymour-notes-${localDay()}.md`, md, 'text/markdown');
  };
  // With no notes at all, the count, Export and filters have nothing to work on.
  const none = loaded && !rows.length && !narrowed;
  const sub = loaded && !none ? t('frame.notes.sub', { n: shown }) : '';
  return (
    <div class="fr-screen fr-notes">
      <ScreenHead title={t('frame.notes.title')} sub={sub} actions={(
        <>
          {Boolean(rows.length) && !narrowed && Boolean(Number(pref('notes.lookAgain') ?? LOOK_COUNT)) && <button type="button" class="fr-btn" onClick={() => { lookOpen.value = true; }}>{t('frame.notes.lookAgain')}</button>}
          {!none && <button type="button" class="fr-btn" disabled={!rows.length} onClick={out}>{picked.size ? t('frame.notes.exportPicked', { n: picked.size }) : t('frame.notes.export')}</button>}
        </>
      )} />
      {!none && <div class="fr-toolbar fr-notes__filters" role="search">
        <label class="fr-field">
          <Icon name="search" />
          <input type="search" value={typed} placeholder={t('frame.notes.search')} aria-label={t('frame.notes.search')} onInput={(e) => setTyped(/** @type {HTMLInputElement} */ (e.currentTarget).value)} />
        </label>
        <select class="fr-select" value={section} aria-label={t('frame.notes.section')} onChange={(e) => setSection(/** @type {HTMLSelectElement} */ (e.currentTarget).value)}>
          <option value="">{t('frame.notes.everySection')}</option>
          {myContent().map((id) => <option key={id} value={id}>{t(`frame.section.${id}`)}</option>)}
        </select>
        <select class="fr-select" value={kind} aria-label={t('frame.notes.kind')} onChange={(e) => setKind(/** @type {HTMLSelectElement} */ (e.currentTarget).value)}>
          <option value="">{t('frame.notes.everyKind')}</option>
          {MOMENT_KINDS.map((k) => <option key={k} value={k}>{kindWord(k)}</option>)}
        </select>
        {picked.size > 0 && <button type="button" class="fr-btn fr-btn--quiet" onClick={() => setPicked(new Set())}>{t('frame.notes.clearPicked')}</button>}
      </div>}
      {loaded && rows.length > 0 && <ul class="fr-rows">{rows.map((m) => <NoteRow key={m.key} m={m} now={now} picked={picked.has(m.key)} onPick={(on) => pick(m.key, on)} />)}</ul>}
      {rows.length < shown && <button type="button" class="fr-btn" onClick={() => setLimit(limit + MORE)}>{t('frame.notes.more')}</button>}
      {loaded && rows.length > 0 && <p class="fr-hint">{t('frame.notes.hint')}</p>}
      {loaded && !rows.length && narrowed && <Empty title={t('frame.notes.noneFound')} text={t('frame.notes.noneFoundText')} />}
      {none && (
        <Empty title={t('frame.notes.empty')} text={t('frame.notes.emptyText')}>
          <div class="fr-toolbar fr-empty__actions">
            <a class="fr-btn" href={href('/articles')}><Icon name="articles" />{t('frame.section.articles')}</a>
            <a class="fr-btn" href={href('/podcasts')}><Icon name="podcasts" />{t('frame.section.podcasts')}</a>
            <a class="fr-btn" href={href('/videos')}><Icon name="videos" />{t('frame.section.videos')}</a>
          </div>
        </Empty>
      )}
    </div>
  );
}
