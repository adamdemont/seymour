// Go anywhere (round 9, item 3; Ctrl+K, or ⌘K on a Mac, and Go to at the top of More):
// type a few letters of a screen, a setting, a source, a category, a tag or something to do,
// and go there. It finds names, not your library; the last line always offers Search.
// Arrows move, Enter goes, Escape closes.

import { useEffect, useRef, useState } from 'preact/hooks';
import { t } from '@core/catalog.js';
import { navigate } from './router.js';
import { useQuery } from './library.js';
import { SECTIONS } from './sections.js';
import { GROUPS, SETTINGS, PARTS } from './settings-list.js';
import { useWords } from './words.js';
import { goOpen } from './go.js';
import { themeOpen, THEME_SETS } from './theme-switch.js';
import { keyOf } from './keymap.js';
import { addOpen } from './add-open.js';
import { helpOpen } from './Help.jsx';
import { feedbackOpen } from './feedback-open.js';
import { checkDue } from './checker.js';
import { syncNow } from './sync.js';
import { Icon } from './Icon.jsx';
import { lockSet, lockEverywhere } from './lock.js';
import { pref, setPref } from './prefs.js';

/** @typedef {{ group: string, name: string, sub?: string, hint?: string, path?: string, focus?: string, run?: () => void }} Place */

const ORDER = ['screens', 'do', 'settings', 'sources', 'taxonomy'];
const MOST = 12;

/** Screens that aren't sections, by where they are. */
const MORE_SCREENS = [['needsAttention', '/needs-attention'], ['following', '/following'], ['people', '/people'], ['watches', '/watches'], ['unfiled', '/unfiled'], ['bring', '/bring'], ['trash', '/trash']];

/** Brings a setting's row into view and focuses its control, once its group's screen is drawn (it may load first). @param {string} id */
function focusWhenThere(id, tries = 40) {
  const row = (document.getElementById(id) ?? document.getElementById(`${id}-label`))?.closest('.fr-setrow');
  if (row) {
    row.scrollIntoView({ block: 'center' });
    /** @type {HTMLElement | null} */ (row.querySelector('input, select, [role="radio"][aria-checked="true"], button'))?.focus();
    return;
  }
  if (tries > 0) setTimeout(() => focusWhenThere(id, tries - 1), 50);
}

/** The theme switcher, and each theme by name, so typing "sepia" or "dark" switches at once (December 20). */
function themePlaces() {
  const go = (/** @type {string} */ o) => () => { setPref('appearance.theme', o); };
  return [
    { group: 'do', name: t('frame.go.theme'), hint: keyOf('theme'), run: () => { themeOpen.value = true; } },
    ...['system', ...THEME_SETS.flatMap(([, os]) => os)].map((o) => ({ group: 'do', name: t('frame.go.useTheme', { name: t(`frame.go.themeName.${o}`) }), run: go(o) })),
  ];
}

/** Every place and action, in the order they're offered. @param {{ sources: any[], categories: any[], tags: any[], settingWords: boolean }} lib @returns {Place[]} */
function places({ sources, categories, tags, settingWords }) {
  /** @type {Place[]} */ const out = [];
  for (const s of SECTIONS) out.push({ group: 'screens', name: t(`frame.section.${s.id}`), hint: s.id === 'search' ? '/' : s.key ? `g ${s.key}` : '', path: `/${s.id}` });
  for (const id of ['changed', 'modules']) out.push({ group: 'screens', name: t(`frame.section.${id}`), hint: '', path: `/${id}` });
  for (const [id, path] of MORE_SCREENS) out.push({ group: 'screens', name: t(`frame.screen.${id}`), path });
  out.push(
    { group: 'do', name: t('frame.go.add'), hint: 'a', run: () => { addOpen.value = {}; } },
    { group: 'do', name: t('frame.go.check'), hint: 'r', run: () => { checkDue({ all: true }).catch(() => {}); } },
    { group: 'do', name: t('frame.go.sync'), run: () => { syncNow(); } },
    { group: 'do', name: t('frame.go.backup'), path: '/settings/io' },
    { group: 'do', name: t('frame.go.help'), hint: '?', run: () => { helpOpen.value = true; } },
    ...themePlaces(),
    { group: 'do', name: t('frame.feedback.send'), run: () => { feedbackOpen.value = { screen: location.pathname }; } },
  );
  // With a passcode set (0.19), Lock now; and Pause history, or Resume it.
  if (lockSet.value) out.push({ group: 'do', name: t('frame.go.lock'), run: () => { lockEverywhere(); } });
  const paused = Boolean(pref('privacy.pauseHistory'));
  out.push({ group: 'do', name: t(paused ? 'frame.go.resumeHistory' : 'frame.go.pauseHistory'), run: () => { setPref('privacy.pauseHistory', !paused); } });
  // The shared Settings pages by their own names too (Reading and listening, Sync and data, Accessibility and keys).
  for (const g of Object.keys(PARTS)) out.push({ group: 'settings', name: t(`frame.settings.shown.${g}`), sub: t('frame.go.settingsGroup'), path: `/settings/${g}` });
  for (const g of GROUPS) out.push({ group: 'settings', name: t(`frame.settings.group.${g}`), sub: t('frame.go.settingsGroup'), path: `/settings/${g}` });
  if (settingWords) {
    for (const d of SETTINGS) out.push({ group: 'settings', name: t(`frame.setting.${d.key}.label`), sub: t(`frame.settings.group.${d.group}`), path: `/settings/${d.group}`, focus: `setting-${d.key.replace(/\./g, '-')}` });
  }
  for (const s of sources) out.push({ group: 'sources', name: s.name, sub: t(`frame.section.${s.section}`), path: `/${s.section}/source/${encodeURIComponent(s.key)}` });
  const names = new Map(categories.map((c) => [c.key, c.name]));
  for (const c of categories) out.push({ group: 'taxonomy', name: c.parentKey && names.get(c.parentKey) ? `${names.get(c.parentKey)} › ${c.name}` : c.name, sub: t('frame.go.category'), path: `/cat/${encodeURIComponent(c.key)}` });
  for (const g of tags) out.push({ group: 'taxonomy', name: g.name, sub: t('frame.go.tag'), path: `/tag/${encodeURIComponent(g.key)}` });
  return out;
}

