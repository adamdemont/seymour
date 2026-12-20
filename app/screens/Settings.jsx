// Settings (/settings, /settings/<group>; docs/screens.md, Settings; prototype round 1):
// the groups down the left (a row of chips on a phone), a search that finds a setting by
// its name or help in every group, and Changed from default with Reset. Settings that stay
// on this device say so. Following, Needs attention, the Trash and Bring your stuff are
// screens of their own, linked under the groups.

import { OutsideServices } from '../OutsideServices.jsx';
import { useState, useEffect, useRef } from 'preact/hooks';
import { t, num } from '@core/catalog.js';
import { useWords } from '../words.js';
import { feedbackHref, installed, versionWords } from '@core/feedback.js';
import { openFeedback } from '../feedback-open.js';
import { loaded, pref, setPref } from '../prefs.js';
import { route, href } from '../router.js';
import { GROUPS, SETTINGS, SHOWN, PARTS, shownGroup } from '../settings-list.js';
import { SocialAccounts } from '../SocialAccounts.jsx';
import { ScreenHead, Empty } from '../ui.jsx';
import { Icon } from '../Icon.jsx';
import { MutedWords } from '../MutedWords.jsx';
import { StorageCard } from '../StorageCard.jsx';
import { SyncSettings } from '../SyncSettings.jsx';
import { ImportExport } from '../ImportExport.jsx';
import { PrivacyClear } from '../PrivacyClear.jsx';
import { AppLock } from '../AppLock.jsx';
import { PrivateCategories } from '../PrivateCategories.jsx';
import { useQuery } from '../library.js';
import { TOP, isBuilt, sectionsOf } from '../modules/registry.js';
import { SWITCHABLE } from '../sections.js';
import { isOn } from '../sections-on.js';
import { LinkSites } from '../LinkSites.jsx';
import { RequestsLog } from '../RequestsLog.jsx';
import { SettingsHistory } from '../SettingsHistory.jsx';
import { NotifyCard } from '../NotifyCard.jsx';
import { GuideCard } from '../Guide.jsx';
import { DemoCard } from '../DemoBanner.jsx';
import { PICTURE_KEYS } from '../Help.jsx';
import { BINDINGS, keyOf, refuse, bind, resetKeys } from '../keymap.js';
import { say } from '../toast.jsx';
import { voiceFor } from '../reading.js';
import { THEMES } from '../looks.js';

/** @typedef {import('../settings-list.js').SettingDef} SettingDef */

const same = (/** @type {any} */ a, /** @type {any} */ b) => JSON.stringify(a) === JSON.stringify(b);
const changed = () => SETTINGS.filter((d) => !same(pref(d.key), d.fallback));
const label = (/** @type {SettingDef} */ d) => t(`frame.setting.${d.key}.label`);
const help = (/** @type {SettingDef} */ d) => t(`frame.setting.${d.key}.help`);
const optionWords = (/** @type {SettingDef} */ d, /** @type {any} */ o) => t(`${d.words ?? `frame.setting.${d.key}`}.${o}`);

