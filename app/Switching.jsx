// Switching from another app (R15 step 5; prototype round 7): a sheet with each popular
// app's guide (app/switching.js): how to get your things out of it, what comes along and
// what doesn't yet, and the file chosen from there goes to the import preview.

import { useEffect, useRef } from 'preact/hooks';
import { signal } from '@preact/signals';
import { t } from '@core/catalog.js';
import { useWords } from './words.js';
import { Icon } from './Icon.jsx';
import { importing } from './ImportSheet.jsx';
import { GUIDES, guide } from './switching.js';

/** The sheet: null closed, 'list' the apps, or one app's guide by its id. */
export const switching = signal(/** @type {string | null} */ (null));

/** Drawn once its words are in (app/words.js). */
export function SwitchingButton() {
  return useWords('switching') ? <SwitchingButtonHere /> : null;
}

/** Opens the sheet. */
function SwitchingButtonHere() {
  return <button type="button" class="fr-btn fr-btn--quiet" onClick={() => { switching.value = 'list'; }}><Icon name="swap" />{t('frame.sw.open')}</button>;
}

/** Drawn once its words are in (app/words.js). */
export function SwitchingSheet() {
  return useWords('switching') ? <SwitchingSheetHere /> : null;
}

function SwitchingSheetHere() {
  const ref = useRef(/** @type {HTMLDialogElement | null} */ (null));
  /** Closes this sheet made itself, whose close events come late (as the import sheet's do). */
  const closing = useRef(0);
  const at = switching.value;
  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (at && !d.open) d.showModal();
    if (!at && d.open) { closing.current += 1; d.close(); }
  }, [at]);
  const close = () => { switching.value = null; };
  const closed = () => { if (closing.current > 0) { closing.current -= 1; return; } switching.value = null; };
  const app = at && at !== 'list' ? guide(at) : null;
  const steps = app ? Array.from({ length: app.steps }, (_, i) => t(`frame.sw.${app.id}.step${i + 1}`)) : [];
  return (
    <dialog ref={ref} class="fr-sheet" aria-labelledby="fr-sw-title" onClose={closed} onCancel={close}>
      <div class="fr-sheet__head">
        <h2 class="fr-sheet__title" id="fr-sw-title">{app ? t('frame.sw.appTitle', { app: app.name }) : t('frame.sw.title')}</h2>
        <button type="button" class="fr-iconbtn" aria-label={t('frame.close')} onClick={close}><Icon name="close" /></button>
      </div>
      <div class="fr-sheet__body">
        {app ? (
          <>
            <ol class="fr-sw-steps">{steps.map((s) => <li key={s}>{s}</li>)}</ol>
            <h3 class="fr-setcard__sub">{t('frame.sw.brings')}</h3>
            <p>{t(`frame.sw.${app.id}.brings`)}</p>
            {app.not && (
              <>
                <h3 class="fr-setcard__sub">{t('frame.sw.not')}</h3>
                <p class="fr-hint">{t(`frame.sw.${app.id}.not`)}</p>
              </>
            )}
            <div class="fr-toolbar">
              <label class="fr-btn fr-btn--primary">{t('frame.sw.choose')}
                <input type="file" class="sy-visually-hidden"
                  onChange={(e) => { const input = /** @type {HTMLInputElement} */ (e.currentTarget); const f = input.files?.[0]; input.value = ''; if (f) { close(); importing.value = f; } }} />
              </label>
              <button type="button" class="fr-btn fr-btn--quiet" onClick={() => { switching.value = 'list'; }}>{t('frame.sw.others')}</button>
            </div>
          </>
        ) : (
          <>
            <p class="fr-hint">{t('frame.sw.help')}</p>
            {GUIDES.map((g) => (
              <section key={g.group} aria-labelledby={`fr-sw-${g.group}`}>
                <h3 class="fr-setcard__sub" id={`fr-sw-${g.group}`}>{t(`frame.sw.group.${g.group}`)}</h3>
                <div class="fr-sw-apps">
                  {g.apps.map((a) => <button key={a.id} type="button" class="fr-chip" onClick={() => { switching.value = a.id; }}>{a.name}</button>)}
                </div>
              </section>
            ))}
          </>
        )}
      </div>
    </dialog>
  );
}
