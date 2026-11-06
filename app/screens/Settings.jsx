// Settings (docs/screens.md, "Settings"): a sidebar of sections, and each section's
// settings drawn from the one list in core/settings.js, so a setting can't exist without
// appearing here (0.10.2). Appearance shows the eight themes as swatches drawn in their
// own colors, with your own themes after them (0.8.6).

import { useEffect, useState } from 'preact/hooks';
import { t, num } from '@core/catalog.js';
import { route } from '@core/router.js';
import { allSettings, setting, setSetting, isDevice, yielding, definition, CORE_SECTIONS } from '@core/settings.js';
import { moduleSections, sectionLinks } from '@core/modules.js';
import { THEMES } from '@core/themes.js';
import { customThemes, CUSTOM, paintColors } from '@core/custom-themes.js';
import { Icon } from '../components/Icon.jsx';
import { Sidebar, MenuButton } from '../components/Drawer.jsx';
import { StoragePanel } from './Storage.jsx';
import { DataPanel } from './Data.jsx';
import { FontControl, ThemesPanel, Swatch } from './Appearance.jsx';
import { ShortcutKeys } from '../components/Shortcuts.jsx';

/** The core's sections, then one per module that's on and has its own (Podcasts...). */
const sections = () => [...CORE_SECTIONS, ...moduleSections()];
/** Sections that are wholly this device's: the intro says so once. */
const SECTION_IS_DEVICE = new Set(['appearance', 'logs', 'data']);
/** Settings drawn by a control of their own (v0.5): the font lists and the shortcut keys. */
const OWN_CONTROLS = /** @type {Record<string, (p: { def: import('@core/settings.js').SettingDef, described: string }) => import('preact').JSX.Element>} */ ({
  ui_font: FontControl, reading_font: FontControl, shortcut_keys: ShortcutKeys,
});

// v0.5's panels (General's recommended settings and formats, Connections, Modules), each
// loaded the first time its section opens, so none is in the first download.
const PANELS = /** @type {Record<string, () => any>} */ ({
  general: () => import('./GeneralPanel.jsx'),
  connections: () => import('./Connections.jsx'),
  modules: () => import('./Modules.jsx'),
});
/** Sections whose panel draws all their settings itself (each service's switch in its card). */
const PANEL_DRAWS_SETTINGS = new Set(['connections']);

/** @param {{ section: string }} props */
function Panel({ section }) {
  const [Part, setPart] = useState(/** @type {any} */ (null));
  useEffect(() => {
    let alive = true;
    setPart(null);
    PANELS[section]?.().then((/** @type {any} */ m) => { if (alive) setPart(() => m.default); }, (/** @type {unknown} */ e) => console.error('a settings panel failed to load', e));
    return () => { alive = false; };
  }, [section]);
  return Part ? <Part /> : null;
}

/** One setting: its name, its line of help, and its control (0.10.2). @param {{ def: import('@core/settings.js').SettingDef, section?: string }} props */
export function SettingRow({ def, section = def.section }) {
  return (
    <div class="sy-setting">
      <label class="body" id={`setting-${def.key}-label`} for={`setting-${def.key}`}>{t(`settings.${def.key}`)}</label>
      <span class="caption sy-setting__help" id={`setting-${def.key}-help`}>{help(def, section)}</span>
      <Control def={def} />
    </div>
  );
}

/** @param {{ def: import('@core/settings.js').SettingDef }} props */
export function Control({ def }) {
  const value = setting(def.key);
  const id = `setting-${def.key}`;
  const described = `${id}-help`;
  // Decided by another setting right now (No autoplay anywhere, Captions always on): shown, not changeable.
  const fixed = yielding(def);
  const Own = OWN_CONTROLS[def.key];
  if (Own) return <Own def={def} described={described} />;
  if (def.type === 'switch') {
    return (
      <label class="sy-switch" for={id}>
        <input id={id} type="checkbox" role="switch" checked={value === true} disabled={fixed} aria-describedby={described} onChange={(e) => setSetting(def.key, /** @type {HTMLInputElement} */ (e.currentTarget).checked)} />
        <span />
      </label>
    );
  }
  if (def.type === 'time') {
    return <input id={id} class="sy-input body settings__time" type="time" value={String(value)} aria-describedby={described} onChange={(e) => setSetting(def.key, /** @type {HTMLInputElement} */ (e.currentTarget).value)} />;
  }
  if (def.type === 'number') {
    return (
      <span class="settings__range">
        <input id={id} type="range" min={def.min} max={def.max} step={def.step} value={Number(value)} aria-describedby={described} onInput={(e) => setSetting(def.key, Number(/** @type {HTMLInputElement} */ (e.currentTarget).value))} />
        <span class="meta sy-num settings__value">{def.unit ? t(`settings.unit.${def.unit}`, { n: Number(value) }) : num(Number(value))}</span>
      </span>
    );
  }
  const options = def.options ?? [];
  const numeric = typeof def.fallback === 'number';
  if (def.options === THEMES) {
    return (
      <div class="settings__themes" role="radiogroup" aria-labelledby={`${id}-label`} aria-describedby={described}>
        {THEMES.map((th) => (
          <button key={th} type="button" role="radio" aria-checked={value === th ? 'true' : 'false'} class="settings__theme" onClick={() => setSetting(def.key, th)}>
            <Swatch theme={th} />
            <span class="caption">{t(`theme.${th}`)}</span>
          </button>
        ))}
        {customThemes.value.map((c) => (
          <button key={c.key} type="button" role="radio" aria-checked={value === CUSTOM + c.key ? 'true' : 'false'} class="settings__theme" data-tip={t('themes.yours', { name: c.name })} onClick={() => setSetting(def.key, CUSTOM + c.key)}>
            <Swatch theme={c.base} colors={paintColors(c.colors)} />
            <span class="caption">{c.name}</span>
          </button>
        ))}
      </div>
    );
  }
  if (options.length <= 3) {
    return (
      <div class="sy-seg" role="radiogroup" aria-labelledby={`${id}-label`} aria-describedby={described}>
        {options.map((o) => <button key={o} type="button" role="radio" class="label" aria-checked={String(value) === o ? 'true' : 'false'} onClick={() => setSetting(def.key, numeric ? Number(o) : o)}>{t(`settings.${def.key}.${o}`)}</button>)}
      </div>
    );
  }
  return (
    <span class="sy-select">
      <select id={id} class="body" value={String(value)} aria-describedby={described} onChange={(e) => { const v = /** @type {HTMLSelectElement} */ (e.currentTarget).value; setSetting(def.key, numeric ? Number(v) : v); }}>
        {options.map((o) => <option key={o} value={o}>{t(`settings.${def.key}.${o}`)}</option>)}
      </select>
      <Icon name="down" />
    </span>
  );
}

