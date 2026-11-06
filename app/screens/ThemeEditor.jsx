// The custom theme editor (0.8.6), loaded the first time it's opened: a name, the built-in
// theme it starts from, its colors, a live preview and the contrast check that the built-in
// themes pass (design/contrast.js). Save stays off while any pair falls short, and says
// which; Export gives the theme's file, which Import (Appearance) takes back.

import { useEffect, useRef, useState } from 'preact/hooks';
import { t } from '@core/catalog.js';
import { setSetting } from '@core/settings.js';
import { THEMES } from '@core/themes.js';
import { EDITABLE, DERIVED, fullColors, checkTheme, saveTheme, themeFile, readThemeFile, CUSTOM } from '@core/custom-themes.js';
import { TYPES } from '../../design/contrast.js';
import { saveToDevice } from '@core/offline.js';
import { notify } from '@core/notices.js';
import { Icon } from '../components/Icon.jsx';

/** A built-in theme's own colors, read from the stylesheet (app/styles/tokens.css). */
export function baseColors(/** @type {string} */ base) {
  const probe = document.createElement('div');
  probe.dataset.theme = base;
  probe.hidden = true;
  document.body.append(probe);
  const style = getComputedStyle(probe);
  /** @type {Record<string, string>} */ const out = {};
  for (const name of [...EDITABLE, ...DERIVED, ...TYPES]) {
    const v = style.getPropertyValue(`--${name}`).trim().toLowerCase();
    // #fff → #ffffff, as a color field needs it.
    out[name] = /^#[0-9a-f]{3}$/.test(v) ? `#${[...v.slice(1)].map((c) => c + c).join('')}` : v;
  }
  probe.remove();
  return out;
}

