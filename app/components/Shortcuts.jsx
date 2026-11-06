// The ? sheet (0.7.16) and the command palette (0.7.17): every shortcut in one place,
// and a box that jumps to any feed, category, setting or action. Settings → Shortcuts
// gives a single-key shortcut another key (ShortcutKeys, 0.8.17).

import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { t } from '@core/catalog.js';
import { navigate } from '@core/router.js';
import { useQuery } from '@core/use-query.js';
import { SHORTCUTS, sheetOpen, paletteOpen, keysOf, keyFor, clash, remap, resetKeys, REMAPPABLE } from '@core/shortcuts.js';
import { checkNow } from '@core/actions.js';
import { Icon } from './Icon.jsx';

export function ShortcutSheet() {
  if (!sheetOpen.value) return null;
  const groups = /** @type {const} */ (['items', 'reading', 'go', 'app']);
  return (
    <div class="sy-scrim sheet__scrim" onClick={() => { sheetOpen.value = false; }}>
      <div class="sy-dialog sheet" role="dialog" aria-labelledby="sheet-title" onClick={(e) => e.stopPropagation()}>
        <h2 class="section-title" id="sheet-title">{t('shortcuts.title')}</h2>
        <div class="sheet__groups">
          {groups.map((g) => (
            <section key={g}>
              <h3 class="label sheet__group">{t(`shortcuts.group.${g}`)}</h3>
              <dl class="sheet__list">
                {SHORTCUTS.filter((s) => s.group === g).map((s) => <div key={s.action}><dt><kbd class="caption">{keysOf(s)}</kbd></dt><dd class="body">{t(`shortcuts.${s.action}`)}</dd></div>)}
              </dl>
            </section>
          ))}
        </div>
        <p class="caption muted">{t('shortcuts.note')}</p>
        <div class="sy-dialog__foot"><span class="toolbar__gap" /><button class="sy-btn label" type="button" onClick={() => { sheetOpen.value = false; }}>{t('notice.close')}</button></div>
      </div>
    </div>
  );
}

/** @typedef {{ id: string, label: string, hint: string, run: () => void }} Command */

export function CommandPalette() {
  const open = paletteOpen.value;
  const [text, setText] = useState('');
  const [at, setAt] = useState(0);
  const box = useRef(/** @type {HTMLInputElement | null} */ (null));
  const feeds = useQuery('feeds.names');
  const cats = useQuery('categories.all');
  useEffect(() => { if (open) { setText(''); setAt(0); setTimeout(() => box.current?.focus(), 0); } }, [open]);
  if (!open) return null;
  const go = (/** @type {string} */ path) => () => navigate(path);
  /** @type {Command[]} */ const all = [
    ...['unread', 'all', 'today', 'favorites', 'saved'].map((v) => ({ id: `view:${v}`, label: t(`items.${v}`), hint: t('palette.view'), run: go(`/items/${v}`) })),
    ...(/** @type {any[]} */ (feeds.result.value ?? [])).filter((f) => !f.trashedAt).map((f) => ({ id: `feed:${f.key}`, label: f.name, hint: t('palette.feed'), run: go(`/feeds/${encodeURIComponent(f.key)}`) })),
    ...(/** @type {any[]} */ (cats.result.value ?? [])).map((c) => ({ id: `cat:${c.key}`, label: c.name, hint: t(`organize.level.${c.level}`), run: go(`/items/category/${encodeURIComponent(c.key)}`) })),
    ...['general', 'appearance', 'accessibility', 'reading', 'updates', 'storage', 'connections', 'logs', 'modules', 'shortcuts'].map((s) => ({ id: `settings:${s}`, label: t(`settings.section.${s}`), hint: t('settings.title'), run: go(`/settings/${s}`) })),
    { id: 'act:check', label: t('items.checkNow'), hint: t('palette.action'), run: () => { checkNow(); } },
    { id: 'act:add', label: t('items.empty.addFeed'), hint: t('palette.action'), run: go('/add') },
    { id: 'act:import', label: t('feeds.import'), hint: t('palette.action'), run: go('/add?what=import') },
    { id: 'act:organize', label: t('rail.organize'), hint: t('palette.action'), run: go('/organize/categories') },
    { id: 'act:trash', label: t('rail.trash'), hint: t('palette.action'), run: go('/trash') },
    { id: 'act:logs', label: t('rail.logs'), hint: t('palette.action'), run: go('/logs') },
  ];
  const q = text.trim().toLowerCase();
  const hits = (q ? all.filter((c) => c.label.toLowerCase().includes(q) || c.hint.toLowerCase().includes(q)) : all).slice(0, 12);
  const pick = (/** @type {Command} */ c) => { paletteOpen.value = false; c.run(); };
  return (
    <div class="sy-scrim sheet__scrim palette__scrim" onClick={() => { paletteOpen.value = false; }}>
      <div class="sy-dialog palette" role="dialog" aria-label={t('palette.title')} onClick={(e) => e.stopPropagation()}>
        <div class="sy-search palette__box">
          <Icon name="search" />
          <input ref={box} type="text" class="body" value={text} placeholder={t('palette.placeholder')} aria-label={t('palette.title')} aria-activedescendant={hits[at] ? `cmd-${hits[at].id}` : undefined}
            onInput={(e) => { setText(/** @type {HTMLInputElement} */ (e.currentTarget).value); setAt(0); }}
            onKeyDown={(e) => { if (e.key === 'ArrowDown') { e.preventDefault(); setAt(Math.min(at + 1, hits.length - 1)); } else if (e.key === 'ArrowUp') { e.preventDefault(); setAt(Math.max(at - 1, 0)); } else if (e.key === 'Enter' && hits[at]) { e.preventDefault(); pick(hits[at]); } }} />
        </div>
        <ul class="sy-menu palette__list" role="listbox">
          {hits.map((c, i) => <li key={c.id} id={`cmd-${c.id}`} role="option" aria-selected={i === at ? 'true' : 'false'} class="sy-menu__item" data-active={i === at ? 'true' : undefined} onMouseEnter={() => setAt(i)} onClick={() => pick(c)}><span class="sy-menu__label body">{c.label}</span><span class="sy-menu__more caption">{c.hint}</span></li>)}
          {hits.length === 0 && <li class="sy-menu__item caption muted">{t('palette.none')}</li>}
        </ul>
      </div>
    </div>
  );
}

