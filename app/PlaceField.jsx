// A place typed as you'd write it ("Tampa, FL", "Remote"), with Find to match it to a key in
// commons' places data (data.adamdemont.com, through the relay) so modules can meet on it:
// a job's city, a school's, a contact's (modules redesign, December 15). Nothing is looked up
// until you choose Find.

import { useState } from 'preact/hooks';
import { t } from '@core/catalog.js';
import { library } from './library.js';

/** @typedef {{ name: string, label: string, ref?: string | null }} Found */

/** @param {{ id: string, label: string, value: string, placeKey: string | null, onChange: (label: string, placeKey: string | null) => void }} props */
export function PlaceField({ id, label, value, placeKey, onChange }) {
  const [found, setFound] = useState(/** @type {Found[] | null} */ (null));
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const find = async () => {
    const q = value.trim();
    if (!q) return;
    setBusy(true); setNote(''); setFound(null);
    try {
      const r = await fetch(`/api/svc/places/find?q=${encodeURIComponent(q)}`, { credentials: 'omit', headers: { accept: 'application/json', 'x-seymour-device': library.info?.deviceId ?? '' } });
      if (!r.ok) throw new Error(String(r.status));
      const list = /** @type {Found[]} */ (((await r.json())?.results ?? []).filter((/** @type {Found} */ f) => f?.ref)).slice(0, 5);
      setFound(list);
      if (!list.length) setNote(t('frame.place.none', { q }));
    } catch { setNote(t('frame.place.failed')); }
    setBusy(false);
  };
  return (
    <div class="fr-formfield is-wide fr-placefield">
      <label class="fr-label" for={id}>{label}</label>
      <div class="fr-placefield__row">
        <input id={id} class="fr-input" type="text" value={value} maxLength={200} autoComplete="off" placeholder={t('frame.place.placeholder')}
          onInput={(e) => { onChange(/** @type {HTMLInputElement} */ (e.currentTarget).value, null); setFound(null); }} />
        <button type="button" class="fr-btn" disabled={busy || !value.trim() || !!placeKey} onClick={find}>{placeKey ? t('frame.place.matched') : t('frame.place.find')}</button>
      </div>
      {found && found.length > 0 && (
        <div class="fr-placefield__found" role="group" aria-label={t('frame.place.pick')}>
          {found.map((f) => <button key={f.ref} type="button" class="fr-chip" onClick={() => { onChange(f.label, f.ref ?? null); setFound(null); }}>{f.label}</button>)}
        </div>
      )}
      {note && <span class="fr-hint">{note}</span>}
    </div>
  );
}
