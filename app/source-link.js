// "Show all its posts" from a source's page (6.5): the section's list with only that source,
// read or not. Each section keeps its own filters, so the page passes the source in the
// address (/podcasts?source=key); the section takes it into its filters once and tidies the
// address. Articles' filters are shared (app/articles.js), so its page sets them directly.

import { useEffect } from 'preact/hooks';
import { route, navigate } from './router.js';

/** @param {string} section its path, e.g. 'podcasts' @param {(source: string) => void} take sets the section's filters to that source alone */
export function useSourceLink(section, take) {
  const wanted = route.value.query?.get('source') ?? '';
  useEffect(() => {
    if (!wanted) return;
    take(wanted);
    navigate(`/${section}`, { replace: true });
  }, [wanted]);
}
