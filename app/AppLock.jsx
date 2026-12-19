// Settings, Privacy: Lock Seymour (0.19; app/lock.js). Set a passcode, choose how long
// Seymour may be away before it asks again, lock it now, change the passcode or turn the
// lock off (each change asks for the passcode it replaces). This device's alone.

import { useState } from 'preact/hooks';
import { t, getFormatLocale } from '@core/catalog.js';
import { makeRecord, checkPasscode, SHORTEST } from '@core/passcode.js';
import { lockRecord, keepRecord, lockSet, lockEverywhere } from './lock.js';
import { say } from './toast.jsx';
import { useWords } from './words.js';
import { pref, setPref } from './prefs.js';
import { isOn } from './sections-on.js';
import { ALWAYS, SUGGESTED, asksFor, setAsks as askBefore } from './ModuleLock.jsx';

const AFTER = [0, 1, 5, 15, 60];
const IDLE_CHOICES = [5, 15, 30, 60, 0];

/** @param {{ asks: 'set' | 'change' | 'off', onDone: () => void }} props */
function PasscodeForm({ asks, onDone }) {
  const [was, setWas] = useState('');
  const [code, setCode] = useState('');
  const [again, setAgain] = useState('');
  const [problem, setProblem] = useState(/** @type {string | null} */ (null));
  const [busy, setBusy] = useState(false);
  const save = async (/** @type {Event} */ e) => {
    e.preventDefault();
    const r = lockRecord();
    if (asks !== 'set' && r && !(await checkPasscode(was, r))) { setProblem('frame.setting.lock.notIt'); return; }
    if (asks === 'off') { keepRecord(null); say(t('frame.setting.lock.offDone')); onDone(); return; }
    if (code.length < SHORTEST) { setProblem('frame.setting.lock.short'); return; }
    if (code !== again) { setProblem('frame.setting.lock.differ'); return; }
    setBusy(true);
    keepRecord({ ...(await makeRecord(code, r?.after ?? 5)), ...(r ? { idle: r.idle } : {}) });
    setBusy(false);
    say(t(asks === 'set' ? 'frame.setting.lock.setDone' : 'frame.setting.lock.changeDone'));
    onDone();
  };
  const field = (/** @type {string} */ words, /** @type {string} */ value, /** @type {(v: string) => void} */ set, /** @type {string} */ fill) => (
    <label class="fr-field">
      <span class="fr-field__label">{t(words)}</span>
      <input class="fr-input" type="password" autoComplete={fill} value={value} onInput={(e) => { set(/** @type {HTMLInputElement} */ (e.currentTarget).value); setProblem(null); }} />
    </label>
  );
  return (
    <form class="fr-lockform" onSubmit={save}>
      {asks !== 'set' && field('frame.setting.lock.was', was, setWas, 'current-password')}
      {asks !== 'off' && field('frame.setting.lock.new', code, setCode, 'new-password')}
      {asks !== 'off' && field('frame.setting.lock.again', again, setAgain, 'new-password')}
      {problem && <p class="fr-error" role="alert">{t(problem, { n: SHORTEST })}</p>}
      <div class="fr-toolbar">
        <button type="submit" class={`fr-btn ${asks === 'off' ? 'fr-btn--danger' : 'fr-btn--primary'}`} disabled={busy} aria-busy={busy}>{t(`frame.setting.lock.save.${asks}`)}</button>
        <button type="button" class="fr-btn fr-btn--quiet" onClick={onDone}>{t('frame.sync.cancel')}</button>
      </div>
    </form>
  );
}

/** The modules that ask for the passcode again (app/ModuleLock.jsx), and the design's suggested few in one press. */
function ModulesThatAsk() {
  const mine = /** @type {string[]} */ (Array.isArray(pref('lock.modules')) ? pref('lock.modules') : []);
  const asking = [...ALWAYS, ...mine].filter((id) => isOn(id));
  const more = SUGGESTED.filter((id) => isOn(id) && !asksFor(id));
  const name = (/** @type {string} */ id) => t(`frame.section.${id}`);
  const list = (/** @type {string[]} */ ids) => new Intl.ListFormat(getFormatLocale(), { type: 'conjunction' }).format(ids.map(name));
  return (
    <div class="fr-setrow">
      <div class="fr-setrow__text">
        <span class="fr-setrow__label">{t('frame.setting.lock.modules')}</span>
        <p class="fr-setrow__help">{asking.length ? list(asking) : t('frame.setting.lock.modulesNone')}</p>
        <p class="fr-setrow__help">{t('frame.setting.lock.modulesHelp')}</p>
      </div>
      {more.length > 0 && (
        <span class="fr-toolbar">
          <button type="button" class="fr-btn" onClick={() => { const was = askBefore(more, true); say(t('frame.setting.lock.suggested'), () => setPref('lock.modules', was), t('frame.undo')); }}>
            {t('frame.setting.lock.suggest', { names: list(more) })}
          </button>
        </span>
      )}
    </div>
  );
}

