// The theme switcher (December 20; Adam: "why isn't there a quick way to switch between themes?").
// One button away on every screen (the phone header, the side panel's foot, Shift+T, Go anywhere):
// every theme as a small Seymour in its own colors and fonts. Pointing at one, or arrowing to it,
// shows the whole app in it at once; choosing keeps it. Escape or Done goes back to what was
// chosen. The accent and text size sit under them, and your own themes beside the built-in ones.
// It doesn't cover the page (no backdrop), so the preview is the real app.

import { useEffect, useRef, useState } from 'preact/hooks';
import { t } from '@core/catalog.js';
import { pref, setPref } from './prefs.js';
import { Icon } from './Icon.jsx';
import { THEMES, previewTheme, themeIdOf } from './looks.js';
import { makeTheme } from './theme-maker.js';
import { THEME_LOOKS } from './theme-data.js';
import { themeOpen, THEME_SETS } from './theme-switch.js';
import { useWords } from './words.js';
import { href } from './router.js';
import { say } from './toast.jsx';

const w = (/** @type {string} */ k, /** @type {Record<string, any>} */ v = {}) => t(`frame.setting.switcher.${k}`, v);
const ACCENTS = ['theme', 'green', 'blue', 'purple', 'rose', 'orange', 'teal'];
const SIZES = ['small', 'normal', 'large', 'larger'];
// The groups whose colors a card shows: Finances, Nature, Health, Social.
const DOTS = ['finances', 'nature', 'health', 'social'];

/** @typedef {{ id: string, name: string, look?: Record<string, string>, [k: string]: any }} Saved */

/** The colors and look of one of your themes, as a card's style and attributes. @param {any} picks */
function yourLook(picks) {
  const made = makeTheme(picks, {});
  /** @type {Record<string, string>} */ const style = {};
  for (const [k, v] of Object.entries(made.vars)) style[`--${k}`] = v;
  style.colorScheme = made.dark ? 'dark' : 'light';
  const look = picks.look ?? {};
  return { style, attrs: { 'data-font': look.font, 'data-headings': look.headings, 'data-corners': look.corners } };
}

/**
 * One theme as a small Seymour: its side panel, a heading in its heading font, lines of text,
 * its accent and four group colors, then its name and a line about it, all in the theme itself.
 * @param {{ option: string, saved?: Saved, checked: boolean, onPick: () => void, onLook?: () => void, onLeave?: () => void, tabIndex?: number }} props
 */
export function ThemeCard({ option, saved, checked, onPick, onLook, onLeave, tabIndex }) {
  const id = option === 'system' ? null : saved ? 'custom' : THEMES[option];
  const own = id && id !== 'custom' ? THEME_LOOKS[id] : null;
  const yours = saved ? yourLook(saved) : null;
  const name = saved ? saved.name : t(`frame.setting.appearance.theme.${option}`);
  const blurb = saved ? w('yoursBlurb') : option === 'system' ? w('systemBlurb') : own?.blurb ?? '';
  const timer = useRef(0);
  // Pointing previews after a moment, so passing over cards on the way to one doesn't flash the app.
  const enter = () => { if (!onLook) return; clearTimeout(timer.current); timer.current = window.setTimeout(onLook, 140); };
  const leave = () => { clearTimeout(timer.current); onLeave?.(); };
  return (
    <button type="button" role="radio" aria-checked={checked} class={`fr-tcard ${option === 'system' ? 'fr-tcard--system' : ''}`} data-value={saved ? `saved:${saved.id}` : option}
      data-theme={id === 'custom' ? 'custom' : id ?? themeIdOf('system')} style={yours?.style} {...(yours?.attrs ?? {})} tabIndex={tabIndex}
      onClick={() => { clearTimeout(timer.current); onPick(); }} onPointerEnter={enter} onPointerLeave={leave} onFocus={() => onLook?.()}>
      <span class="fr-tcard__mock" aria-hidden="true">
        <span class="fr-tcard__nav"><i /><i class="is-on" /><i /><i /></span>
        <span class="fr-tcard__body">
          <b class="fr-tcard__aa">{w('sample')}</b>
          <span class="fr-tcard__line" /><span class="fr-tcard__line fr-tcard__line--short" />
          <span class="fr-tcard__row"><span class="fr-tcard__pill" />{DOTS.map((g) => <i key={g} style={{ background: `var(--group-${g})` }} />)}</span>
        </span>
      </span>
      <span class="fr-tcard__text">
        <span class="fr-tcard__name">{checked && <Icon name="check" />}{name}</span>
        <span class="fr-tcard__blurb">{blurb}</span>
      </span>
    </button>
  );
}

