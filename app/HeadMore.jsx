// A screen's less-used header actions behind one More on a phone (UX review, November 29:
// Tasks' header took three rows there). On a wider screen they show in place. The actions stay mounted, so one that opens a sheet
// keeps it open; the menu closes after a plain action, when its sheet closes, on Escape or
// on a tap elsewhere.

import { toChildArray } from 'preact';
import { useEffect, useRef } from 'preact/hooks';
import { t } from '@core/catalog.js';
import { Icon } from './Icon.jsx';
import { useMenuDismiss } from './ui.jsx';
import { phone } from './Filters.jsx';

/** @param {{ children: any }} props */
export function HeadMore({ children }) {
  const ref = useRef(/** @type {HTMLDetailsElement | null} */ (null));
  useMenuDismiss(ref);
  const shut = () => { if (ref.current) ref.current.open = false; };
  useEffect(() => {
    // A sheet's close doesn't bubble, so it's caught on the way down.
    const d = ref.current;
    d?.addEventListener('close', shut, true);
    return () => d?.removeEventListener('close', shut, true);
  }, [phone.value]);
  if (!phone.value) return <>{children}</>;
  if (!toChildArray(children).length) return null;
  return (
    <details class="fr-menu fr-headmore" ref={ref}>
      <summary class="fr-btn fr-btn--quiet"><Icon name="more" />{t('frame.tasks.more')}</summary>
      <div class="fr-menu__body" onClickCapture={(e) => {
        if (!(/** @type {HTMLElement} */ (e.target)).closest('button, a')) return;
        // A plain action closes the menu; one that opened a sheet leaves it open until the sheet closes.
        // A sheet opens from an effect after the next paint, so this looks a moment later.
        setTimeout(() => { if (!ref.current?.querySelector('dialog[open]')) shut(); }, 150);
      }}>{children}</div>
    </details>
  );
}