/**
 * Settings → Shortcuts (0.8.17): each single-key shortcut with its key and Change, which
 * takes the next key pressed (Escape keeps the old one). A key another shortcut has is
 * refused with its name; Reset puts every key back.
 * @param {{ described: string }} props
 */
export function ShortcutKeys({ described }) {
  const [listening, setListening] = useState(/** @type {string | null} */ (null));
  const [said, setSaid] = useState('');
  // Listening from the moment it's drawn, so the very next key counts.
  useLayoutEffect(() => {
    if (!listening) return;
    const onKey = (/** @type {KeyboardEvent} */ e) => {
      if (['Shift', 'Control', 'Alt', 'Meta', 'Tab'].includes(e.key)) return;
      e.preventDefault();
      e.stopPropagation();
      const action = listening;
      setListening(null);
      if (e.key === 'Escape') { setSaid(t('shortcuts.kept', { action: t(`shortcuts.${action}`), key: keyFor(action) })); return; }
      const other = clash(action, e.key);
      if (other === 'reserved' || other === 'notAKey') { setSaid(t(`shortcuts.${other}`, { key: e.key })); return; }
      if (other) { setSaid(t('shortcuts.taken', { key: e.key, other: t(`shortcuts.${other}`) })); return; }
      remap(action, e.key).then(() => setSaid(t('shortcuts.changed', { action: t(`shortcuts.${action}`), key: e.key })));
    };
    addEventListener('keydown', onKey, true);
    return () => removeEventListener('keydown', onKey, true);
  }, [listening]);
  return (
    <div class="shortcutKeys" id="setting-shortcut_keys" aria-describedby={described}>
      <table class="sy-table shortcutKeys__table">
        <thead><tr><th class="label" scope="col">{t('shortcuts.action')}</th><th class="label" scope="col">{t('shortcuts.key')}</th><th class="label" scope="col"><span class="sy-visually-hidden">{t('shortcuts.change')}</span></th></tr></thead>
        <tbody>
          {REMAPPABLE.map((a) => (
            <tr key={a}>
              <td class="body">{t(`shortcuts.${a}`)}</td>
              <td><kbd class="caption">{keyFor(a)}</kbd></td>
              <td><button class="sy-btn sy-btn--quiet label" type="button" aria-pressed={listening === a ? 'true' : 'false'} aria-label={t('shortcuts.changeNamed', { action: t(`shortcuts.${a}`) })} onClick={() => { setSaid(listening === a ? '' : t('shortcuts.press', { action: t(`shortcuts.${a}`) })); setListening(listening === a ? null : a); }}>{listening === a ? t('shortcuts.pressShort') : t('shortcuts.change')}</button></td>
            </tr>
          ))}
        </tbody>
      </table>
      <div class="shortcutKeys__foot">
        <span class="caption muted" role="status">{said}</span>
        <button class="sy-btn sy-btn--quiet label" type="button" onClick={() => resetKeys().then(() => setSaid(t('shortcuts.reset.done')))}>{t('shortcuts.reset')}</button>
      </div>
      <p class="caption muted">{t('shortcuts.fixed')}</p>
    </div>
  );
}
