// Appearance's own parts (docs/screens.md, "Settings"): the theme swatches, the font lists
// (0.8.7) and your themes (0.8.6). The theme editor and the font downloads load the first
// time they're used.

import { useEffect, useRef, useState } from 'preact/hooks';
import { t } from '@core/catalog.js';
import { setting, setSetting, yielding } from '@core/settings.js';
import { customThemes, CUSTOM, deleteTheme, themeFile } from '@core/custom-themes.js';
import { fontStates, GOOGLE, SUGGESTED, isFamily } from '@core/appearance.js';
import { saveToDevice, size } from '@core/offline.js';
import { ask } from '@core/dialog.js';
import { notify } from '@core/notices.js';
import { Icon } from '../components/Icon.jsx';

const editor = () => import('./ThemeEditor.jsx');
const fonts = () => import('@core/fonts.js');

/**
 * A theme swatch, drawn in the theme's own colors: a built-in theme by its name, one of yours by its colors over its base.
 * @param {{ theme: string, colors?: Record<string, string> }} props
 */
export function Swatch({ theme, colors }) {
  /** @type {Record<string, string>} */ const style = {};
  for (const [k, v] of Object.entries(colors ?? {})) style[`--${k}`] = v;
  return <span class="settings__swatch" data-theme={theme} style={style}><span class="settings__swatch-ink" /><span class="settings__swatch-accent" /></span>;
}

const OTHER = 'other';
const BUILT_IN = ['ubuntu', 'sans', 'serif', 'mono'];

/**
 * The interface or reading font (0.8.7): Ubuntu, the device's own fonts, or a Google Font,
 * which downloads through Seymour's server as soon as it's chosen and shows at once.
 * @param {{ def: import('@core/settings.js').SettingDef, described: string }} props
 */
export function FontControl({ def, described }) {
  const value = String(setting(def.key));
  const id = `setting-${def.key}`;
  const family = value.startsWith(GOOGLE) ? value.slice(GOOGLE.length) : '';
  const [typing, setTyping] = useState(false);
  const [typed, setTyped] = useState('');
  const [sample, setSample] = useState(/** @type {string | null} */ (null));
  // Atkinson Hyperlegible (Accessibility) decides both fonts while it's on, and the help says so.
  const legible = yielding(def);
  const families = family && !SUGGESTED.includes(family) ? [...SUGGESTED, family].sort() : SUGGESTED;
  const state = family ? fontStates.value[family] : undefined;
  const choose = (/** @type {string} */ v) => {
    if (v === OTHER) { setTyping(true); return; }
    setTyping(false);
    setSetting(def.key, v);
  };
  const tryIt = async () => {
    const name = typed.trim();
    if (!isFamily(name)) return;
    setSample(null);
    const m = await fonts();
    const drawn = await m.preview(name, t('fonts.sample'));
    setSample(drawn ?? '');
  };
  const sampleRef = useRef(/** @type {HTMLParagraphElement | null} */ (null));
  useEffect(() => { if (sampleRef.current && sample) sampleRef.current.style.setProperty('font-family', `"${sample}"`); }, [sample]);
  return (
    <div class="settings__font">
      <span class="sy-select">
        <select id={id} class="body" value={typing ? OTHER : value} disabled={legible} aria-describedby={described} onChange={(e) => choose(/** @type {HTMLSelectElement} */ (e.currentTarget).value)}>
          <optgroup label={t('fonts.builtIn')}>
            {BUILT_IN.map((o) => <option key={o} value={o}>{t(`settings.${def.key}.${o}`)}</option>)}
          </optgroup>
          <optgroup label={t('fonts.google')}>
            {families.map((f) => <option key={f} value={GOOGLE + f}>{f}</option>)}
            <option value={OTHER}>{t('fonts.other')}</option>
          </optgroup>
        </select>
        <Icon name="down" />
      </span>
      {typing && (
        <span class="settings__fontOther">
          <label class="sy-visually-hidden" for={`${id}-other`}>{t('fonts.otherName')}</label>
          <input id={`${id}-other`} class="sy-input body" type="text" value={typed} placeholder={t('fonts.otherPlaceholder')} onInput={(e) => { setTyped(/** @type {HTMLInputElement} */ (e.currentTarget).value); setSample(null); }} />
          <button class="sy-btn label" type="button" disabled={!isFamily(typed)} onClick={tryIt}>{t('fonts.preview')}</button>
          <button class="sy-btn sy-btn--primary label" type="button" disabled={!isFamily(typed)} onClick={() => { setTyping(false); setSetting(def.key, GOOGLE + typed.trim()); }}>{t('fonts.use')}</button>
        </span>
      )}
      {typing && sample !== null && <p ref={sampleRef} class="body settings__fontSample">{sample ? t('fonts.sample') : t('fonts.noPreview')}</p>}
      {family && state && (
        <span class="caption muted" role="status">
          {state.state === 'loading' ? t('fonts.loading', { family })
            : state.state === 'failed' ? (state.why === 'offline' ? t('fonts.offline', { family }) : t('fonts.failed', { family }))
            : state.kept ? t('fonts.kept', { family, size: size(state.bytes ?? 0) }) : t('fonts.notKept', { family })}
        </span>
      )}
    </div>
  );
}

