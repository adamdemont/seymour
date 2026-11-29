// A section's filters on a phone (UX review, November 29: the chips and lists filled most
// of the first screen). On a wider screen the filters show in place as before; on a phone
// they fold behind one Filters button, with a count of those not at their default, so the
// list starts near the top. What's chosen stays chosen while they're folded.

import { signal } from '@preact/signals';
import { useState } from 'preact/hooks';
import { t, num } from '@core/catalog.js';
import { Icon } from './Icon.jsx';

const query = typeof matchMedia === 'function' ? matchMedia('(max-width: 599px)') : null;
/** Whether this is a phone-width screen, kept current as it turns or resizes. */
export const phone = signal(Boolean(query?.matches));
query?.addEventListener?.('change', (e) => { phone.value = e.matches; });

/** How many filters differ from where the screen starts, leaving out the search box, the sort and paging. @param {Record<string, any>} f @param {Record<string, any>} start */
export function changedFilters(f, start) {
  return Object.keys(start).filter((k) => !['q', 'sort', 'asc', 'limit'].includes(k) && JSON.stringify(f[k]) !== JSON.stringify(start[k])).length;
}

/** @param {{ id: string, on?: number, children: any }} props */
export function Filters({ id, on = 0, children }) {
  const [open, setOpen] = useState(false);
  if (!phone.value) return <>{children}</>;
  return (
    <>
      <button type="button" class={`fr-btn fr-btn--quiet fr-filters-btn ${open ? 'is-on' : ''}`} aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)}>
        <Icon name="filter" />
        {t('frame.filters')}
        {on > 0 && <span class="fr-count">{num(on)}</span>}
      </button>
      {open && <div class="fr-toolbar fr-chips fr-filters" id={id} role="group" aria-label={t('frame.filters')}>{children}</div>}
    </>
  );
}
