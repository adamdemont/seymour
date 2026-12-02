// A list screen's views behind one View button on a phone (overnight UX pass, December 2:
// the row of bare view icons took a line of its own above every list, and an icon alone
// doesn't say what "Digest" or "Board" is). On a wider screen the views show in place as
// before. On a phone the button sits on the search row, shows the view you're in, and opens
// the same choices with their names; picking one closes it.

import { useRef } from 'preact/hooks';
import { t } from '@core/catalog.js';
import { Icon } from './Icon.jsx';
import { useMenuDismiss } from './ui.jsx';
import { phone } from './Filters.jsx';

/** @param {{ icon: string, name: string, children: any }} props the view you're in: its icon and name */
export function ViewMenu({ icon, name, children }) {
  const ref = useRef(/** @type {HTMLDetailsElement | null} */ (null));
  useMenuDismiss(ref);
  if (!phone.value) return children;
  return (
    <details class="fr-menu fr-viewmenu" ref={ref}>
      <summary class="fr-btn fr-btn--quiet" aria-label={t('frame.viewMenu', { name })}><Icon name={icon} />{t('frame.articles.view')}</summary>
      <div class="fr-menu__body" onClick={(e) => {
        if ((/** @type {HTMLElement} */ (e.target)).closest('[role="radio"]') && ref.current) ref.current.open = false;
      }}>{children}</div>
    </details>
  );
}
