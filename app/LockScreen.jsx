// The lock screen (0.19; app/lock.js): Seymour's name, the passcode, Unlock. Wrong tries in
// a row make it wait (core/passcode.js), a reload too; a forgotten passcode is explained,
// honestly.

import { render } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { t } from '@core/catalog.js';
import { checkPasscode, waitAfter } from '@core/passcode.js';
import { lockRecord, unlock, triesNow, keepTries } from './lock.js';

function LockScreen() {
  const [code, setCode] = useState('');
  const [state, setState] = useState(/** @type {'idle' | 'busy' | 'wrong'} */ (triesNow().until > Date.now() ? 'wrong' : 'idle'));
  const [now, setNow] = useState(Date.now());
  const input = useRef(/** @type {HTMLInputElement | null} */ (null));
  useEffect(() => { input.current?.focus(); }, []);
  const waitUntil = triesNow().until;
  // Counting down a wait.
  useEffect(() => {
    if (waitUntil <= now) return undefined;
    const id = setTimeout(() => setNow(Date.now()), 1000);
    return () => clearTimeout(id);
  }, [now]);
  const waiting = Math.max(0, Math.ceil((waitUntil - now) / 1000));
  const go = async (/** @type {Event} */ e) => {
    e.preventDefault();
    if (!code || waiting) return;
    setState('busy');
    const r = lockRecord();
    if (!r || await checkPasscode(code, r)) { keepTries({ wrong: 0, until: 0 }); unlock(); return; }
    const wrong = triesNow().wrong + 1;
    keepTries({ wrong, until: Date.now() + waitAfter(wrong) });
    setCode('');
    setNow(Date.now());
    setState('wrong');
    input.current?.focus();
  };
  return (
    <div class="fr-lock__box">
      <p class="fr-lock__brand" aria-hidden="true">{t('frame.brand')}</p>
      <h1 class="fr-lock__title" id="fr-lock-title">{t('frame.lock.title')}</h1>
      <form class="fr-lock__form" onSubmit={go}>
        <label class="fr-field">
          <span class="fr-field__label">{t('frame.lock.passcode')}</span>
          <input ref={input} class="fr-input" type="password" autoComplete="current-password" value={code} disabled={waiting > 0}
            aria-describedby={state === 'wrong' ? 'fr-lock-wrong' : undefined}
            onInput={(e) => setCode(/** @type {HTMLInputElement} */ (e.currentTarget).value)} />
        </label>
        {state === 'wrong' && <p class="fr-error" id="fr-lock-wrong" role="alert">{waiting ? t('frame.lock.wait', { n: waiting }) : t('frame.lock.wrong')}</p>}
        <button type="submit" class="fr-btn fr-btn--primary" disabled={!code || state === 'busy' || waiting > 0} aria-busy={state === 'busy'}>{t('frame.lock.unlock')}</button>
      </form>
      <details class="fr-lock__forgot">
        <summary>{t('frame.lock.forgot')}</summary>
        <p class="fr-hint">{t('frame.lock.forgotHow')}</p>
      </details>
    </div>
  );
}

/** Draws the lock screen in its cover. @param {HTMLElement} cover */
export function showLock(cover) {
  if (!cover.isConnected) return;
  render(<LockScreen />, cover);
}

/** Takes it away. @param {HTMLElement} cover */
export function hideLock(cover) {
  render(null, cover);
  cover.remove();
}