/** Each group's icon in the list on a computer, drawn here so the first download doesn't carry them. */
/** @type {Record<string, import('preact').JSX.Element>} */
const GROUP_ICONS = {
  general: <path d="M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M1 14h6M9 8h6M17 16h6" />,
  appearance: <><circle cx="12" cy="12" r="9" /><path d="M12 3v18" /><path d="M12 3a9 9 0 0 1 0 18z" fill="currentColor" /></>,
  reading: <path d="M2 4h6a4 4 0 0 1 4 4v13a3 3 0 0 0-3-3H2zM22 4h-6a4 4 0 0 0-4 4v13a3 3 0 0 1 3-3h7z" />,
  playback: <><circle cx="12" cy="12" r="9" /><path d="M10 8l6 4-6 4z" /></>,
  sections: <><rect x="3" y="3" width="7" height="7" rx="1" /><rect x="14" y="3" width="7" height="7" rx="1" /><rect x="3" y="14" width="7" height="7" rx="1" /><rect x="14" y="14" width="7" height="7" rx="1" /></>,
  notifications: <path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9M10.3 21a1.94 1.94 0 0 0 3.4 0" />,
  connections: <path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71" />,
  sync: <path d="M21 12a9 9 0 0 1-15.5 6.3L3 16M3 12a9 9 0 0 1 15.5-6.3L21 8M21 3v5h-5M3 21v-5h5" />,
  storage: <><ellipse cx="12" cy="5" rx="9" ry="3" /><path d="M3 5v14a9 3 0 0 0 18 0V5M3 12a9 3 0 0 0 18 0" /></>,
  io: <path d="M8 3L4 7l4 4M4 7h16M16 21l4-4-4-4M20 17H4" />,
  privacy: <><rect x="3" y="11" width="18" height="11" rx="2" /><path d="M7 11V7a5 5 0 0 1 10 0v4" /></>,
  keyboard: <><rect x="2" y="5" width="20" height="14" rx="2" /><path d="M6 9h.01M10 9h.01M14 9h.01M18 9h.01M8 15h8" /></>,
  accessibility: <><circle cx="12" cy="4.5" r="1.5" /><path d="M5 8l7 1.5L19 8M12 9.5V15M9 21l3-6 3 6" /></>,
  advanced: <path d="M16 18l6-6-6-6M8 6l-6 6 6 6" />,
  about: <><circle cx="12" cy="12" r="9" /><path d="M12 16v-4M12 8h.01" /></>,
  places: <><path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0z" /><circle cx="12" cy="10" r="3" /></>,
  data: <><ellipse cx="12" cy="5" rx="9" ry="3" /><path d="M3 5v14a9 3 0 0 0 18 0V5M3 12a9 3 0 0 0 18 0" /></>,
  help: <><circle cx="12" cy="12" r="9" /><path d="M9.1 9a3 3 0 0 1 5.8 1c0 2-3 3-3 3M12 17h.01" /></>,
};

/** @param {{ g: string }} props */
function GroupIcon({ g }) {
  return <svg class="fr-icon fr-snav__gicon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">{GROUP_ICONS[g] ?? null}</svg>;
}

/**
 * Listen's voice (round 19): the browser's own voices, those for this language first, and
 * Hear it, which says a sentence in the voice and speed chosen.
 * @param {{ id: string, value: string, onPick: (v: string) => void }} props
 */
function VoicePick({ id, value, onPick }) {
  const synth = globalThis.speechSynthesis;
  const [voices, setVoices] = useState(() => synth?.getVoices() ?? []);
  useEffect(() => {
    if (!synth) return undefined;
    const got = () => setVoices(synth.getVoices());
    synth.addEventListener?.('voiceschanged', got);
    got();
    return () => synth.removeEventListener?.('voiceschanged', got);
  }, []);
  const lang = (navigator.language || 'en').slice(0, 2);
  const sorted = [...voices].sort((a, b) => Number(b.lang.startsWith(lang)) - Number(a.lang.startsWith(lang)) || a.name.localeCompare(b.name));
  const hear = () => {
    if (!synth) return;
    synth.cancel();
    const u = new SpeechSynthesisUtterance(t('frame.setting.reading.voice.sample'));
    u.lang = navigator.language || 'en-US';
    voiceFor(u, null);
    synth.speak(u);
  };
  return (
    <span class="fr-voicepick">
      <select class="fr-select" id={id} value={value} aria-describedby={`${id}-help`} onChange={(e) => onPick(/** @type {HTMLSelectElement} */ (e.currentTarget).value)}>
        <option value="">{t('frame.setting.reading.voice.device')}</option>
        {sorted.map((v) => <option key={v.voiceURI} value={v.voiceURI}>{`${v.name} (${v.lang})`}</option>)}
      </select>
      {synth && <button type="button" class="fr-btn fr-btn--quiet" onClick={hear}>{t('frame.setting.reading.voice.hear')}</button>}
    </span>
  );
}

/** Make your own theme (or change it): opens the maker, loaded the first time it's asked for. @param {{ has: boolean }} props */
function ThemeMakerButton({ has }) {
  const [Maker, setMaker] = useState(/** @type {any} */ (null));
  const [open, setOpen] = useState(false);
  const go = () => {
    if (Maker) { setOpen(true); return; }
    import('../ThemeMaker.jsx').then((m) => { setMaker(() => m.ThemeMaker); setOpen(true); }).catch((e) => console.warn('Theme maker:', e?.message ?? String(e)));
  };
  return (
    <div class="fr-themes__picks">
      <button type="button" class="fr-btn" onClick={go}><Icon name="plus" />{t(has ? 'frame.setting.tmaker.change' : 'frame.setting.tmaker.make')}</button>
      <span class="fr-setrow__help" style={{ alignSelf: 'center', marginTop: 0 }}>{t('frame.setting.tmaker.makeHelp')}</span>
      {Maker && open && <Maker open onClose={() => setOpen(false)} />}
    </div>
  );
}