/** Which settings a section shows right now: the schedule's times only when scheduling. */
function visible(/** @type {import('@core/settings.js').SettingDef} */ def) {
  const mode = setting('theme_mode');
  if (def.key === 'theme') return mode === 'one';
  if (def.key === 'theme_day' || def.key === 'theme_night') return mode !== 'one';
  if (def.key === 'night_from' || def.key === 'night_until') return mode === 'schedule';
  // Your own formats only when they don't follow the device (0.12.2).
  if (def.key === 'clock' || def.key === 'week_start' || def.key === 'date_order') return setting('formats') === 'own';
  return true;
}

/** A setting's line of help, with what decides it while another setting does. */
function help(/** @type {import('@core/settings.js').SettingDef} */ def, /** @type {string} */ section) {
  const own = t(`settings.${def.key}.help`);
  const device = isDevice(def) && !SECTION_IS_DEVICE.has(section) ? ` ${t('settings.thisDevice')}` : '';
  const by = def.yields && yielding(def) ? ` ${t('settings.decidedBy', { name: t(`settings.${def.yields.to}`), section: t(`settings.section.${definition(def.yields.to)?.section ?? 'accessibility'}`) })}` : '';
  return `${own}${device}${by}`.trim();
}

export function SettingsScreen() {
  const SECTIONS = sections();
  const section = SECTIONS.includes(route.value.params.section) ? route.value.params.section : 'appearance';
  const defs = PANEL_DRAWS_SETTINGS.has(section) ? [] : allSettings().filter((d) => d.section === section && !d.hidden && visible(d));
  return (
    <>
      <Sidebar label={t('settings.title')} title={t('settings.title')}>
        <nav class="sy-side side__list" aria-label={t('settings.sections')}>
          {SECTIONS.map((s) => (
            <a key={s} href={`/settings/${s}`} class="body" aria-current={section === s ? 'page' : undefined}>
              <span class="sy-side__name">{t(`settings.section.${s}`)}</span>
            </a>
          ))}
          <a href="/setup" class="body"><span class="sy-side__name">{t('settings.runSetup')}</span></a>
          <a href="/about" class="body"><span class="sy-side__name">{t('settings.about')}</span></a>
          <a href="/privacy" class="body"><span class="sy-side__name">{t('legal.privacy')}</span></a>
          <a href="/terms" class="body"><span class="sy-side__name">{t('legal.terms')}</span></a>
        </nav>
      </Sidebar>
      <main class="frame__main" aria-labelledby="screen-title">
        <div class="toolbar">
          <MenuButton />
          <h1 class="screen-title toolbar__title" id="screen-title">{t(`settings.section.${section}`)}</h1>
        </div>
        <div class="list settings">
          <p class="meta muted settings__intro">{t(`settings.section.${section}.intro`)}</p>
          {sectionLinks(section).length > 0 && <p class="meta settings__intro settings__links">{sectionLinks(section).map((l, i) => <span key={l.href}>{i > 0 && ' · '}<a href={l.href} target="_blank" rel="noopener noreferrer">{t(l.label)}</a></span>)}</p>}
          {section === 'storage' && <StoragePanel />}
          {section === 'data' && <DataPanel />}
          {section === 'accessibility' && <p class="meta settings__intro"><a href="/settings/appearance">{t('settings.section.accessibility.appearance')}</a></p>}
          {defs.length > 0 && <div class="sy-panel settings__group">
            {defs.map((def) => <SettingRow key={def.key} def={def} section={section} />)}
          </div>}
          {section === 'appearance' && <ThemesPanel />}
          {section in PANELS && <Panel section={section} />}
        </div>
      </main>
    </>
  );
}