/**
 * Every theme, by kind, then yours: Settings and the switcher both show this. onLook previews
 * (null: back to the chosen one).
 * @param {{ onLook?: (what: null | { option: string, custom?: any }) => void, onMake?: () => void, labelledBy?: string }} props
 */
export function ThemeGrid({ onLook, onMake, labelledBy }) {
  const chosen = pref('appearance.theme');
  const custom = pref('appearance.custom');
  // Leaving the screen (or closing the switcher) never leaves a preview behind.
  useEffect(() => () => onLook?.(null), []);
  const saved = /** @type {Saved[]} */ (pref('appearance.saved') ?? []);
  const look = (/** @type {string} */ option, /** @type {any} */ c = undefined) => onLook?.({ option, custom: c });
  const pick = async (/** @type {string} */ option, /** @type {Saved | undefined} */ s = undefined) => {
    if (s) await setPref('appearance.custom', s);
    await setPref('appearance.theme', option);
    onLook?.(null);
  };
  // Your theme now, when it isn't one of those kept (made before saving existed, or pasted).
  const unsaved = custom && !saved.some((s) => s.id === custom.id) ? { ...custom, id: custom.id ?? 'now', name: custom.name ?? t('frame.setting.appearance.theme.custom') } : null;
  const yours = unsaved ? [unsaved, ...saved] : saved;
  const remove = async (/** @type {Saved} */ s) => {
    await setPref('appearance.saved', saved.filter((x) => x.id !== s.id));
    say(w('removed', { name: s.name }));
  };
  return (
    <div class="fr-tgrid" role="radiogroup" aria-labelledby={labelledBy} onPointerLeave={() => onLook?.(null)}>
      <ThemeCard option="system" checked={chosen === 'system'} onPick={() => pick('system')} onLook={() => look('system')} />
      {THEME_SETS.map(([kind, options]) => (
        <section key={kind} class="fr-tgrid__set" aria-label={w(`kind.${kind}`)}>
          <h3 class="fr-tgrid__kind">{w(`kind.${kind}`)}</h3>
          <div class="fr-tgrid__cards">
            {options.map((o) => <ThemeCard key={o} option={o} checked={chosen === o} onPick={() => pick(o)} onLook={() => look(o)} />)}
          </div>
        </section>
      ))}
      <section class="fr-tgrid__set" aria-label={w('kind.yours')}>
        <h3 class="fr-tgrid__kind">{w('kind.yours')}</h3>
        <div class="fr-tgrid__cards">
          {yours.map((s) => {
            const on = chosen === 'custom' && (custom?.id ?? 'now') === s.id;
            return (
              <div key={s.id} class="fr-tgrid__mine">
                <ThemeCard option="custom" saved={s} checked={on} onPick={() => pick('custom', s)} onLook={() => look('custom', s)} />
                {s !== unsaved && <button type="button" class="fr-iconbtn fr-tgrid__remove" aria-label={w('remove', { name: s.name })} title={w('remove', { name: s.name })} onClick={() => remove(s)}><Icon name="trash" /></button>}
              </div>
            );
          })}
          {onMake && (
            <button type="button" class="fr-tcard fr-tcard--make" onClick={onMake}>
              <span class="fr-tcard__mock fr-tcard__mock--make" aria-hidden="true"><Icon name="plus" /></span>
              <span class="fr-tcard__text"><span class="fr-tcard__name">{w('make')}</span><span class="fr-tcard__blurb">{w('makeBlurb')}</span></span>
            </button>
          )}
        </div>
      </section>
    </div>
  );
}

/** The maker, loaded the first time it's asked for. @param {{ open: boolean, onClose: () => void }} props */
export function MakerMount({ open, onClose }) {
  const [Maker, setMaker] = useState(/** @type {any} */ (null));
  useEffect(() => {
    if (open && !Maker) import('./ThemeMaker.jsx').then((m) => setMaker(() => m.ThemeMaker)).catch((e) => { console.warn('Theme maker:', e?.message ?? String(e)); onClose(); });
  }, [open]);
  return Maker && open ? <Maker open onClose={onClose} /> : null;
}