/** One setting: its name, help and control, and Reset when it isn't at its default. @param {{ def: SettingDef }} props */
function Row({ def }) {
  const value = pref(def.key);
  const id = `setting-${def.key.replace(/\./g, '-')}`;
  const isChanged = !same(value, def.fallback);
  let control;
  if (def.kind === 'switch') {
    control = <input type="checkbox" role="switch" class="fr-switch" id={id} checked={!!value} aria-describedby={`${id}-help`} onChange={(e) => setPref(def.key, /** @type {HTMLInputElement} */ (e.currentTarget).checked)} />;
  } else if (def.kind === 'theme') {
    // Each theme as a small card in its own colors (data-theme on the swatch sets them); Your theme
    // in your colors once you've made one, and the theme maker under them (app/ThemeMaker.jsx).
    const mine = pref('appearance.custom');
    control = (
      <div class="fr-themes__wrap" style={{ width: '100%' }}>
        <div class="fr-themes" role="radiogroup" aria-labelledby={`${id}-label`} aria-describedby={`${id}-help`}>
          {(def.options ?? []).filter((o) => o !== 'custom' || mine).map((o) => (
            <button key={o} type="button" role="radio" aria-checked={value === o} data-value={o} class="fr-themes__pick" onClick={() => setPref(def.key, o)}>
              {o === 'custom'
                ? <span class="fr-themes__swatch fr-themes__swatch--mine" style={{ '--canvas': mine.canvas, '--surface': mine.surface, '--accent': mine.accent, '--rule': mine.surface }} aria-hidden="true"><span /><span /></span>
                : <span class="fr-themes__swatch" data-theme={o === 'system' ? undefined : THEMES[o]} style={o === 'system' ? { '--accent': '#267937' } : undefined} aria-hidden="true"><span /><span /></span>}
              {optionWords(def, o)}
            </button>
          ))}
        </div>
        <ThemeMakerButton has={Boolean(mine)} />
      </div>
    );
  } else if (def.kind === 'voice') {
    control = <VoicePick id={id} value={String(value ?? '')} onPick={(v) => setPref(def.key, v)} />;
  } else if (def.kind === 'seg') {
    control = (
      <div class="fr-seg" role="radiogroup" aria-labelledby={`${id}-label`}>
        {(def.options ?? []).map((o) => (
          <button key={String(o)} type="button" role="radio" aria-checked={same(value, o)} onClick={() => setPref(def.key, o)}>{optionWords(def, o)}</button>
        ))}
      </div>
    );
  } else {
    control = (
      <select class="fr-select" id={id} value={String(value)} aria-describedby={`${id}-help`}
        onChange={(e) => { const v = /** @type {HTMLSelectElement} */ (e.currentTarget).value; setPref(def.key, typeof def.fallback === 'number' ? Number(v) : v); }}>
        {(def.options ?? []).map((o) => <option key={String(o)} value={String(o)}>{optionWords(def, o)}</option>)}
      </select>
    );
  }
  return (
    <div class={`fr-setrow ${isChanged ? 'is-changed' : ''}`}>
      <div class="fr-setrow__text">
        <label class="fr-setrow__label" id={`${id}-label`} for={def.kind === 'seg' ? undefined : id}>{label(def)}</label>
        {def.device && <span class="fr-badge">{t('frame.settings.thisDevice')}</span>}
        {isChanged && <button type="button" class="fr-link" onClick={() => setPref(def.key, def.fallback)}>{t('frame.settings.reset')}</button>}
        <p class="fr-setrow__help" id={`${id}-help`}>{help(def)}</p>
      </div>
      {control}
    </div>
  );
}

/** A group's card: its settings, or what's coming. @param {{ group: string, defs: SettingDef[], searching: boolean }} props */
function Card({ group, defs: all, searching }) {
  // Your own theme has its own accent (the theme maker), so the accent choice is for the built-in themes.
  const defs = pref('appearance.theme') === 'custom' && pref('appearance.custom') ? all.filter((d) => d.key !== 'appearance.accent') : all;
  return (
    <section class="fr-setcard" aria-labelledby={`group-${group}`}>
      <h2 class="fr-setcard__title" id={`group-${group}`}>{t(`frame.settings.group.${group}`)}</h2>
      {defs.map((d) => <Row key={d.key} def={d} />)}
      {!defs.length && !searching && <p class="fr-setrow__help">{t('frame.settings.later')}</p>}
    </section>
  );
}

