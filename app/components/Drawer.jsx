// A screen's sidebar: beside the list on wide screens, a drawer over it on phones, with
// the menu button that opens it and the app's menu (Settings, Trash) at the bottom.

import { t } from '@core/catalog.js';
import { drawerOpen, openDrawer, closeDrawer } from '@core/drawer.js';
import { Icon } from './Icon.jsx';

/** @param {{ label: string, title: string, children: import('preact').ComponentChildren, foot?: import('preact').ComponentChildren }} props */
export function Sidebar({ label, title, children, foot }) {
  const open = drawerOpen.value;
  return (
    <>
      {open && <div class="drawer__scrim" onClick={closeDrawer} />}
      <aside class={`frame__side${open ? ' is-open' : ''}`} aria-label={label}>
        <div class="section-title side__title side__head">
          <span>{title}</span>
          <button class="sy-btn sy-btn--quiet sy-btn--icon side__close" type="button" aria-label={t('drawer.close')} onClick={closeDrawer}><Icon name="close" /></button>
        </div>
        {children}
        {foot}
        <nav class="side__menu" aria-label={t('rail.menu')}>
          <a href="/settings" class="body side__menuLink"><Icon name="settings" /><span class="sy-side__name">{t('rail.settings')}</span></a>
        </nav>
        {/* At the foot of every sidebar, on a phone and beside the list alike, so the first screen links them (YouTube's review asks for that). */}
        <p class="caption side__legal"><a href="/privacy">{t('legal.privacy')}</a> · <a href="/terms">{t('legal.terms')}</a></p>
      </aside>
    </>
  );
}

/** The button in a toolbar that opens the drawer on phones. */
export function MenuButton() {
  return <button class="sy-btn sy-btn--quiet sy-btn--icon toolbar__menu" type="button" aria-label={t('rail.menu')} onClick={openDrawer}><Icon name="menu" /></button>;
}
