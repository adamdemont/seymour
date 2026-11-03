// Settings (docs/screens.md, "Settings"): a sidebar of sections, and each section's
// settings drawn from the one list in core/settings.js, so a setting can't exist without
// appearing here (0.10.2). Appearance shows the eight themes as swatches drawn in their
// own colors.

import { t } from '@core/catalog.js';
import { route } from '@core/router.js';
import { allSettings, setting, setSetting, isDevice } from '@core/settings.js';
import { moduleSections } from '@core/modules.js';
import { THEMES } from '@core/themes.js';
import { Icon } from '../components/Icon.jsx';
import { Sidebar, MenuButton } from '../components/Drawer.jsx';
import { StoragePanel } from './Storage.jsx';
import { DataPanel } from './Data.jsx';

const CORE_SECTIONS = ['appearance', 'reading', 'playback', 'updates', 'storage', 'data', 'logs'];
/** The core's sections, then one per module that has its own (Podcasts...). */
const sections = () => [...CORE_SECTIONS, ...moduleSections()];
/** Sections that are wholly this device's: the intro says so once. */
const SECTION_IS_DEVICE = new Set(['appearance', 'logs', 'data']);

/** @param {{ def: import('@core/settings.js').SettingDef }} props */
function Control({ def }) {
  const value = setting(def.key);
  const id = `setting-${def.key}`;
  if (def.type === 'switch') {
    return (
      <label class="sy-switch" for={id}>
        <input id={id} type="checkbox" role="switch" checked={value === true} onChange={(e) => setSetting(def.key, /** @type {HTMLInputElement} */ (e.currentTarget).checked)} />
        <span />
      </label>
    );
  }
  if (def.type === 'time') {
    return <input id={id} class="sy-input body settings__time" type="time" value={String(value)} onChange={(e) => setSetting(def.key, /** @type {HTMLInputElement} */ (e.currentTarget).value)} />;
  }
  if (def.type === 'number') {
    return (
      <span class="settings__range">
        <input id={id} type="range" min={def.min} max={def.max} step={def.step} value={Number(value)} onInput={(e) => setSetting(def.key, Number(/** @type {HTMLInputElement} */ (e.currentTarget).value))} />
        <span class="meta sy-num settings__value">{def.unit ? t(`settings.unit.${def.unit}`, { n: Number(value) }) : `${String(value)}${def.key === 'text_size' ? '%' : ''}`}</span>
      </span>
    );
  }
  const options = def.options ?? [];
  const numeric = typeof def.fallback === 'number';
  if (def.options === THEMES) {
    return (
      <div class="settings__themes" role="radiogroup" aria-labelledby={`${id}-label`}>
        {THEMES.map((th) => (
          <button key={th} type="button" role="radio" aria-checked={value === th ? 'true' : 'false'} class="settings__theme" onClick={() => setSetting(def.key, th)} title={t(`theme.${th}`)}>
            <span class="settings__swatch" data-theme={th}><span class="settings__swatch-ink" /><span class="settings__swatch-accent" /></span>
            <span class="caption">{t(`theme.${th}`)}</span>
          </button>
        ))}
      </div>
    );
  }
  if (options.length <= 3) {
    return (
      <div class="sy-seg" role="radiogroup" aria-labelledby={`${id}-label`}>
        {options.map((o) => <button key={o} type="button" role="radio" class="label" aria-checked={String(value) === o ? 'true' : 'false'} onClick={() => setSetting(def.key, numeric ? Number(o) : o)}>{t(`settings.${def.key}.${o}`)}</button>)}
      </div>
    );
  }
  return (
    <span class="sy-select">
      <select id={id} class="body" value={String(value)} onChange={(e) => { const v = /** @type {HTMLSelectElement} */ (e.currentTarget).value; setSetting(def.key, numeric ? Number(v) : v); }}>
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
  return true;
}

export function SettingsScreen() {
  const SECTIONS = sections();
  const section = SECTIONS.includes(route.value.params.section) ? route.value.params.section : 'appearance';
  const defs = allSettings().filter((d) => d.section === section && !d.hidden && visible(d));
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
        </nav>
      </Sidebar>
      <main class="frame__main" aria-labelledby="screen-title">
        <div class="toolbar">
          <MenuButton />
          <h1 class="screen-title toolbar__title" id="screen-title">{t(`settings.section.${section}`)}</h1>
        </div>
        <div class="list settings">
          <p class="meta muted settings__intro">{t(`settings.section.${section}.intro`)}</p>
          {section === 'storage' && <StoragePanel />}
          {section === 'data' && <DataPanel />}
          <div class="sy-panel settings__group">
            {defs.map((def) => (
              <div key={def.key} class="sy-setting">
                <label class="body" id={`setting-${def.key}-label`} for={`setting-${def.key}`}>{t(`settings.${def.key}`)}</label>
                <span class="caption sy-setting__help">{t(`settings.${def.key}.help`)}{isDevice(def) && !SECTION_IS_DEVICE.has(section) ? ` ${t('settings.thisDevice')}` : ''}</span>
                <Control def={def} />
              </div>
            ))}
          </div>
        </div>
      </main>
    </>
  );
}
