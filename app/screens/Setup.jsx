// Setup (docs/screens.md, "Setup"; 0.10.5): the first time Seymour opens, and again from
// Settings. One step a screen, each skippable, with Back and a step count. The cloud
// storage and connection steps arrive with their modules; a second device skips the
// library steps once sync exists.

import { useEffect, useState } from 'preact/hooks';
import { t } from '@core/catalog.js';
import { navigate, route } from '@core/router.js';
import { useQuery } from '@core/use-query.js';
import { setting, setSetting, device, followsDevice, deviceLargerText, activeTheme } from '@core/settings.js';
import { THEMES, DARK_THEMES } from '@core/themes.js';
import { reducedMotion } from '@core/appearance.js';
import { starterSet, installDefaults } from '@core/taxonomy.js';
import { notify } from '@core/notices.js';
import { Icon } from '../components/Icon.jsx';
import { ImportPanel } from './Import.jsx';
import markLight from '../../brand/logo/mark-small.svg';

const STEPS = ['welcome', 'install', 'library', 'settings', 'categories', 'accessibility', 'done'];

/** The browser's install prompt, kept until the Install step asks for it. */
/** @type {any} */ let installEvent = null;
if (typeof addEventListener !== 'undefined') addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); installEvent = e; });

function platform() {
  const ua = navigator.userAgent;
  if (/iPhone|iPad|iPod/.test(ua)) return 'ios';
  if (/Android/.test(ua)) return 'android';
  return 'desktop';
}

