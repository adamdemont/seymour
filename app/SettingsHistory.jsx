// Settings, Advanced (12.16): Recent changes, the last 20 settings changed on this device,
// each with Undo; and a settings file, made and brought in, so a new browser or a fresh start
// takes your settings in one step. A file brings only settings Seymour knows, each checked
// against its choices; the rest of it is left out.

import { useRef } from 'preact/hooks';
import { t } from '@core/catalog.js';
import { when } from '@core/time.js';
import { SETTINGS, BY_KEY } from './settings-list.js';
import { pref, setPref } from './prefs.js';
import { say } from './toast.jsx';
import { download } from './reading.js';
import { useWords } from './words.js';

const FORMAT = 'seymour-settings';

/** @typedef {import('./settings-list.js').SettingDef} SettingDef */

/** A setting's value in words. @param {SettingDef} d @param {any} v */
function valueWords(d, v) {
  if (d.kind === 'switch') return t(v ? 'frame.history.on' : 'frame.history.off');
  if (d.kind === 'voice') return v ? String(v) : t('frame.history.default');
  return t(`${d.words ?? `frame.setting.${d.key}`}.${v}`);
}

/** Whether a value is one this setting takes. @param {SettingDef} d @param {any} v */
function fits(d, v) {
  if (d.kind === 'switch') return typeof v === 'boolean';
  if (d.kind === 'voice') return typeof v === 'string' && v.length < 200;
  return (d.options ?? []).some((o) => JSON.stringify(o) === JSON.stringify(v));
}

/** Every setting in Settings that isn't at its default, as a file. */
export function settingsFile() {
  /** @type {Record<string, any>} */ const settings = {};
  for (const d of SETTINGS) if (JSON.stringify(pref(d.key)) !== JSON.stringify(d.fallback)) settings[d.key] = pref(d.key);
  return JSON.stringify({ format: FORMAT, version: 1, settings }, null, 2);
}

/**
 * The settings in a file that Seymour knows and that take the value given.
 * @param {string} text
 * @returns {{ use: [string, any][], skipped: number } | null} null when it isn't a settings file
 */
export function readSettingsFile(text) {
  let data;
  try { data = JSON.parse(text); } catch { return null; }
  if (data?.format !== FORMAT || typeof data.settings !== 'object' || !data.settings) return null;
  /** @type {[string, any][]} */ const use = [];
  let skipped = 0;
  for (const [k, v] of Object.entries(data.settings)) {
    const d = BY_KEY[k];
    if (d && fits(d, v)) use.push([k, v]); else skipped += 1;
  }
  return { use, skipped };
}

export function SettingsHistory() {
  const words = useWords('settings');
  const file = useRef(/** @type {HTMLInputElement | null} */ (null));
  const list = /** @type {{ key: string, was: any, now: any, at: number }[]} */ (pref('settings.history') ?? []).filter((h) => BY_KEY[h.key]);
  const now = Date.now();
  const undo = async (/** @type {number} */ i) => {
    const h = list[i];
    await setPref(h.key, h.was);
    say(t('frame.history.undone', { name: t(`frame.setting.${h.key}.label`) }));
  };
  const bring = async (/** @type {File} */ f) => {
    const got = readSettingsFile(await f.text());
    if (!got) { say(t('frame.history.notAFile')); return; }
    const before = got.use.map(([k]) => /** @type {[string, any]} */ ([k, pref(k)]));
    for (const [k, v] of got.use) await setPref(k, v);
    say(t('frame.history.brought', { n: got.use.length, skipped: got.skipped }), async () => { for (const [k, v] of before) await setPref(k, v); }, t('frame.undo'));
  };
  if (!words) return null;
  return (
    <>
      <section class="fr-setcard" aria-labelledby="group-history">
        <h2 class="fr-setcard__title" id="group-history">{t('frame.history.title')}</h2>
        {list.length ? (
          <ul class="fr-history">
            {list.map((h, i) => {
              const d = BY_KEY[h.key];
              return (
                <li key={`${h.key}-${h.at}`} class="fr-setrow">
                  <span class="fr-setrow__text">
                    <span class="fr-setrow__label">{t(`frame.setting.${h.key}.label`)}</span>
                    <span class="fr-setrow__help">{t('frame.history.change', { from: valueWords(d, h.was), to: valueWords(d, h.now), when: when(h.at, now) })}</span>
                  </span>
                  <button type="button" class="fr-btn fr-btn--quiet" disabled={JSON.stringify(pref(h.key)) === JSON.stringify(h.was)} onClick={() => undo(i)}>{t('frame.undo')}</button>
                </li>
              );
            })}
          </ul>
        ) : <p class="fr-setrow__help">{t('frame.history.none')}</p>}
      </section>
      <section class="fr-setcard" aria-labelledby="group-settings-file">
        <h2 class="fr-setcard__title" id="group-settings-file">{t('frame.history.fileTitle')}</h2>
        <p class="fr-setrow__help">{t('frame.history.fileHelp')}</p>
        <div class="fr-toolbar">
          <button type="button" class="fr-btn" onClick={() => download(`Seymour settings ${new Date().toLocaleDateString('en-CA')}.json`, settingsFile(), 'application/json')}>{t('frame.history.export')}</button>
          <button type="button" class="fr-btn fr-btn--quiet" onClick={() => file.current?.click()}>{t('frame.history.import')}</button>
          <input ref={file} type="file" accept=".json,application/json" hidden onChange={(e) => { const f = /** @type {HTMLInputElement} */ (e.currentTarget).files?.[0]; if (f) bring(f); /** @type {HTMLInputElement} */ (e.currentTarget).value = ''; }} />
        </div>
      </section>
    </>
  );
}