/** Advanced: Diagnostics and the developer log, loaded when this group opens (app/Diagnostics.jsx, round 17). */
function DiagnosticsMount() {
  const [Diag, setDiag] = useState(/** @type {any} */ (null));
  useEffect(() => { import('../Diagnostics.jsx').then((m) => setDiag(() => m.Diagnostics)).catch((e) => console.warn('Diagnostics:', e?.message ?? String(e))); }, []);
  return Diag ? <Diag /> : null;
}

/** Keys shown as they are, not changeable. */
const GO_KEYS = 'Ctrl K · ⌘K';
const NUMBER_KEYS = '1 – 9';

/**
 * Keyboard: every key, grouped by where it works (12.13; round 15), and each single key
 * changeable (0.15.3; app/keymap.js): Change, then the new key; Esc keeps it as it was.
 */
function KeyMap() {
  const [asking, setAsking] = useState(/** @type {string | null} */ (null));
  const [note, setNote] = useState('');
  // Which key is being changed, read by one listener for the card's life: set as Change is
  // pressed, so a key pressed straight after is caught.
  const want = useRef(/** @type {string | null} */ (null));
  const ask = (/** @type {string | null} */ id) => { want.current = id; setAsking(id); setNote(''); };
  useEffect(() => {
    const onKey = (/** @type {KeyboardEvent} */ e) => {
      const id = want.current;
      if (!id || ['Shift', 'Control', 'Alt', 'Meta', 'CapsLock'].includes(e.key)) return;
      e.preventDefault();
      e.stopPropagation();
      if (e.key === 'Escape') { ask(null); return; }
      if (e.ctrlKey || e.metaKey || e.altKey) { setNote(t('frame.setting.keys.notOne')); return; }
      const no = refuse(id, e.key);
      if (no) { setNote(no.why === 'taken' ? t('frame.setting.keys.taken', { key: e.key, what: t(/** @type {any} */ (no.by).words) }) : t(no.why === 'reserved' ? 'frame.setting.keys.reserved' : 'frame.setting.keys.notOne')); return; }
      want.current = null;
      bind(id, e.key).then(() => { say(t('frame.setting.keys.set', { key: e.key })); ask(null); });
    };
    addEventListener('keydown', onKey, true);
    return () => removeEventListener('keydown', onKey, true);
  }, []);
  const changed = BINDINGS.some((b) => keyOf(b.id) !== b.key);
  return (
    <section class="fr-setcard" aria-labelledby="group-keys">
      <h2 class="fr-setcard__title" id="group-keys">{t('frame.setting.keys.title')}</h2>
      <p class="fr-setrow__help">{t('frame.setting.keys.how')}</p>
      {(/** @type {const} */ (['everywhere', 'lists', 'reader'])).map((scope) => (
        <div key={scope}>
          <h3 class="fr-setcard__sub">{t(`frame.setting.keys.${scope}`)}</h3>
          <dl class="fr-keys">
            {scope === 'everywhere' && <div class="fr-keys__row"><dt><kbd>{NUMBER_KEYS}</kbd></dt><dd>{t('frame.keys.numbers')}</dd></div>}
            {BINDINGS.filter((b) => b.scope === scope).map((b) => (
              <div key={b.id} class="fr-keys__row">
                <dt><kbd>{keyOf(b.id)}</kbd></dt>
                <dd>
                  {t(b.words)}{' '}
                  <button type="button" class="fr-link" aria-pressed={asking === b.id} aria-label={t('frame.setting.keys.change', { what: t(b.words), key: keyOf(b.id) })}
                    onClick={() => ask(asking === b.id ? null : b.id)}>{asking === b.id ? t('frame.setting.keys.pressOne') : t('frame.setting.keys.changeShort')}</button>
                </dd>
              </div>
            ))}
            {scope === 'everywhere' && <div class="fr-keys__row"><dt><kbd>{GO_KEYS}</kbd></dt><dd>{t('frame.keys.goAnywhere')}</dd></div>}
            {scope !== 'everywhere' && <div class="fr-keys__row"><dt><kbd>{scope === 'lists' ? 'Enter · Esc' : '+ · −'}</kbd></dt><dd>{t(scope === 'lists' ? 'frame.setting.keys.enterEsc' : 'frame.keys.reader.size')}</dd></div>}
          </dl>
        </div>
      ))}
      {note && <p class="fr-error" role="status">{note}</p>}
      {changed && <button type="button" class="fr-btn fr-btn--quiet" onClick={() => resetKeys().then(() => say(t('frame.setting.keys.resetDone')))}>{t('frame.setting.keys.reset')}</button>}
      <h3 class="fr-setcard__sub">{t('frame.setting.keys.pictures')}</h3>
      <dl class="fr-keys">
        {PICTURE_KEYS.map(([k, words]) => <div key={k} class="fr-keys__row"><dt><kbd>{k}</kbd></dt><dd>{t(words)}</dd></div>)}
      </dl>
    </section>
  );
}

