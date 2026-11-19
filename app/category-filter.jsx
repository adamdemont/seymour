// A section kept to one category (the panel's categories under each section, and the
// Taxonomy tab's sections under each category): ?cat= in the section's address. The lists
// and Mark all read keep to it, subcategories included (db/v2/queries.js, BY_CATEGORY);
// the head names it, and a chip shows everything again.

import { t } from '@core/catalog.js';
import { route, href } from './router.js';
import { useQuery } from './library.js';
import { Icon } from './Icon.jsx';

/** The category this screen's address keeps to: its key and name, or nulls. */
export function useCategoryFilter() {
  const key = route.value.query.get('cat') || null;
  const cats = /** @type {{ key: string, name: string }[]} */ (useQuery('panel.categories').result.value ?? []);
  return { key, name: key ? cats.find((c) => c.key === key)?.name ?? null : null };
}

/** The section's title, with the category it keeps to. @param {string} section @param {string | null} name */
export const titleWith = (section, name) => (name ? t('frame.categoryTitle', { section: t(`frame.section.${section}`), name }) : t(`frame.section.${section}`));

/** Showing one category, with a way back to everything. @param {{ section: string, name: string | null }} props */
export function CategoryChip({ section, name }) {
  if (!name) return null;
  return (
    <p class="fr-catfilter">
      <a class="fr-chip is-on" href={href(`/${section}`)} aria-label={t('frame.categoryClear', { name, section: t(`frame.section.${section}`) })}>
        {name}<Icon name="close" />
      </a>
    </p>
  );
}
