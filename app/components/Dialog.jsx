// The open dialog (core/dialog.js): a question, or a box for a name. Escape cancels;
// Enter answers yes.

import { useEffect, useRef, useState } from 'preact/hooks';
import { t } from '@core/catalog.js';
import { dialog } from '@core/dialog.js';

export function Dialog() {
  const d = dialog.value;
  const [value, setValue] = useState('');
  const box = useRef(/** @type {HTMLInputElement | HTMLButtonElement | null} */ (null));
  useEffect(() => { setValue(d?.value ?? ''); setTimeout(() => box.current?.focus(), 0); }, [d]);
  if (!d) return null;
  const yes = () => d.resolve(d.kind === 'text' ? value : true);
  const no = () => d.resolve(d.kind === 'text' ? null : false);
  return (
    <div class="sy-scrim sheet__scrim" onClick={no} onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); no(); } }}>
      <form class="sy-dialog" role={/** @type {any} */ (d.kind === 'ask' ? 'alertdialog' : 'dialog')} aria-labelledby="dialog-title" onClick={(e) => e.stopPropagation()} onSubmit={(e) => { e.preventDefault(); yes(); }}>
        <h2 class="section-title" id="dialog-title">{d.title}</h2>
        {d.text && <p class="body">{d.text}</p>}
        {d.kind === 'text' && (
          <div class="sy-field dialog__field">
            {d.label && <label class="label" for="dialog-text">{d.label}</label>}
            <input ref={/** @type {any} */ (box)} id="dialog-text" class="sy-input body" type="text" value={value} placeholder={d.placeholder} onInput={(e) => setValue(/** @type {HTMLInputElement} */ (e.currentTarget).value)} />
          </div>
        )}
        <div class="sy-dialog__foot">
          <span class="toolbar__gap" />
          <button class="sy-btn label" type="button" onClick={no}>{d.no ?? t('dialog.cancel')}</button>
          <button ref={/** @type {any} */ (d.kind === 'ask' ? box : null)} class={`sy-btn label ${d.danger ? 'sy-btn--danger' : 'sy-btn--primary'}`} type="submit" disabled={d.kind === 'text' && !value.trim()}>{d.yes ?? t('dialog.ok')}</button>
        </div>
      </form>
    </div>
  );
}