export function AppLock() {
  const ready = useWords('settings');
  const on = lockSet.value;
  const [asks, setAsks] = useState(/** @type {'set' | 'change' | 'off' | null} */ (null));
  const r = on ? lockRecord() : null;
  const setAfter = (/** @type {string} */ v) => { const now = lockRecord(); if (now) keepRecord({ ...now, after: Number(v) }); };
  const setIdle = (/** @type {string} */ v) => { const now = lockRecord(); if (now) keepRecord({ ...now, idle: Number(v) }); };
  if (!ready) return null;
  return (
    <section class="fr-setcard" aria-labelledby="group-lock">
      <h2 class="fr-setcard__title" id="group-lock">{t('frame.setting.lock.title')}</h2>
      <div class="fr-setrow">
        <div class="fr-setrow__text">
          <span class="fr-setrow__label">{t(on ? 'frame.setting.lock.on' : 'frame.setting.lock.off')}</span>
          <span class="fr-badge">{t('frame.settings.thisDevice')}</span>
          <p class="fr-setrow__help">{t('frame.setting.lock.help')}</p>
        </div>
        <span class="fr-toolbar">
          {on ? <button type="button" class="fr-btn" onClick={lockEverywhere}>{t('frame.setting.lock.now')}</button>
            : <button type="button" class="fr-btn" aria-expanded={asks === 'set'} onClick={() => setAsks(asks === 'set' ? null : 'set')}>{t('frame.setting.lock.set')}</button>}
        </span>
      </div>
      {on && r && (
        <div class="fr-setrow">
          <div class="fr-setrow__text">
            <label class="fr-setrow__label" for="fr-lock-after">{t('frame.setting.lock.after')}</label>
            <p class="fr-setrow__help" id="fr-lock-after-help">{t('frame.setting.lock.afterHelp')}</p>
          </div>
          <select id="fr-lock-after" class="fr-select" aria-describedby="fr-lock-after-help" value={String(r.after)} onChange={(e) => setAfter(/** @type {HTMLSelectElement} */ (e.currentTarget).value)}>
            {AFTER.map((m) => <option key={m} value={String(m)}>{t(`frame.setting.lock.after.${m}`)}</option>)}
          </select>
        </div>
      )}
      {on && r && (
        <div class="fr-setrow">
          <div class="fr-setrow__text">
            <label class="fr-setrow__label" for="fr-lock-idle">{t('frame.setting.lock.idle')}</label>
            <p class="fr-setrow__help" id="fr-lock-idle-help">{t('frame.setting.lock.idleHelp')}</p>
          </div>
          <select id="fr-lock-idle" class="fr-select" aria-describedby="fr-lock-idle-help" value={String(r.idle)} onChange={(e) => setIdle(/** @type {HTMLSelectElement} */ (e.currentTarget).value)}>
            {IDLE_CHOICES.map((m) => <option key={m} value={String(m)}>{t(`frame.setting.lock.idle.${m}`)}</option>)}
          </select>
        </div>
      )}
      {on && r && <ModulesThatAsk />}
      {on && (
        <div class="fr-toolbar">
          <button type="button" class="fr-btn" aria-expanded={asks === 'change'} onClick={() => setAsks(asks === 'change' ? null : 'change')}>{t('frame.setting.lock.change')}</button>
          <button type="button" class="fr-btn fr-btn--quiet" aria-expanded={asks === 'off'} onClick={() => setAsks(asks === 'off' ? null : 'off')}>{t('frame.setting.lock.turnOff')}</button>
        </div>
      )}
      {asks && <PasscodeForm key={asks} asks={asks} onDone={() => setAsks(null)} />}
    </section>
  );
}
