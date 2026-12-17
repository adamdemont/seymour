// Pieces every frame screen uses (prototype round 1): the screen's head with its title,
// a line under it and its actions; the empty state; a button that asks once more before
// doing something that can't be undone.

import { useEffect, useState } from 'preact/hooks';
import { t } from '@core/catalog.js';
import { href, route } from './router.js';
import { Icon } from './Icon.jsx';
import { topOfSection, moduleOfSection } from './modules/registry.js';
import { HubTabs } from './hub-tabs.jsx';

/** The module group a screen is in, from its address (the prototype's crumb above each module's title). */
function sectionHere() {
  const first = route.value.path.split('/')[1] ?? '';
  return first === 'queue' || first === 'player' ? 'podcasts' : first;
}
function groupHere() {
  return topOfSection(sectionHere())?.group ?? null;
}
/**
 * The module a view belongs to, when this page is a view inside another module (Gifts in
 * Shopping, Flights in Travel; Round 3): the head's crumb names it and links to it.
 */
function parentHere() {
  const s = sectionHere();
  const top = topOfSection(s);
  return top && top.section && top.section !== s && moduleOfSection(s)?.partOf ? top.section : null;
}

/**
 * The one Add of a page (Round 2, December 16): every module's pages put it in the same spot,
 * last in the head's actions (on the right on a computer), primary, with a plus and words that
 * say what it adds ("Add a task"). Its empty state shows the same button. scripts/add-spots.test
 * and the browser walk "every page has one Add" hold every page to this.
 * @typedef {{ label: string, onClick: () => void, icon?: string, expanded?: boolean, disabled?: boolean, controls?: string }} Add
 */

/** The page's Add, as the head and an empty state show it. @param {Add} props */
export function AddButton({ label, onClick, icon = 'plus', expanded, disabled, controls }) {
  return (
    <button type="button" class="fr-btn fr-btn--primary fr-add" data-add="" aria-expanded={expanded} aria-controls={controls} disabled={disabled} onClick={onClick}>
      <Icon name={icon} />{label}
    </button>
  );
}

/**
 * A screen's head; a hub's view also gets its module's tabs under it (app/hub-tabs.jsx).
 * actions: the page's other buttons (Import, Export, Manage...), before its Add.
 * @param {{ title: string, sub?: string, actions?: import('preact').ComponentChildren, add?: Add | null }} props
 */
export function ScreenHead({ title, sub, actions, add }) {
  const g = groupHere();
  const up = parentHere();
  return (<>
    <div class={`fr-head ${g ? `fr-g-${g}` : ''}`}>
      <div>
        {g && <p class="fr-crumb"><span class="fr-modbadge"><span class="fr-modbadge__dot" aria-hidden="true" />{t(`frame.group.${g}`)}</span>
          {up && <><span class="fr-crumb__sep" aria-hidden="true">›</span><a class="fr-crumb__up" href={href(`/${up}`)}>{t(`frame.section.${up}`)}</a></>}</p>}
        <h1 class="fr-head__title" id="fr-title" tabIndex={-1}>{title}</h1>
        {sub && <p class="fr-head__sub">{sub}</p>}
      </div>
      {(actions || add) && <div class="fr-toolbar">{actions}{add && <AddButton {...add} />}</div>}
    </div>
    <HubTabs path={route.value.path} />
  </>);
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