export function SetupScreen() {
  // /setup/<step> opens at that step (Install Seymour, a fix in Logs).
  const [step, setStep] = useState(Math.max(0, STEPS.indexOf(route.value.params.step ?? '')));
  const cats = useQuery('categories.all');
  const tags = useQuery('tags.all');
  const set = starterSet();
  const allKeys = () => new Set([...set.categories.flatMap((c) => [c.name, ...c.subcategories.map((s) => `${c.name}/${s}`)]), ...set.tags.map((g) => g.name)]);
  const [picked, setPicked] = useState(allKeys());
  // Which categories show their subcategories (a button beside each, not a summary around its checkbox).
  const [showing, setShowing] = useState(/** @type {Set<string>} */ (new Set()));
  const flip = (/** @type {string} */ name) => setShowing((was) => { const next = new Set(was); if (next.has(name)) next.delete(name); else next.add(name); return next; });
  const [installed, setInstalled] = useState(matchMedia('(display-mode: standalone)').matches);
  useEffect(() => { document.documentElement.dataset.setup = 'true'; return () => { delete document.documentElement.dataset.setup; }; }, []);
  const name = STEPS[step];
  const next = () => setStep(Math.min(step + 1, STEPS.length - 1));
  const back = () => setStep(Math.max(step - 1, 0));
  async function finish() {
    await setSetting('setup_done', true);
    navigate('/items/unread', { replace: true });
  }
  async function applyCategories() {
    const n = await installDefaults(/** @type {any[]} */ (cats.result.value ?? []), /** @type {any[]} */ (tags.result.value ?? []), { only: picked });
    if (n) notify(t('organize.installed', { n }), { kind: 'ok' });
    next();
  }
  const toggle = (/** @type {string} */ k) => { const n = new Set(picked); if (n.has(k)) n.delete(k); else n.add(k); setPicked(n); };
  const os = platform();
  return (
    <main class="setup" aria-labelledby="setup-title">
      <div class="setup__card sy-panel">
        <p class="caption muted setup__count">{t('setup.step', { n: step + 1, of: STEPS.length })}</p>
        {name === 'welcome' && (
          <>
            <img class="setup__logo" src={markLight} alt="" width="64" height="64" />
            <h1 class="screen-title" id="setup-title">{t('setup.welcome.title')}</h1>
            <p class="body">{t('setup.welcome.text')}</p>
            <p class="meta muted setup__legal">{t('setup.welcome.legal')} <a href="/privacy">{t('legal.privacy')}</a> · <a href="/terms">{t('legal.terms')}</a></p>
          </>
        )}
        {name === 'install' && (
          <>
            <h1 class="screen-title" id="setup-title">{t('setup.install.title')}</h1>
            <p class="body">{t('setup.install.why')}</p>
            {installed ? <p class="body"><Icon name="check" /> {t('setup.install.done')}</p> : (
              <>
                <p class="body">{t(`setup.install.${os}`)}</p>
                {installEvent && <button class="sy-btn sy-btn--primary label" type="button" onClick={async () => { installEvent.prompt(); const r = await installEvent.userChoice; if (r?.outcome === 'accepted') setInstalled(true); installEvent = null; }}><Icon name="download" />{t('setup.install.button')}</button>}
              </>
            )}
          </>
        )}
        {name === 'library' && (
          <>
            <h1 class="screen-title" id="setup-title">{t('setup.library.title')}</h1>
            <p class="body">{t('setup.library.text')}</p>
            <ImportPanel />
          </>
        )}
        {name === 'settings' && (
          <>
            <h1 class="screen-title" id="setup-title">{t('setup.settings.title')}</h1>
            <p class="body">{t('setup.settings.text')}</p>
            <div class="settings__themes" role="radiogroup" aria-label={t('settings.theme')}>
              {THEMES.map((th) => (
                <button key={th} type="button" role="radio" aria-checked={setting('theme') === th ? 'true' : 'false'} class="settings__theme" onClick={() => setSetting('theme', th)}>
                  <span class="settings__swatch" data-theme={th}><span class="settings__swatch-ink" /><span class="settings__swatch-accent" /></span>
                  <span class="caption">{t(`theme.${th}`)}</span>
                </button>
              ))}
            </div>
            <label class="sy-switch body setup__switch"><input type="checkbox" role="switch" checked={setting('theme_mode') === 'device'} onChange={(e) => setSetting('theme_mode', /** @type {HTMLInputElement} */ (e.currentTarget).checked ? 'device' : 'one')} /><span /> {t('settings.theme_mode.device')}</label>
            <label class="sy-switch body setup__switch"><input type="checkbox" role="switch" checked={setting('mark_read_on_open') !== false} onChange={(e) => setSetting('mark_read_on_open', /** @type {HTMLInputElement} */ (e.currentTarget).checked)} /><span /> {t('settings.mark_read_on_open')}</label>
          </>
        )}
        {name === 'categories' && (
          <>
            <h1 class="screen-title" id="setup-title">{t('setup.categories.title')}</h1>
            <p class="body">{t('setup.categories.text')}</p>
            <div class="add__actions">
              <button class="sy-btn sy-btn--quiet label" type="button" onClick={() => setPicked(allKeys())}>{t('setup.selectAll')}</button>
              <button class="sy-btn sy-btn--quiet label" type="button" onClick={() => setPicked(new Set())}>{t('setup.selectNone')}</button>
              <button class="sy-btn sy-btn--quiet label" type="button" onClick={() => setPicked(new Set(set.categories.flatMap((c) => [c.name, ...c.subcategories.map((s) => `${c.name}/${s}`)])))}>{t('setup.categoriesOnly')}</button>
            </div>
            <div class="setup__picks">
              {set.categories.map((c, i) => (
                <div key={c.name} class="setup__cat">
                  <div class="setup__catRow body">
                    <label class="sy-check"><input type="checkbox" checked={picked.has(c.name)} onChange={() => toggle(c.name)} /><span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 6 9 17l-5-5" /></svg></span><span class="sy-dot" style={`background:${c.color}`} /> {c.name}</label>
                    <button type="button" class="sy-btn sy-btn--quiet caption setup__subsToggle" aria-expanded={showing.has(c.name) ? 'true' : 'false'} aria-controls={`setup-subs-${i}`} aria-label={`${c.name}: ${t('setup.subcount', { n: c.subcategories.filter((s) => picked.has(`${c.name}/${s}`)).length, of: c.subcategories.length })}`} onClick={() => flip(c.name)}>
                      {t('setup.subcount', { n: c.subcategories.filter((s) => picked.has(`${c.name}/${s}`)).length, of: c.subcategories.length })}<Icon name="down" />
                    </button>
                  </div>
                  {showing.has(c.name) && <div class="setup__subs" id={`setup-subs-${i}`}>{c.subcategories.map((s) => <label key={s} class="sy-check caption"><input type="checkbox" checked={picked.has(`${c.name}/${s}`)} disabled={!picked.has(c.name)} onChange={() => toggle(`${c.name}/${s}`)} /><span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 6 9 17l-5-5" /></svg></span>{s}</label>)}</div>}
                </div>
              ))}
              <div class="setup__tags">{set.tags.map((g) => <label key={g.name} class="sy-check body"><input type="checkbox" checked={picked.has(g.name)} onChange={() => toggle(g.name)} /><span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 6 9 17l-5-5" /></svg></span><span class="sy-dot" style={`background:${g.color}`} /> {g.name}</label>)}</div>
            </div>
          </>
        )}
        {name === 'accessibility' && (
          <>
            <h1 class="screen-title" id="setup-title">{t('setup.accessibility.title')}</h1>
            <p class="body">{t('setup.accessibility.text')}</p>
            <AccessibilityPicks />
          </>
        )}
        {name === 'done' && (
          <>
            <h1 class="screen-title" id="setup-title">{t('setup.done.title')}</h1>
            <p class="body">{t('setup.done.text')}</p>
          </>
        )}
        <div class="setup__foot">
          {step > 0 && <button class="sy-btn sy-btn--quiet label" type="button" onClick={back}><Icon name="back" />{t('setup.back')}</button>}
          <span class="toolbar__gap" />
          {name !== 'done' && name !== 'categories' && <button class="sy-btn sy-btn--quiet label" type="button" onClick={next}>{t('setup.skip')}</button>}
          {name === 'categories' && <button class="sy-btn sy-btn--quiet label" type="button" onClick={next}>{t('setup.skip')}</button>}
          {name === 'categories' ? <button class="sy-btn sy-btn--primary label" type="button" disabled={!picked.size} onClick={applyCategories}>{t('setup.addPicked', { n: picked.size })}</button>
            : name === 'done' ? <button class="sy-btn sy-btn--primary label" type="button" onClick={finish}>{t('setup.finish')}</button>
            : <button class="sy-btn sy-btn--primary label" type="button" onClick={next}>{t('setup.next')}</button>}
        </div>
      </div>
    </main>
  );
}

/**
 * Setup's Accessibility step (0.8.14): each option as a checkbox, the first four ticked
 * where the device already asks for them (reduced motion, high contrast, dark mode, larger
 * text). A tick changes the setting at once, so the step shows what it does.
 */
function AccessibilityPicks() {
  const followed = (/** @type {boolean} */ asks) => asks && followsDevice();
  /** @type {Array<{ key: string, on: boolean, set: (on: boolean) => unknown }>} */
  const picks = [
    { key: 'reduce_motion', on: reducedMotion(), set: (on) => setSetting('reduce_motion', on ? (followed(device.motion.value) ? 'device' : 'on') : 'off') },
    { key: 'high_contrast', on: activeTheme.value === 'contrast', set: (on) => setSetting('high_contrast', on ? (followed(device.contrast.value || device.forcedColors.value) ? 'device' : 'on') : 'off') },
    { key: 'dark', on: activeTheme.value === 'contrast' ? followed(device.dark.value) : DARK_THEMES.has(activeTheme.value), set: async (on) => { if (on && followed(device.dark.value)) { await setSetting('theme_mode', 'device'); return; } await setSetting('theme_mode', 'one'); await setSetting('theme', on ? 'midnight' : 'daylight'); } },
    { key: 'larger_text', on: Number(setting('text_size')) > 15 || followed(deviceLargerText()), set: (on) => setSetting('text_size', on ? Math.max(18, Number(setting('text_size'))) : 15) },
    ...['larger_targets', 'strong_focus', 'underline_links', 'shapes', 'reduce_transparency', 'captions_always', 'no_autoplay'].map((key) => ({ key, on: setting(key) === true, set: (/** @type {boolean} */ on) => setSetting(key, on) })),
    { key: 'notice_time', on: setting('notice_time') === 'dismiss', set: (on) => setSetting('notice_time', on ? 'dismiss' : 'normal') },
  ];
  return (
    <div class="setup__access">
      {picks.map((p) => (
        <label key={p.key} class="sy-check body">
          <input type="checkbox" name={`access-${p.key}`} checked={p.on} onChange={(e) => p.set(/** @type {HTMLInputElement} */ (e.currentTarget).checked)} />
          <span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 6 9 17l-5-5" /></svg></span>
          {t(`setup.accessibility.${p.key}`)}
        </label>
      ))}
    </div>
  );
}