/** The editable colors: a theme's own where it has them, else its base's. */
const own = (/** @type {Record<string, string>} */ base, /** @type {Record<string, string>} */ mine = {}) => Object.fromEntries(EDITABLE.map((k) => [k, /^#[0-9a-f]{6}$/i.test(mine[k] ?? '') ? mine[k].toLowerCase() : base[k]]));

/** A new theme from a built-in one, its colors to start from. */
export function startFrom(/** @type {string} */ base, /** @type {string} */ name) {
  const b = THEMES.includes(/** @type {any} */ (base)) ? base : 'midnight';
  return { name, base: b, colors: own(baseColors(b)) };
}

/** What a pair is called on screen: "Text on Panels". */
const pairName = (/** @type {import('../../design/contrast.js').Shortfall} */ s) => t('themeEditor.pair', { fg: t(`themeEditor.color.${s.fg}`), bg: t(`themeEditor.color.${s.bg}`) });

/**
 * A theme's file read back: saved at once when it passes, else opened in the editor with what falls short.
 * @returns {Promise<{ open?: any, problem?: string }>}
 */
export async function importTheme(/** @type {string} */ text) {
  let th;
  try { th = readThemeFile(text); } catch (e) { return { problem: t(`themeEditor.import.${/** @type {Error} */ (e).message === 'badColor' ? 'badColor' : 'notTheme'}`) }; }
  const base = baseColors(th.base);
  const colors = own(base, th.colors);
  const short = checkTheme(colors, th.base, (n) => base[n]);
  if (short.length) return { open: { name: th.name, base: th.base, colors }, problem: t('themeEditor.import.short', { name: th.name, n: short.length }) };
  await saveTheme({ name: th.name, base: th.base, colors: fullColors(colors, (n) => base[n]) });
  notify(t('themeEditor.import.done', { name: th.name }), { kind: 'ok' });
  return {};
}

/** @param {{ theme: { key?: string, name: string, base: string, colors: Record<string, string> }, onClose: () => void }} props */
export function ThemeEditor({ theme, onClose }) {
  const [name, setName] = useState(theme.name);
  const [base, setBase] = useState(theme.base);
  const [baseValues, setBaseValues] = useState(() => baseColors(theme.base));
  const [colors, setColors] = useState(() => own(baseValues, theme.colors));
  const baseValue = (/** @type {string} */ n) => baseValues[n];
  const first = useRef(/** @type {HTMLInputElement | null} */ (null));
  const preview = useRef(/** @type {HTMLDivElement | null} */ (null));
  useEffect(() => { first.current?.focus(); }, []);
  // The preview is drawn in the theme's colors, through the style object.
  useEffect(() => {
    const el = preview.current;
    if (!el) return;
    for (const k of [...EDITABLE, ...DERIVED]) el.style.removeProperty(`--${k}`);
    for (const [k, v] of Object.entries(fullColors(colors, baseValue))) el.style.setProperty(`--${k}`, v);
  }, [colors, baseValues]);
  const short = checkTheme(colors, base, baseValue);
  const changeBase = (/** @type {string} */ b) => { const v = baseColors(b); setBase(b); setBaseValues(v); setColors(own(v)); };
  const set = (/** @type {string} */ k, /** @type {string} */ v) => { if (/^#[0-9a-f]{6}$/i.test(v)) setColors({ ...colors, [k]: v.toLowerCase() }); };
  const save = async () => {
    if (short.length || !name.trim()) return;
    const key = await saveTheme({ key: theme.key, name: name.trim(), base, colors: fullColors(colors, baseValue) });
    await setSetting('theme_mode', 'one');
    await setSetting('theme', CUSTOM + key);
    notify(t('themeEditor.saved', { name: name.trim() }), { kind: 'ok' });
    onClose();
  };
  return (
    <div class="sy-scrim sheet__scrim" onClick={onClose} onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); onClose(); } }}>
      <div class="sy-dialog themeEditor" role="dialog" aria-modal="true" aria-labelledby="theme-editor-title" onClick={(e) => e.stopPropagation()}>
        <form onSubmit={(e) => { e.preventDefault(); save(); }}>
          <h2 class="section-title" id="theme-editor-title">{theme.key ? t('themeEditor.editTitle', { name: theme.name }) : t('themeEditor.title')}</h2>
          <div class="themeEditor__top">
            <div class="sy-field">
              <label class="label" for="theme-name">{t('themeEditor.name')}</label>
              <input ref={first} id="theme-name" class="sy-input body" type="text" value={name} maxLength={60} onInput={(e) => setName(/** @type {HTMLInputElement} */ (e.currentTarget).value)} />
            </div>
            <div class="sy-field">
              <label class="label" for="theme-base">{t('themeEditor.base')}</label>
              <span class="sy-select"><select id="theme-base" class="body" value={base} onChange={(e) => changeBase(/** @type {HTMLSelectElement} */ (e.currentTarget).value)}>
                {THEMES.map((th) => <option key={th} value={th}>{t(`theme.${th}`)}</option>)}
              </select><Icon name="down" /></span>
            </div>
          </div>
          <p class="caption muted">{t('themeEditor.baseHelp')}</p>
          <div class="themeEditor__body">
            <fieldset class="themeEditor__colors">
              <legend class="label">{t('themeEditor.colors')}</legend>
              {EDITABLE.map((k) => (
                <div key={k} class="themeEditor__color">
                  <label class="body" for={`theme-color-${k}`}>{t(`themeEditor.color.${k}`)}</label>
                  <input id={`theme-color-${k}`} type="color" value={colors[k]} onInput={(e) => set(k, /** @type {HTMLInputElement} */ (e.currentTarget).value)} />
                  <input class="sy-input caption sy-num themeEditor__hex" type="text" aria-label={t('themeEditor.hex', { name: t(`themeEditor.color.${k}`) })} value={colors[k]} maxLength={7} onChange={(e) => set(k, /** @type {HTMLInputElement} */ (e.currentTarget).value.trim())} />
                </div>
              ))}
            </fieldset>
            <div class="themeEditor__side">
              <div ref={preview} class="themeEditor__preview" data-theme={base} aria-label={t('themeEditor.preview')} role="img">
                <div class="themeEditor__canvas">
                  <div class="themeEditor__panel">
                    <span class="themeEditor__row"><span class="sy-unread" /><span class="item-title themeEditor__ink">{t('themeEditor.sample.title')}</span></span>
                    <span class="meta themeEditor__muted">{t('themeEditor.sample.meta')}</span>
                    <span class="body themeEditor__link">{t('themeEditor.sample.link')}</span>
                    <span class="themeEditor__buttons"><span class="sy-btn sy-btn--primary label">{t('themeEditor.sample.button')}</span><span class="label themeEditor__danger">{t('themeEditor.sample.danger')}</span></span>
                  </div>
                </div>
              </div>
              <div class="themeEditor__check" role="status">
                {short.length === 0
                  ? <p class="body themeEditor__pass"><Icon name="check" />{t('themeEditor.allPass')}</p>
                  : (
                    <>
                      <p class="body themeEditor__fail"><Icon name="x" />{t('themeEditor.short', { n: short.length })}</p>
                      <ul class="themeEditor__pairs">
                        {short.slice(0, 8).map((s) => <li key={`${s.fg}/${s.bg}`} class="caption">{t('themeEditor.ratio', { pair: pairName(s), ratio: s.ratio.toFixed(1), floor: s.floor })}</li>)}
                        {short.length > 8 && <li class="caption muted">{t('themeEditor.more', { n: short.length - 8 })}</li>}
                      </ul>
                    </>
                  )}
              </div>
            </div>
          </div>
          <div class="sy-dialog__foot">
            <button class="sy-btn sy-btn--quiet label" type="button" onClick={() => saveToDevice(new Blob([themeFile({ name: name.trim() || theme.name, base, colors })], { type: 'application/json' }), `${(name.trim() || 'theme').replace(/[^\w -]+/g, '')}.seymour-theme.json`)}><Icon name="download" />{t('themes.export')}</button>
            <span class="toolbar__gap" />
            <button class="sy-btn label" type="button" onClick={onClose}>{t('dialog.cancel')}</button>
            <button class="sy-btn sy-btn--primary label" type="submit" disabled={short.length > 0 || !name.trim()} aria-describedby="theme-save-why">{t('themeEditor.save')}</button>
          </div>
          <p class="caption muted" id="theme-save-why">{short.length > 0 ? t('themeEditor.cantSave') : ''}</p>
        </form>
      </div>
    </div>
  );
}
