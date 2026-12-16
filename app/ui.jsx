// Pieces every frame screen uses (prototype round 1): the screen's head with its title,
// a line under it and its actions; the empty state; a button that asks once more before
// doing something that can't be undone.

import { useEffect, useState } from 'preact/hooks';
import { t } from '@core/catalog.js';
import { href } from './router.js';
import { Icon } from './Icon.jsx';

/** @param {{ title: string, sub?: string, actions?: import('preact').ComponentChildren }} props */
export function ScreenHead({ title, sub, actions }) {
  return (
    <div class="fr-head">
      <div>
        <h1 class="fr-head__title" id="fr-title" tabIndex={-1}>{title}</h1>
        {sub && <p class="fr-head__sub">{sub}</p>}
      </div>
      {actions && <div class="fr-toolbar">{actions}</div>}
    </div>
  );
}

/** @param {{ title: string, text?: string, children?: import('preact').ComponentChildren }} props */
export function Empty({ title, text, children }) {
  return (
    <div class="fr-empty">
      <h2 class="fr-empty__title">{title}</h2>
      {text && <p>{text}</p>}
      {children}
    </div>
  );
}

/**
 * A button for something that can't be undone: the first press asks, the second does it,
 * and Cancel (or leaving it) puts it back.
 * @param {{ label: string, confirm: string, onConfirm: () => void, class?: string, disabled?: boolean, describedBy?: string, icon?: string }} props
 */
export function ConfirmButton({ label, confirm, onConfirm, class: cls = '', disabled = false, describedBy, icon }) {
  const [asking, setAsking] = useState(false);
  if (!asking) return <button type="button" class={`fr-btn ${cls}`} disabled={disabled} aria-describedby={describedBy} onClick={() => setAsking(true)}>{icon && <Icon name={icon} />}{label}</button>;
  return (
    <span class="fr-confirm" role="group" aria-label={label}>
      <button type="button" class="fr-btn fr-btn--danger" onClick={() => { setAsking(false); onConfirm(); }}>{icon && <Icon name={icon} />}{confirm}</button>
      <button type="button" class="fr-btn fr-btn--quiet" onClick={() => setAsking(false)}>{t('frame.cancel')}</button>
    </span>
  );
}

/**
 * A menu built on <details> closes as a menu does: Escape (focus back on its button) or a
 * press anywhere else.
 * @param {{ current: HTMLDetailsElement | null }} ref
 */
export function useMenuDismiss(ref) {
  useEffect(() => {
    const close = (/** @type {Event} */ e) => {
      const d = ref.current;
      if (!d?.open) return;
      if (e instanceof KeyboardEvent ? e.key === 'Escape' : !d.contains(/** @type {Node} */ (e.target))) {
        d.open = false;
        if (e instanceof KeyboardEvent) d.querySelector('summary')?.focus();
      }
    };
    document.addEventListener('keydown', close);
    document.addEventListener('pointerdown', close);
    return () => { document.removeEventListener('keydown', close); document.removeEventListener('pointerdown', close); };
  }, []);
}

/** Under a section's own search: the same words in Search, across everything (2.3.5). @param {{ q: string }} props */
export function SearchEverything({ q }) {
  if (!q.trim()) return null;
  return <a class="fr-link fr-search-all" href={href(`/search?q=${encodeURIComponent(q.trim())}`)}>{t('frame.search.everything', { q: q.trim() })}</a>;
}
