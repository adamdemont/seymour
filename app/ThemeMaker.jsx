// Make your own theme (Settings, Appearance; December 20): start from any theme, pick the
// colors, font, headings, corners, text size, density and motion, and see a small Seymour in
// them as you go. Every color is checked against the floors the built-in themes keep
// (app/theme-maker.js, design/contrast.js); one that falls short is moved just enough and the
// move is listed. Use this theme saves it on this device; Cancel leaves everything as it was.
// A theme code copies the colors as words, to paste on another device or send someone.

import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { t } from '@core/catalog.js';
import { pref, setPref } from './prefs.js';
import { say } from './toast.jsx';
import { Icon } from './Icon.jsx';
import { THEMES } from './looks.js';
import { THEME_LOOKS, FONT_CHOICES, FONT_NAMES, FONT_STACKS } from './theme-data.js';
import { useWords } from './words.js';
import { makeTheme, cleanHex, themeCode, readThemeCode, PICKED, MORE } from './theme-maker.js';

const MAX_SAVED = 12;

const STARTS = ['light', 'paper', 'sepia', 'meadow', 'sky', 'dark', 'night', 'forest', 'graphite', 'dusk', 'contrast', 'contrastDark'];
// Quick accents: the six Settings offers and the pitcher's cranberry.
const ACCENTS = /** @type {const} */ ([['green', '#267937'], ['blue', '#2560c9'], ['purple', '#7044c4'], ['rose', '#b8325f'], ['orange', '#b4530f'], ['teal', '#0f7470'], ['cranberry', '#b8282f']]);
const SCALE = /** @type {Record<string, number>} */ ({ small: 0.9375, normal: 1, large: 1.125, larger: 1.25, largest: 1.5 });
const w = (/** @type {string} */ k, /** @type {Record<string, any>} */ v = {}) => t(`frame.setting.tmaker.${k}`, v);

/** A theme's own colors, read from the page's stylesheet (a hidden element in that theme). @param {string} option */
export function colorsOf(option) {
  const probe = document.createElement('div');
  probe.dataset.theme = THEMES[option] ?? 'midnight';
  probe.hidden = true;
  document.body.append(probe);
  const css = getComputedStyle(probe);
  /** @type {Record<string, string>} */ const out = {};
  for (const k of PICKED) out[k] = cleanHex(css.getPropertyValue(`--${k}`)) ?? '#000000';
  const nav = cleanHex(css.getPropertyValue('--nav'));
  if (nav && nav !== out.surface) out.nav = nav;
  probe.remove();
  return out;
}

