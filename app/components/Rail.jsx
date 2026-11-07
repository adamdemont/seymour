// The nav rail (desktop) and the bottom tab bar (phone): the six tabs (docs/screens.md,
// Decided here), Settings and the menu. The current tab comes from the route. A tab a
// module draws (Entertainment, 3.0) shows while that module is on.

import { t } from '@core/catalog.js';
import { route } from '@core/router.js';
import { moduleScreen } from '@core/modules.js';
import { Icon } from './Icon.jsx';
import markLight from '../../brand/logo/mark-small.svg';
import markDark from '../../brand/logo/mark-small-dark.svg';

const TABS = [
  ['dashboard', '/dashboard', 'dashboard'],
  ['items', '/items/unread', 'inbox'],
  ['feeds', '/feeds', 'feeds'],
  ['entertainment', '/entertainment', 'entertainment'],
  ['organize', '/organize', 'organize'],
  ['logs', '/logs', 'logs'],
];

/** The tabs shown: a module's goes while it's off. */
const shownTabs = () => TABS.filter(([key]) => key !== 'entertainment' || moduleScreen('entertainment'));

/** Which tab a screen belongs to. */
const TAB_OF = { items: 'items', item: 'items', dashboard: 'dashboard', feeds: 'feeds', feedHealth: 'feeds', feed: 'feeds', entertainment: 'entertainment', title: 'entertainment', organize: 'organize', logs: 'logs' };

/** @param {{ problems?: number, dark?: boolean, onMenu?: () => void }} props */
export function Rail({ problems = 0, dark = true, onMenu }) {
  const current = TAB_OF[/** @type {keyof typeof TAB_OF} */ (route.value.screen)];
  return (
    <nav class="sy-rail frame__rail" aria-label={t('app.name')}>
      <button class="sy-btn sy-btn--quiet sy-btn--icon" type="button" aria-label={t('rail.menu')} onClick={onMenu}><Icon name="menu" large /></button>
      <img class="sy-rail__logo" src={dark ? markDark : markLight} alt="" width="28" height="28" />
      {shownTabs().map(([key, href, icon]) => {
        const label = key === 'logs' && problems ? t('rail.logs.problems', { n: problems }) : t(`rail.${key}`);
        return (
          <a key={key} href={href} aria-label={label} title={t(`rail.${key}`)} aria-current={current === key ? 'page' : undefined}>
            <Icon name={icon} large />
            {key === 'logs' && problems > 0 && <span class="sy-count-pill caption sy-num rail__badge">{problems}</span>}
          </a>
        );
      })}
      <span class="sy-rail__gap" />
      <a href="/settings" aria-label={t('rail.settings')} title={t('rail.settings')} aria-current={route.value.screen === 'settings' ? 'page' : undefined}><Icon name="settings" large /></a>
    </nav>
  );
}

/** @param {{ problems?: number }} props */
export function Tabs({ problems = 0 }) {
  const current = TAB_OF[/** @type {keyof typeof TAB_OF} */ (route.value.screen)];
  return (
    <nav class="frame__tabs" aria-label={t('app.name')}>
      {shownTabs().map(([key, href, icon]) => (
        <a key={key} class="caption" href={href} aria-current={current === key ? 'page' : undefined} aria-label={key === 'logs' && problems ? t('rail.logs.problems', { n: problems }) : undefined}>
          <Icon name={icon} large />
          {t(`rail.${key}`)}
        </a>
      ))}
    </nav>
  );
}