/** The switcher itself: a panel beside the page (no backdrop), so the page is the preview. */
export function ThemeSheet() {
  const ready = useWords('settings');
  const ref = useRef(/** @type {HTMLDialogElement | null} */ (null));
  const back = useRef(/** @type {HTMLElement | null} */ (null));
  const [making, setMaking] = useState(false);
  const open = themeOpen.value;
  const close = () => { previewTheme(null); themeOpen.value = false; };
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) {
      back.current = /** @type {HTMLElement | null} */ (document.activeElement);
      d.show();
      /** @type {HTMLElement | null} */ (d.querySelector('.fr-tcard[aria-checked="true"]') ?? d.querySelector('.fr-tcard'))?.focus({ preventScroll: false });
    }
    if (!open && d.open) { d.close(); previewTheme(null); back.current?.focus?.(); }
  });
  // Arrows move between cards (a radio group); Escape closes and goes back to the chosen theme.
  const onKey = (/** @type {KeyboardEvent} */ e) => {
    if (e.key === 'Escape') { e.preventDefault(); close(); return; }
    if (!['ArrowRight', 'ArrowLeft', 'ArrowDown', 'ArrowUp'].includes(e.key)) return;
    const cards = /** @type {HTMLElement[]} */ ([...(ref.current?.querySelectorAll('.fr-tgrid .fr-tcard') ?? [])]);
    const at = cards.indexOf(/** @type {HTMLElement} */ (document.activeElement));
    if (at < 0) return;
    e.preventDefault();
    const step = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : -1;
    cards[(at + step + cards.length) % cards.length].focus();
  };
  if (!ready) return <dialog ref={ref} class="fr-tswitch" aria-label={t('frame.go.theme')} />;
  const accent = pref('appearance.accent');
  const size = pref('appearance.textSize');
  return (
    <dialog ref={ref} class="fr-tswitch" aria-labelledby="fr-tswitch-title" onKeyDown={onKey} onCancel={(e) => { e.preventDefault(); close(); }}>
      <div class="fr-tswitch__head">
        <h2 class="fr-tswitch__title" id="fr-tswitch-title"><Icon name="palette" />{w('title')}</h2>
        <button type="button" class="fr-btn fr-btn--primary" onClick={close}>{w('done')}</button>
      </div>
      <p class="fr-tswitch__lead">{w('lead')}</p>
      <div class="fr-tswitch__body">
        <ThemeGrid labelledBy="fr-tswitch-title" onLook={previewTheme} onMake={() => setMaking(true)} />
        <fieldset class="fr-tswitch__part">
          <legend>{t('frame.setting.appearance.accent.label')}</legend>
          <div class="fr-tswitch__accents" role="radiogroup" aria-label={t('frame.setting.appearance.accent.label')}>
            {ACCENTS.map((a) => (
              <button key={a} type="button" role="radio" aria-checked={accent === a} class={`fr-tswitch__accent fr-tswitch__accent--${a}`} data-accent={a === 'theme' ? undefined : a}
                title={t(`frame.setting.appearance.accent.${a}`)} aria-label={t(`frame.setting.appearance.accent.${a}`)} onClick={() => setPref('appearance.accent', a)}>
                <i />
              </button>
            ))}
          </div>
        </fieldset>
        <fieldset class="fr-tswitch__part">
          <legend>{t('frame.setting.appearance.textSize.label')}</legend>
          <div class="fr-seg" role="radiogroup" aria-label={t('frame.setting.appearance.textSize.label')}>
            {SIZES.map((s) => <button key={s} type="button" role="radio" aria-checked={size === s} onClick={() => setPref('appearance.textSize', s)}>{t(`frame.setting.appearance.textSize.${s}`)}</button>)}
          </div>
        </fieldset>
        <a class="fr-link fr-tswitch__more" href={href('/settings/appearance')} onClick={close}><Icon name="settings" />{w('more')}</a>
      </div>
      <MakerMount open={making} onClose={() => setMaking(false)} />
    </dialog>
  );
}
