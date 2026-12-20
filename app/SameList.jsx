// The line under a module's tabs that says where its list also lives (layout pass, December 20;
// app/modules/one-home.js): a tab showing part of another module's list names that list and
// links to it, and the list's home names the modules that show parts of it.

import { t } from '@core/catalog.js';
import { href } from './router.js';
import { Icon } from './Icon.jsx';
import { sharedOf, partsOf, sectionOf } from './modules/one-home.js';
import { isOn } from './sections-on.js';

/** Which tab of its module a home address is, for its words; a module's whole list has none. */
const TAB_OF = /** @type {Record<string, string>} */ ({
  '/resume': 'experience', '/resume/achievements': 'achievements', '/resume/certifications': 'certifications', '/devices/accounts': 'accounts',
  '/network/log': 'log', '/budget/accounts': 'accounts', '/budget/tx': 'tx', '/income': 'sources', '/insurance': 'policies',
  '/belongings': 'inventory', '/groceries/pantry': 'pantry', '/medical/appointments': 'appointments', '/medical': 'medicines', '/medical/conditions': 'conditions',
  '/locals/groups': 'groups', '/locals': 'services', '/trips': 'upcoming', '/contacts/friends': 'friends', '/contacts/work': 'work', '/habits': 'habits', '/schools': 'schools', '/investments/goals': 'goals', '/medical/doctors': 'doctors',
});

/** "Résumés › Experience", or a module's name alone for its whole list. @param {string} path */
export function whereOf(path) {
  const name = t(`frame.section.${sectionOf(path)}`);
  const tab = TAB_OF[path];
  return tab ? t('frame.same.at', { name, tab: t(`frame.same.tab.${tab}`) }) : name;
}

/** Names joined as people write them: "A, B and C". @param {string[]} names */
const joined = (names) => (names.length > 1 ? t('frame.same.and', { list: names.slice(0, -1).join(', '), last: names[names.length - 1] }) : names[0] ?? '');

/** @param {{ section: string, tab: string, first: boolean }} props */
export function SameList({ section, tab, first }) {
  const s = sharedOf(section, tab, isOn);
  const parts = s ? [] : partsOf(section, tab, first, isOn);
  if (!s && !parts.length) return null;
  if (s) {
    const where = whereOf(s.home);
    return (
      <p class="fr-samelist" role="note">
        <Icon name="link" />
        <span>{t(`frame.same.${s.how}`, { where })} <a href={href(s.home)}>{t('frame.same.open', { where })}</a></span>
      </p>
    );
  }
  return (
    <p class="fr-samelist" role="note">
      <Icon name="link" />
      <span>{t('frame.same.parts', { names: joined(parts.map((p) => t(`frame.section.${p}`))) })}</span>
    </p>
  );
}
