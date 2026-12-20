// A module's own lock (the in-depth design's F-07 and its security notes, December 19): Recovery,
// Immigration and Dating always ask for the passcode again before they open, even with Seymour
// unlocked, so someone handed the phone on another screen doesn't walk into them; any other module
// asks too once you choose Ask for the passcode in its menu (Care, Mental, Journal, Documents and Taxes
// are offered together in Settings, Privacy). Opened once, a module stays open while you
// use it and for ten minutes after you leave it, until Seymour itself locks or the tab closes.
// Without a passcode there's nothing to ask for: the module opens with a note on setting one.
// Wrong tries count with the app lock's (core/passcode.js waits after five), so neither can be
// used to guess around the other.

import { useEffect, useRef, useState } from 'preact/hooks';
import { t } from '@core/catalog.js';
import { checkPasscode, waitAfter } from '@core/passcode.js';
import { lockRecord, locked, triesNow, keepTries } from './lock.js';
import { href } from './router.js';
import { Icon } from './Icon.jsx';
import { pref, setPref } from './prefs.js';
import { SPEC_MODULES } from './spec/index.js';

/** The sensitive modules that always ask (the design's 'locked'). */
export const ALWAYS = new Set(SPEC_MODULES.filter((m) => m.sensitive === 'locked').map((m) => m.sid));
/** The modules the design's security notes name: health, money papers and the journal. */
export const SUGGESTED = ['medical', 'mental', 'journal', 'documents', 'taxes'];

/** Whether a module asks for the passcode before it opens. @param {string} id */
export function asksFor(id) {
  if (ALWAYS.has(id)) return true;
  const mine = pref('lock.modules');
  return Array.isArray(mine) && mine.includes(id);
}
/** Starts or stops asking before these modules open (the sensitive ones always ask). @param {string[]} ids @param {boolean} on */
export function setAsks(ids, on) {
  const was = /** @type {string[]} */ (Array.isArray(pref('lock.modules')) ? pref('lock.modules') : []);
  const next = on ? [...new Set([...was, ...ids.filter((x) => !ALWAYS.has(x))])] : was.filter((x) => !ids.includes(x));
  setPref('lock.modules', next);
  return was;
}

/** How long a module stays open after you leave it. */
export const KEEP_OPEN = 10 * 60_000;
const KEY = 'seymour.modlock';

/** When each module was opened or last left, this tab only. @returns {Record<string, number>} */
function opened() {
  try { return JSON.parse(sessionStorage.getItem(KEY) ?? '{}') ?? {}; } catch { return {}; }
}
/** @param {Record<string, number>} v */
function keep(v) { try { sessionStorage.setItem(KEY, JSON.stringify(v)); } catch { /* this visit only */ } }

/** Whether a module is open now without asking. @param {string} sid */
export function isOpen(sid) {
  const at = opened()[sid];
  return typeof at === 'number' && Date.now() - at < KEEP_OPEN;
}
/** Marks a module open (or just left) now. @param {string} sid */
function touch(sid) { keep({ ...opened(), [sid]: Date.now() }); }
/** Closes every module: Seymour locked. */
export function closeModules() { try { sessionStorage.removeItem(KEY); } catch { /* nothing kept */ } }

/** @param {{ sid: string, children: import('preact').ComponentChildren }} props */
export function ModuleGate({ sid, children }) {
  const hasLock = Boolean(lockRecord());
  const [open, setOpen] = useState(() => !hasLock || isOpen(sid));
  // Seymour locking closes the module too; leaving it starts its ten minutes.
  useEffect(() => {
    if (!open || !hasLock) return undefined;
    touch(sid);
    const off = locked.subscribe((v) => { if (v) { closeModules(); setOpen(false); } });
    return () => { off(); if (!locked.value) touch(sid); };
  }, [open, sid]);
  if (!hasLock) {
    return (
      <>
        <p class="fr-modlock__note" role="note"><Icon name="lock" />
          <span>{t('frame.modlock.none', { name: t(`frame.section.${sid}`) })} <a class="fr-link" href={href('/settings/privacy')}>{t('frame.modlock.set')}</a></span></p>
        {children}
      </>
    );
  }
  return open ? <>{children}</> : <Ask sid={sid} onOpen={() => setOpen(true)} />;
}

/** @param {{ sid: string, onOpen: () => void }} props */
function Ask({ sid, onOpen }) {
  const [code, setCode] = useState('');
  const [state, setState] = useState(/** @type {'idle' | 'busy' | 'wrong'} */ (triesNow().until > Date.now() ? 'wrong' : 'idle'));
  const [now, setNow] = useState(Date.now());
  const input = useRef(/** @type {HTMLInputElement | null} */ (null));
  useEffect(() => { input.current?.focus(); }, []);
  const waitUntil = triesNow().until;
  useEffect(() => {
    if (waitUntil <= now) return undefined;
    const id = setTimeout(() => setNow(Date.now()), 1000);
    return () => clearTimeout(id);
  }, [now]);
  const waiting = Math.max(0, Math.ceil((waitUntil - now) / 1000));
  const name = t(`frame.section.${sid}`);
  const go = async (/** @type {Event} */ e) => {
    e.preventDefault();
    if (!code || waiting) return;
    setState('busy');
    const r = lockRecord();
    if (!r || await checkPasscode(code, r)) { keepTries({ wrong: 0, until: 0 }); touch(sid); onOpen(); return; }
    const wrong = triesNow().wrong + 1;
    keepTries({ wrong, until: Date.now() + waitAfter(wrong) });
    setCode('');
    setNow(Date.now());
    setState('wrong');
    input.current?.focus();
  };
  return (
    <div class="fr-screen fr-modlock">
      <div class="fr-modlock__box">
        <Icon name="lock" class="fr-modlock__icon" />
        <h1 class="fr-modlock__title" id="fr-title" tabIndex={-1}>{t('frame.modlock.title', { name })}</h1>
        <p class="fr-hint">{t('frame.modlock.why')}</p>
        <form class="fr-lock__form" onSubmit={go}>
          <label class="fr-field">
            <span class="fr-field__label">{t('frame.lock.passcode')}</span>
            <input ref={input} class="fr-input" type="password" autoComplete="current-password" value={code} disabled={waiting > 0}
              aria-describedby={state === 'wrong' ? 'fr-modlock-wrong' : undefined}
              onInput={(e) => setCode(/** @type {HTMLInputElement} */ (e.currentTarget).value)} />
          </label>
          {state === 'wrong' && <p class="fr-error" id="fr-modlock-wrong" role="alert">{waiting ? t('frame.lock.wait', { n: waiting }) : t('frame.lock.wrong')}</p>}
          <button type="submit" class="fr-btn fr-btn--primary" disabled={!code || state === 'busy' || waiting > 0} aria-busy={state === 'busy'}>{t('frame.modlock.open', { name })}</button>
        </form>
      </div>
    </div>
  );
}