/** Your own themes (0.8.6): each one's swatch with Edit, Export and Delete, then New and Import. */
export function ThemesPanel() {
  const [Editor, setEditor] = useState(/** @type {any} */ (null));
  const [open, setOpen] = useState(/** @type {{ key?: string, name: string, base: string, colors: Record<string, string> } | null} */ (null));
  const file = useRef(/** @type {HTMLInputElement | null} */ (null));
  const withEditor = async () => { if (Editor) return Editor; const m = await editor(); setEditor(() => m); return m; };
  const edit = async (/** @type {any} */ th) => { await withEditor(); setOpen(th); };
  const start = async () => { const m = await withEditor(); setOpen(m.startFrom(String(document.documentElement.dataset.theme ?? 'midnight'), t('themes.newName'))); };
  const importFile = async (/** @type {File | undefined} */ f) => {
    if (!f) return;
    const m = await withEditor();
    const result = await m.importTheme(await f.text());
    if (result.problem) notify(result.problem, { kind: 'warn' });
    if (result.open) setOpen(result.open);
    if (file.current) file.current.value = '';
  };
  const remove = async (/** @type {{ key: string, name: string }} */ th) => {
    if (!(await ask({ title: t('themes.deleteAsk', { name: th.name }), text: t('themes.deleteText'), yes: t('themes.delete'), danger: true }))) return;
    for (const k of ['theme', 'theme_day', 'theme_night']) if (setting(k) === CUSTOM + th.key) await setSetting(k, k === 'theme_day' ? 'daylight' : 'midnight');
    await deleteTheme(th.key);
    notify(t('themes.deleted', { name: th.name }));
  };
  const mine = customThemes.value;
  return (
    <section class="sy-panel settings__group settings__themesPanel" aria-labelledby="themes-title">
      <div class="sy-setting">
        <h2 class="body settings__panelTitle" id="themes-title">{t('themes.title')}</h2>
        <span class="caption sy-setting__help">{t('themes.help')}</span>
        <span class="settings__actions">
          <button class="sy-btn label" type="button" onClick={start}><Icon name="plus" />{t('themes.new')}</button>
          <label class="sy-btn sy-btn--quiet label settings__file">
            <Icon name="upload" />{t('themes.import')}
            <input ref={file} class="sy-visually-hidden" type="file" accept="application/json,.json" onChange={(e) => importFile(/** @type {HTMLInputElement} */ (e.currentTarget).files?.[0])} />
          </label>
        </span>
      </div>
      {mine.length > 0 && (
        <ul class="settings__mine">
          {mine.map((th) => (
            <li key={th.key} class="settings__mineRow">
              <span class="body settings__mineName">{th.name}</span>
              <button class="sy-btn sy-btn--quiet label" type="button" aria-label={t('themes.editNamed', { name: th.name })} onClick={() => edit(th)}>{t('themes.edit')}</button>
              <button class="sy-btn sy-btn--quiet label" type="button" aria-label={t('themes.exportNamed', { name: th.name })} onClick={() => saveToDevice(new Blob([themeFile(th)], { type: 'application/json' }), `${th.name.replace(/[^\w -]+/g, '').trim() || 'theme'}.seymour-theme.json`)}>{t('themes.export')}</button>
              <button class="sy-btn sy-btn--quiet sy-btn--icon" type="button" aria-label={t('themes.deleteNamed', { name: th.name })} onClick={() => remove(th)}><Icon name="trash" /></button>
            </li>
          ))}
        </ul>
      )}
      {open && Editor && <Editor.ThemeEditor key={open.key ?? 'new'} theme={open} onClose={() => setOpen(null)} />}
    </section>
  );
}