/** The places that match what's typed: every word somewhere in the name (or where it is), names that start with it first. @param {Place[]} all @param {string} q */
export function matching(all, q) {
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return all.filter((p) => p.group === 'screens' || p.group === 'do').slice(0, MOST);
  const scored = [];
  for (const p of all) {
    const name = p.name.toLowerCase();
    const text = `${name} ${(p.sub ?? '').toLowerCase()}`;
    if (!words.every((w) => text.includes(w))) continue;
    const score = (name.startsWith(words[0]) ? 0 : name.split(/[\s›·-]+/).some((w) => w.startsWith(words[0])) ? 1 : 2) * 10 + ORDER.indexOf(p.group);
    scored.push({ p, score });
  }
  return scored.sort((a, b) => a.score - b.score || a.p.name.length - b.p.name.length).slice(0, MOST).map((x) => x.p);
}

/** The sheet. */
export function GoSheet() {
  const ref = useRef(/** @type {HTMLDialogElement | null} */ (null));
  const input = useRef(/** @type {HTMLInputElement | null} */ (null));
  const [q, setQ] = useState('');
  const [at, setAt] = useState(0);
  const settingWords = useWords('settings');
  const sources = /** @type {any[]} */ (useQuery('panel.sources').result.value ?? []);
  const categories = /** @type {any[]} */ (useQuery('panel.categories').result.value ?? []);
  const tags = /** @type {any[]} */ (useQuery('panel.tags').result.value ?? []);
  const open = goOpen.value;
  // The dialog follows the switch after every drawing, not only when it changes: closed and
  // opened again before a drawing (Enter, then Ctrl+K at once) must still open it.
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) { setQ(''); setAt(0); d.showModal(); input.current?.focus(); }
    if (!open && d.open) d.close();
  });
  const hits = matching(places({ sources, categories, tags, settingWords }), q);
  /** @type {Place} */
  const search = { group: 'search', name: q.trim() ? t('frame.go.searchFor', { q: q.trim() }) : t('frame.go.searchAll'), hint: '/', path: q.trim() ? `/search?q=${encodeURIComponent(q.trim())}` : '/search' };
  const all = [...hits, search];
  const now = Math.min(at, all.length - 1);
  // Only this closes it (Escape comes here too), so a close event from a moment ago can't
  // shut it again when Ctrl+K has just reopened it.
  const close = () => { goOpen.value = false; if (ref.current?.open) ref.current.close(); };
  const go = (/** @type {Place} */ p) => {
    close();
    if (p.run) p.run();
    if (p.path) navigate(p.path);
    if (p.focus) focusWhenThere(p.focus);
  };
  const onKey = (/** @type {KeyboardEvent} */ e) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setAt((now + 1) % all.length); }
    if (e.key === 'ArrowUp') { e.preventDefault(); setAt((now - 1 + all.length) % all.length); }
    if (e.key === 'Enter') { e.preventDefault(); go(all[now]); }
    // Escape closes it at once, as other Go anywhere boxes do; a search field's own Escape only
    // emptied it, so it took two (found November 23).
    if (e.key === 'Escape') { e.preventDefault(); close(); }
  };
  useEffect(() => { document.getElementById(`fr-go-${now}`)?.scrollIntoView({ block: 'nearest' }); }, [now]);
  let group = '';
  return (
    <dialog ref={ref} class="fr-sheet fr-go" aria-label={t('frame.go.title')} onCancel={(e) => { e.preventDefault(); close(); }}>
      <div class="fr-go__box">
        <Icon name="search" />
        <input ref={input} type="search" autocomplete="off" spellcheck={false} value={q} placeholder={t('frame.go.placeholder')} aria-label={t('frame.go.title')}
          aria-controls="fr-go-list" aria-activedescendant={`fr-go-${now}`}
          onInput={(e) => { setQ(/** @type {HTMLInputElement} */ (e.currentTarget).value); setAt(0); }} onKeyDown={onKey} />
        <button type="button" class="fr-iconbtn" aria-label={t('frame.close')} onClick={close}><Icon name="close" /></button>
      </div>
      <ul class="fr-go__list" id="fr-go-list" role="listbox" aria-label={t('frame.go.list')}>
        {all.map((p, i) => {
          const head = p.group !== group ? <li class="fr-go__group" role="presentation">{t(`frame.go.group.${p.group}`)}</li> : null;
          group = p.group;
          return [head, (
            <li key={`${p.group}-${p.path ?? p.name}-${i}`} id={`fr-go-${i}`} role="option" aria-selected={i === now} class="fr-go__item"
              onClick={() => go(p)} onMouseMove={() => { if (i !== now) setAt(i); }}>
              <span class="fr-go__name">{p.name}{p.sub ? <span class="fr-go__sub">{p.sub}</span> : null}</span>
              {p.hint ? <kbd>{p.hint}</kbd> : null}
            </li>
          )];
        })}
      </ul>
      {!hits.length && q.trim() ? <p class="fr-go__none">{t('frame.go.none')}</p> : null}
    </dialog>
  );
}