/** Send usage counts (app/usage.js): offered only once the relay takes them, off until turned on, on this device. */
function UsageCounts() {
  const [offered, setOffered] = useState(false);
  useEffect(() => { let on = true; import('../usage.js').then((m) => m.usageReady()).then((r) => { if (on) setOffered(r); }).catch(() => {}); return () => { on = false; }; }, []);
  if (!offered && pref('privacy.usageCounts') !== true) return null;
  const id = 'setting-privacy-usageCounts';
  return (
    <section class="fr-setcard" aria-labelledby="group-usage">
      <h2 class="fr-setcard__title" id="group-usage">{t('frame.setting.usage.title')}</h2>
      <div class="fr-setrow">
        <div class="fr-setrow__text">
          <label class="fr-setrow__label" for={id}>{t('frame.setting.usage.label')}</label>
          <span class="fr-badge">{t('frame.settings.thisDevice')}</span>
          <p class="fr-setrow__help" id={`${id}-help`}>{t('frame.setting.usage.help')} <a href="/privacy#usage">{t('frame.setting.usage.policy')}</a></p>
        </div>
        <input type="checkbox" role="switch" class="fr-switch" id={id} checked={pref('privacy.usageCounts') === true} aria-describedby={`${id}-help`}
          onChange={(e) => setPref('privacy.usageCounts', /** @type {HTMLInputElement} */ (e.currentTarget).checked)} />
      </div>
    </section>
  );
}

/** About: what Seymour is, its license and policies, and whose data it shows. */
function About() {
  return (
    <section class="fr-setcard" aria-labelledby="group-about">
      <h2 class="fr-setcard__title" id="group-about">{t('frame.settings.group.about')}</h2>
      <p class="fr-setrow__help">{t('frame.about.what')}</p>
      <p class="fr-setrow__help">{versionWords(__APP_VERSION__, __BUILT_AT__)}</p>
      <p class="fr-setrow__help">{t('frame.about.license')}</p>
      <p class="fr-setrow__help"><a href={feedbackHref({ screen: '/settings/about', installed: installed() })} onClick={openFeedback('/settings/about')}>{t('frame.feedback.send')}</a>: {t('frame.feedback.help')}</p>
      <p class="fr-setrow__help"><a href="/help/whats-new">{t('frame.about.whatsNew')}</a> · <a href="/help/">{t('frame.about.help')}</a> · <a href="/privacy">{t('frame.about.privacy')}</a> · <a href="/terms">{t('frame.about.terms')}</a> · <a href="/about">{t('frame.about.page')}</a></p>
      <h3 class="fr-setcard__sub">{t('frame.about.credits')}</h3>
      <p class="fr-setrow__help">{t('frame.about.creditTitles')}</p>
    </section>
  );
}

/** Modules: how many are on, and the Modules screen, where each one is switched (the module manager). */
function ModulesCard() {
  pref('sections.off'); pref('sections.on');
  const mods = TOP.filter(isBuilt);
  const on = mods.filter((m) => sectionsOf(m).some((x) => !SWITCHABLE.includes(x) || isOn(x))).length;
  return (
    <section class="fr-setcard" aria-labelledby="group-modules">
      <h2 class="fr-setcard__title" id="group-modules">{t('frame.setting.modules.title')}</h2>
      <p class="fr-setrow__help">{t('frame.setting.modules.text', { on: String(on), all: String(mods.length) })}</p>
      <div class="fr-toolbar"><a class="fr-btn fr-btn--primary" href={href('/modules')}>{t('frame.setting.modules.open')}</a></div>
    </section>
  );
}