/** The theme on the page now, as a starting point. */
function startingTheme() {
  const now = pref('appearance.theme');
  const mine = pref('appearance.custom');
  if (now === 'custom' && mine) { const { look, id, name, ...colors } = mine; return { from: 'custom', picks: colors, look: { ...lookOf('dark'), ...(look ?? {}) }, id, name }; }
  const from = THEMES[now] && now !== 'custom' ? now : (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
  return { from, picks: colorsOf(from), look: lookOf(from), id: null, name: '' };
}

/** A built-in theme's fonts and corners, as the maker's starting look. @param {string} option */
function lookOf(option) {
  const l = THEME_LOOKS[THEMES[option] ?? 'midnight'] ?? THEME_LOOKS.midnight;
  return { font: l.ui, headings: l.headings, reading: l.reading, corners: l.corners, scale: 'standard' };
}

/** A font choice, each name shown in its own face. @param {{ k: string, choice: string, options: string[], onPick: (o: string) => void, extra?: string[] }} props */
function FontPick({ k, choice, options, onPick, extra = [] }) {
  const id = `tm-${k}`;
  return (
    <div class="fr-tmaker__line">
      <label for={id}>{t(`frame.setting.appearance.${k}.label`)}</label>
      <select id={id} class="fr-select" value={choice} style={{ fontFamily: FONT_STACKS[choice] ?? 'inherit' }} onChange={(e) => onPick(/** @type {HTMLSelectElement} */ (e.currentTarget).value)}>
        {[...options, ...extra].map((o) => <option key={o} value={o} style={{ fontFamily: FONT_STACKS[o] ?? 'inherit' }}>{FONT_NAMES[o] ?? t(`frame.setting.appearance.${k}.${o}`)}</option>)}
      </select>
    </div>
  );
}

/**
 * One color: its name, the picker and its hex. Optional ones show the color worked out, as Automatic, until you set it.
 * @param {{ k: string, value: string | undefined, shown: string, optional?: boolean, onPick: (v: string | undefined) => void }} props
 */
function ColorRow({ k, value, shown, optional = false, onPick }) {
  const id = `tm-${k}`;
  const [typed, setTyped] = useState(value ?? '');
  useEffect(() => { setTyped(value ?? ''); }, [value]);
  return (
    <div class="fr-tmaker__row">
      <label for={id}>{w(`color.${k}`)}</label>
      <input type="color" class="fr-tmaker__swatch" value={value ?? shown} aria-label={w('pickFor', { what: w(`color.${k}`) })}
        onInput={(e) => onPick(/** @type {HTMLInputElement} */ (e.currentTarget).value)} />
      <span class="fr-tmaker__hex">
        <input id={id} class="fr-input" value={typed} placeholder={optional ? w('automatic') : ''} maxLength={7} spellcheck={false} autoComplete="off" aria-describedby={optional ? `${id}-auto` : undefined}
          onInput={(e) => { const v = /** @type {HTMLInputElement} */ (e.currentTarget).value; setTyped(v); const hex = cleanHex(v); if (hex) onPick(hex); else if (optional && !v.trim()) onPick(undefined); }} />
        {optional && <span id={`${id}-auto`} class="sy-visually-hidden">{w('autoHelp')}</span>}
      </span>
    </div>
  );
}

/** @param {{ choice: string, options: string[], words: (o: string) => string, label: string, onPick: (o: string) => void }} props */
function Seg({ choice, options, words, label, onPick }) {
  return (
    <div class="fr-tmaker__line">
      <span class="fr-tmaker__lbl" id={`tm-seg-${label}`}>{w(label)}</span>
      <div class="fr-seg" role="radiogroup" aria-labelledby={`tm-seg-${label}`}>
        {options.map((o) => <button key={o} type="button" role="radio" aria-checked={choice === o} onClick={() => onPick(o)}>{words(o)}</button>)}
      </div>
    </div>
  );
}

/** @param {{ k: string, choice: string, options: string[], onPick: (o: string) => void }} props */
function Pick({ k, choice, options, onPick }) {
  const id = `tm-${k}`;
  return (
    <div class="fr-tmaker__line">
      <label for={id}>{t(`frame.setting.appearance.${k}.label`)}</label>
      <select id={id} class="fr-select" value={choice} onChange={(e) => onPick(/** @type {HTMLSelectElement} */ (e.currentTarget).value)}>
        {options.map((o) => <option key={o} value={o}>{t(`frame.setting.appearance.${k}.${o}`)}</option>)}
      </select>
    </div>
  );
}

/** @typedef {Record<string, string>} Strings */
/** The small Seymour in your theme. @param {{ vars: Strings, dark: boolean, look: Strings }} props */
function Preview({ vars, dark, look }) {
  const style = /** @type {Record<string, string>} */ ({ '--tp-size': `${15 * (SCALE[look.textSize] ?? 1)}px`, colorScheme: dark ? 'dark' : 'light' });
  for (const [k, v] of Object.entries(vars)) style[`--${k}`] = v;
  return (
    <div class="fr-tpreview" style={style} data-font={look.font} data-headings={look.headings} data-reading={look.reading} data-corners={look.corners} data-scale={look.scale} data-density={look.density} inert aria-hidden="true">
      <div class="fr-tpreview__panel">
        <span class="fr-tpreview__brand"><img src="/favicon.svg" alt="" width="20" height="20" />{t('frame.brand')}</span>
        <span class="fr-tpreview__nav" aria-current="page" style={{ '--c': vars['type-blogs'] }}><i />{w('p.articles')}</span>
        <span class="fr-tpreview__nav" style={{ '--c': vars['type-podcasts'] }}><i />{w('p.podcasts')}</span>
        <span class="fr-tpreview__nav" style={{ '--c': vars['type-calendars'] }}><i />{w('p.events')}</span>
        <span class="fr-tpreview__nav" style={{ '--c': vars['type-video'] }}><i />{w('p.videos')}</span>
      </div>
      <div class="fr-tpreview__main">
        <h3 class="fr-tpreview__title">{w('p.title')}</h3>
        <div class="fr-tpreview__tabs"><span>{w('p.tabNew')}</span><span>{w('p.tabSaved')}</span><span>{w('p.tabAll')}</span></div>
        <div class="fr-tpreview__card">
          <div class="fr-tpreview__fields">
            <input class="fr-input" placeholder={w('p.search')} tabIndex={-1} />
            <select class="fr-input" tabIndex={-1}><option>{w('p.newest')}</option></select>
          </div>
          <div class="fr-tmaker__actions">
            <span class="fr-btn fr-btn--primary">{w('p.add')}</span>
            <span class="fr-btn">{w('p.markRead')}</span>
            <span class="fr-chip">{w('p.chip')}</span>
          </div>
        </div>
        <div class="fr-tpreview__card">
          <div class="fr-tpreview__row"><span class="fr-tpreview__dot" /><span class="fr-tpreview__type" style={{ '--c': vars['type-blogs'] }} /><b>{w('p.row1')}</b><small>{w('p.ago1')}</small></div>
          <div class="fr-tpreview__row"><span class="fr-tpreview__dot" /><span class="fr-tpreview__type" style={{ '--c': vars['type-podcasts'] }} /><b>{w('p.row2')}</b><small>{w('p.ago2')}</small></div>
          <div class="fr-tpreview__row"><span style={{ width: '8px' }} /><span class="fr-tpreview__type" style={{ '--c': vars['type-calendars'] }} /><b style={{ color: 'var(--ink-2)', fontWeight: 400 }}>{w('p.row3')}</b><small>{w('p.ago3')}</small></div>
        </div>
        <p style={{ margin: 0, color: 'var(--muted)', fontSize: '0.88em' }}>{w('p.meta')} <a>{w('p.link')}</a></p>
        <div class="fr-tpreview__notes">
          <span style={{ background: 'var(--ok-soft)', color: 'var(--ok)' }}>{w('p.ok')}</span>
          <span style={{ background: 'var(--warn-soft)', color: 'var(--warn)' }}>{w('p.warn')}</span>
          <span style={{ background: 'var(--danger-soft)', color: 'var(--danger)' }}>{w('p.danger')}</span>
        </div>
      </div>
    </div>
  );
}

/** @param {{ open: boolean, onClose: () => void }} props */
export function ThemeMaker({ open, onClose }) {
  useWords('settings'); // the maker opens from Settings, whose words are in already
  const ref = useRef(/** @type {HTMLDialogElement | null} */ (null));
  const first = useMemo(startingTheme, [open]);
  const [from, setFrom] = useState(first.from);
  const [picks, setPicks] = useState(/** @type {Record<string, string | undefined>} */ (first.picks));
  const [look, setLook] = useState(/** @returns {Record<string, string>} */ () => ({
    ...first.look,
    textSize: String(pref('appearance.textSize') ?? 'normal'), density: String(pref('appearance.density') ?? 'standard'), motion: String(pref('access.motion') ?? 'system'),
  }));
  const [name, setName] = useState(first.name || w('defaultName', { n: (/** @type {any[]} */ (pref('appearance.saved') ?? [])).length + 1 }));
  const [pasting, setPasting] = useState(false);
  const [code, setCode] = useState('');
  const [codeError, setCodeError] = useState('');
  const high = pref('access.contrast') === 'more' || matchMedia('(prefers-contrast: more)').matches;
  const made = useMemo(() => makeTheme(/** @type {any} */ (picks), { high }), [picks, high]);
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  const set = (/** @type {string} */ k, /** @type {string | undefined} */ v) => setPicks((p) => { const n = { ...p }; if (v) n[k] = v; else delete n[k]; return n; });
  const startFrom = (/** @type {string} */ o) => { setFrom(o); setPicks(colorsOf(o)); setLook((l) => ({ ...l, ...lookOf(o) })); };
  const use = async () => {
    /** @type {Record<string, string>} */ const keep = {};
    for (const k of [...PICKED, ...MORE]) { const v = cleanHex(picks[k]); if (v) keep[k] = v; }
    // Your theme carries its own fonts, corners and heading size, like a built-in one, and is kept
    // with your other themes (newest first) so the switcher can bring it back.
    const id = first.id ?? `t${Date.now().toString(36)}`;
    const mine = { ...keep, id, name: name.trim() || w('defaultName', { n: 1 }), look: { font: look.font, headings: look.headings, reading: look.reading, corners: look.corners, scale: look.scale } };
    const saved = /** @type {any[]} */ (pref('appearance.saved') ?? []).filter((x) => x.id !== id);
    await setPref('appearance.saved', [mine, ...saved].slice(0, MAX_SAVED));
    await setPref('appearance.custom', mine);
    await setPref('appearance.theme', 'custom');
    await setPref('appearance.textSize', look.textSize);
    await setPref('appearance.density', look.density);
    await setPref('access.motion', look.motion);
    say(w('used'));
    onClose();
  };
  const copy = async () => {
    const withLook = /** @type {any} */ ({ ...picks, look });
    try { await navigator.clipboard.writeText(themeCode(withLook)); say(w('copied')); } catch { setPasting(true); setCode(themeCode(withLook)); }
  };
  const paste = (/** @type {Event} */ e) => {
    e.preventDefault();
    const got = readThemeCode(code);
    if (!got) { setCodeError(w('codeBad')); return; }
    const { look: pastedLook, ...colors } = /** @type {any} */ (got);
    setPicks({ ...colors });
    if (pastedLook) setLook((l) => ({ ...l, ...pastedLook }));
    setFrom('code');
    setCodeError('');
    setPasting(false);
    say(w('codeTaken'));
  };
  const moved = made.moved;
  return (
    <dialog ref={ref} class="fr-sheet fr-tmaker" aria-labelledby="tm-title" onClose={onClose} onCancel={onClose}>
      <div class="fr-sheet__head">
        <h2 class="fr-sheet__title" id="tm-title">{w('title')}</h2>
        <button type="button" class="fr-iconbtn" aria-label={t('frame.close')} onClick={onClose}><Icon name="close" /></button>
      </div>
      {open && (
        <div class="fr-sheet__body">
          <div class="fr-tmaker__controls">
            <div class="fr-tmaker__line">
              <label for="tm-name">{w('name')}</label>
              <input id="tm-name" class="fr-input" value={name} maxLength={40} autoComplete="off" onInput={(e) => setName(/** @type {HTMLInputElement} */ (e.currentTarget).value)} />
            </div>
            <div class="fr-tmaker__line">
              <label for="tm-from">{w('startFrom')}</label>
              <select id="tm-from" class="fr-select" value={STARTS.includes(from) ? from : ''} onChange={(e) => startFrom(/** @type {HTMLSelectElement} */ (e.currentTarget).value)}>
                {!STARTS.includes(from) && <option value="">{w(from === 'code' ? 'fromCode' : 'fromYours')}</option>}
                {STARTS.map((o) => <option key={o} value={o}>{t(`frame.setting.appearance.theme.${o}`)}</option>)}
              </select>
            </div>
            <fieldset class="fr-tmaker__group">
              <legend>{w('colors')}</legend>
              {PICKED.map((k) => <ColorRow key={k} k={k} value={picks[k]} shown={made.vars[k]} onPick={(v) => set(k, v)} />)}
              <div class="fr-tmaker__accents" role="group" aria-label={w('quickAccents')}>
                {ACCENTS.map(([name, hex]) => <button key={name} type="button" class="fr-tmaker__accent" style={{ background: hex }} aria-label={w(`accent.${name}`)} aria-pressed={picks.accent === hex} onClick={() => set('accent', hex)} />)}
              </div>
              <details>
                <summary>{w('more')}</summary>
                <div class="fr-tmaker__controls" style={{ marginTop: '10px' }}>
                  {MORE.map((k) => <ColorRow key={k} k={k} value={picks[k]} shown={made.vars[k]} optional onPick={(v) => set(k, v)} />)}
                </div>
              </details>
            </fieldset>
            <div class={`fr-tmaker__check ${moved.length ? 'fr-tmaker__check--moved' : ''}`} role="status">
              <Icon name={moved.length ? 'warn' : 'check'} />
              <div>
                <strong>{w(high ? 'passHigh' : 'pass', { n: made.checks })}</strong>
                {moved.length > 0 && <><div>{w('movedLead')}</div><ul>{moved.map((m) => <li key={m.key}>{w('moved', { what: w(`color.${m.key}`), from: m.from, to: m.to })}</li>)}</ul></>}
              </div>
            </div>
            <fieldset class="fr-tmaker__group">
              <legend>{w('type')}</legend>
              <FontPick k="font" choice={look.font} options={FONT_CHOICES.ui} onPick={(o) => setLook((l) => ({ ...l, font: o }))} />
              <FontPick k="headings" choice={look.headings} options={FONT_CHOICES.headings} extra={['same']} onPick={(o) => setLook((l) => ({ ...l, headings: o }))} />
              <FontPick k="reading" choice={look.reading} options={FONT_CHOICES.reading} onPick={(o) => setLook((l) => ({ ...l, reading: o }))} />
              <Pick k="textSize" choice={look.textSize} options={['small', 'normal', 'large', 'larger', 'largest']} onPick={(o) => setLook((l) => ({ ...l, textSize: o }))} />
              <Seg label="scale" choice={look.scale} options={['compact', 'standard', 'large']} words={(o) => t(`frame.setting.appearance.scale.${o}`)} onPick={(o) => setLook((l) => ({ ...l, scale: o }))} />
            </fieldset>
            <fieldset class="fr-tmaker__group">
              <legend>{w('shape')}</legend>
              <Seg label="corners" choice={look.corners} options={['square', 'soft', 'rounded', 'round']} words={(o) => t(`frame.setting.appearance.corners.${o}`)} onPick={(o) => setLook((l) => ({ ...l, corners: o }))} />
              <Seg label="density" choice={look.density} options={['compact', 'standard', 'roomy']} words={(o) => t(`frame.setting.appearance.density.${o}`)} onPick={(o) => setLook((l) => ({ ...l, density: o }))} />
              <Seg label="motion" choice={look.motion} options={['system', 'less']} words={(o) => t(`frame.setting.access.motion.${o}`)} onPick={(o) => setLook((l) => ({ ...l, motion: o }))} />
            </fieldset>
            <div class="fr-tmaker__actions">
              <button type="button" class="fr-btn fr-btn--primary" onClick={use}>{w('use')}</button>
              <button type="button" class="fr-btn" onClick={onClose}>{w('cancel')}</button>
              <span style={{ flex: 1 }} />
              <button type="button" class="fr-btn fr-btn--quiet" onClick={copy}>{w('copy')}</button>
              <button type="button" class="fr-btn fr-btn--quiet" aria-expanded={pasting} onClick={() => setPasting(!pasting)}>{w('paste')}</button>
            </div>
            {pasting && (
              <form class="fr-tmaker__line" onSubmit={paste}>
                <label for="tm-code" class="sy-visually-hidden">{w('codeLabel')}</label>
                <input id="tm-code" class="fr-input" value={code} placeholder="seymour-theme canvas=#… surface=#… ink=#… accent=#…" spellcheck={false} autoComplete="off"
                  aria-describedby={codeError ? 'tm-code-err' : undefined} onInput={(e) => setCode(/** @type {HTMLInputElement} */ (e.currentTarget).value)} />
                <button type="submit" class="fr-btn">{w('codeUse')}</button>
                {codeError && <p class="fr-error" id="tm-code-err" role="alert">{codeError}</p>}
              </form>
            )}
          </div>
          <div class="fr-tmaker__previewwrap">
            <p class="fr-tmaker__caption" aria-hidden="true">{w('preview')}</p>
            <Preview vars={made.vars} dark={made.dark} look={look} />
          </div>
        </div>
      )}
    </dialog>
  );
}