/** Your places: the places Seymour knows, each with its page; Weather, Officials and Travel use them. */
function YourPlaces() {
  const places = /** @type {{ key: string, name: string, label: string }[] | undefined} */ (useQuery('places.list').result.value);
  return (
    <section class="fr-setcard" aria-labelledby="group-places">
      <h2 class="fr-setcard__title" id="group-places">{t('frame.settings.group.places')}</h2>
      <p class="fr-setrow__help">{t('frame.setting.places.help')}</p>
      {places && places.length > 0 && (
        <ul class="fr-setlist">
          {places.map((p) => <li key={p.key}><a href={href(`/places/${p.key}`)}>{p.name}</a> <span class="fr-hint">{p.label}</span></li>)}
        </ul>
      )}
      {places && !places.length && <p class="fr-hint">{t('frame.setting.places.none')}</p>}
      <div class="fr-toolbar"><a class="fr-btn" href={href('/places')}>{t(places?.length ? 'frame.setting.places.manage' : 'frame.setting.places.add')}</a></div>
    </section>
  );
}

/** Your data: what's kept and where, beside storage and import and export. */
function YourData() {
  const links = /** @type {const} */ ([['/bring', 'bring'], ['/trash', 'trash'], ['/people', 'people'], ['/following', 'following']]);
  return (
    <section class="fr-setcard" aria-labelledby="group-data">
      <h2 class="fr-setcard__title" id="group-data">{t('frame.settings.shown.data')}</h2>
      <p class="fr-setrow__help">{t('frame.setting.data.help')}</p>
      <ul class="fr-setlinks">
        {links.map(([to, k]) => <li key={k}><a class="fr-setlinks__a" href={href(to)}><span class="fr-setrow__label">{t(`frame.setting.data.${k}`)}</span><span class="fr-setrow__help">{t(`frame.setting.data.${k}Text`)}</span></a></li>)}
      </ul>
    </section>
  );
}

/** Help and tips: the help pages and what's new. */
function HelpCard() {
  return (
    <section class="fr-setcard" aria-labelledby="group-helppages">
      <h2 class="fr-setcard__title" id="group-helppages">{t('frame.setting.helpPages.title')}</h2>
      <p class="fr-setrow__help"><a href="/help/">{t('frame.about.help')}</a> · <a href="/help/whats-new">{t('frame.about.whatsNew')}</a> · <a href="/help/getting-around">{t('frame.setting.helpPages.around')}</a></p>
      <p class="fr-setrow__help"><a href={feedbackHref({ screen: '/settings/help', installed: installed() })} onClick={openFeedback('/settings/help')}>{t('frame.feedback.send')}</a>: {t('frame.feedback.help')}</p>
    </section>
  );
}

/** One group's cards: its settings and the cards of its own. @param {{ group: string }} props */
function GroupCards({ group }) {
  const card = <Card group={group} defs={SETTINGS.filter((d) => d.group === group)} searching={false} />;
  return (
    <>
      {group === 'connections' ? <><SocialAccounts /><OutsideServices /></> : group === 'advanced' ? <>{card}<DiagnosticsMount /></> : group === 'about' ? <About /> : group === 'storage' ? <><StorageCard />{card}</> : group === 'io' ? <ImportExport /> : group === 'sections' ? <><ModulesCard />{card}</> : group === 'sync' ? <><SyncSettings />{card}</> : group === 'places' ? <YourPlaces /> : group === 'data' ? <YourData /> : group === 'help' ? <>{card}<GuideCard /><DemoCard /><HelpCard /></> : card}
      {group === 'reading' && <LinkSites />}
      {group === 'reading' && <MutedWords />}
      {group === 'keyboard' && <KeyMap />}
      {group === 'notifications' && <NotifyCard />}
      {group === 'privacy' && <PrivateCategories />}
      {group === 'privacy' && <AppLock />}
      {group === 'privacy' && <RequestsLog />}
      {group === 'privacy' && <UsageCounts />}
      {group === 'privacy' && <PrivacyClear />}
      {group === 'advanced' && <SettingsHistory />}
    </>
  );
}

/** Drawn once its words are in (app/words.js) and the settings are read, so no switch shows a default it isn't. */
export function SettingsScreen() {
  const words = useWords('settings');
  return words && loaded.value ? <SettingsScreenHere /> : <div class="fr-screen" aria-busy="true" />;
}

function SettingsScreenHere() {
  const [q, setQ] = useState('');
  const [onlyChanged, setOnlyChanged] = useState(false);
  // The group the address names, and the page it's on (a group folded into another opens that page at its part).
  const asked = GROUPS.includes(route.value.params.group) ? route.value.params.group : 'appearance';
  const group = shownGroup(asked);
  const moved = changed();
  const needle = q.trim().toLowerCase();
  const matches = (/** @type {SettingDef} */ d) => `${label(d)} ${help(d)}`.toLowerCase().includes(needle);
  /** @type {import('preact').JSX.Element} */ let content;
  if (onlyChanged && !needle) {
    content = (
      <section class="fr-setcard" aria-labelledby="group-changed">
        <h2 class="fr-setcard__title" id="group-changed">{t('frame.settings.changed')}</h2>
        {moved.map((d) => <Row key={d.key} def={d} />)}
        {moved.length ? (
          <div class="fr-toolbar"><button type="button" class="fr-btn" onClick={() => { for (const d of moved) setPref(d.key, d.fallback); }}>{t('frame.settings.resetAll')}</button></div>
        ) : <p class="fr-setrow__help">{t('frame.settings.noneChanged')}</p>}
      </section>
    );
  } else if (needle) {
    const cards = GROUPS.map((g) => ({ g, defs: SETTINGS.filter((d) => d.group === g && matches(d)) })).filter((c) => c.defs.length);
    content = cards.length ? <>{cards.map((c) => <Card key={c.g} group={c.g} defs={c.defs} searching />)}</> : <Empty title={t('frame.settings.noMatch', { q: q.trim() })} />;
  } else {
    content = <>{(PARTS[group] ?? [group]).map((g) => <div key={g} id={`part-${g}`} class="fr-setpart"><GroupCards group={g} /></div>)}</>;
  }
  const offerChanged = moved.length > 0 || onlyChanged;
  // On a phone the groups are one sideways row: the open group's chip is brought into view,
  // so Privacy or About aren't left off the edge (sideways only; the page doesn't move).
  const nav = useRef(/** @type {HTMLElement | null} */ (null));
  useEffect(() => {
    const row = nav.current;
    const on = row?.querySelector('[aria-current="page"]');
    if (!row || !(on instanceof HTMLElement) || row.scrollWidth <= row.clientWidth) return;
    row.scrollLeft = Math.max(0, on.offsetLeft - row.offsetLeft - (row.clientWidth - on.offsetWidth) / 2);
  }, [group]);
  // A folded-in group's address (/settings/io, an older link) lands on its part of the page.
  useEffect(() => {
    if (asked !== group) requestAnimationFrame(() => document.getElementById(`part-${asked}`)?.scrollIntoView({ block: 'start' }));
  }, [asked]);
  return (
    <div class="fr-screen">
      <ScreenHead title={t('frame.section.settings')} sub={moved.length ? t('frame.settings.sub', { n: moved.length }) : t('frame.settings.subNone')}
        actions={(
          <>
            <label class="fr-field">
              <Icon name="search" />
              <input type="search" value={q} placeholder={t('frame.settings.search')} aria-label={t('frame.settings.search')} onInput={(e) => setQ(/** @type {HTMLInputElement} */ (e.currentTarget).value)} />
            </label>
            {/* With everything at its default there's nothing to show it (the line above says so). */}
            {offerChanged && (
              <button type="button" class={`fr-btn fr-settings__changed ${onlyChanged ? 'is-on' : 'fr-btn--quiet'}`} aria-pressed={onlyChanged} onClick={() => setOnlyChanged(!onlyChanged)}>
                {t('frame.settings.changed')}{moved.length > 0 && <span class="fr-count">{num(moved.length)}</span>}
              </button>
            )}
          </>
        )} />
      <div class="fr-settings">
        <nav class="fr-snav" ref={nav} aria-label={t('frame.settings.groups')}>
          {SHOWN.map((g) => (
            <a key={g} class="fr-snav__item" href={href(`/settings/${g}`)} aria-current={!needle && !onlyChanged && g === group ? 'page' : undefined}
              onClick={() => { setQ(''); setOnlyChanged(false); }}><GroupIcon g={g} />{t(PARTS[g] ? `frame.settings.shown.${g}` : `frame.settings.group.${g}`)}</a>
          ))}
        </nav>
        <div class="fr-settings__content">{content}</div>
      </div>
    </div>
  );
}
