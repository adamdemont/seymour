// A module's tabs (modules redesign, December 15; prototype): plain nouns, each its own
// address (/<module>/<tab>), and About last, which opens the module's page in Modules.

import { useEffect, useRef } from 'preact/hooks';
import { t } from '@core/catalog.js';
import { href } from './router.js';
import { ViewSwitch } from './EditTable.jsx';

/**
 * view: List or Table, for a module whose rows can be changed in place (app/EditTable.jsx).
 * A tab with `to` opens that address instead of /<module>/<tab>: a module whose views are
 * screens of their own (Feeds' Articles, Forums and Social; Podcasts' Videos).
 * A tab's `extra` goes on its link (Saved takes a row dropped on it).
 * @param {{ base: string, module: string, tabs: { id: string, label: string, n?: number, to?: string, extra?: Record<string, any> }[], current: string, label: string,
 *   view?: { value: 'list' | 'table', onChange: (v: 'list' | 'table') => void }, about?: boolean }} props
 */
export function ModuleTabs({ base, module, tabs, current, label, view, about = true }) {
  // On a narrow screen the strip scrolls: keep the open tab in sight (Round 3, December 17).
  const ref = useRef(/** @type {HTMLElement | null} */ (null));
  useEffect(() => {
    const on = /** @type {HTMLElement | null | undefined} */ (ref.current?.querySelector('.is-on'));
    const strip = ref.current;
    if (!on || !strip || strip.scrollWidth <= strip.clientWidth) return;
    const left = on.offsetLeft - strip.offsetLeft, right = left + on.offsetWidth;
    if (left < strip.scrollLeft || right > strip.scrollLeft + strip.clientWidth) strip.scrollLeft = Math.max(0, left - 24);
  }, [current]);
  const nav = (
    <nav class="fr-modtabs" aria-label={label} ref={ref}>
      {tabs.map((x, i) => (
        <a key={x.id} class={`fr-modtabs__tab ${current === x.id ? 'is-on' : ''}`} href={href(x.to ?? (i === 0 ? base : `${base}/${encodeURIComponent(x.id)}`))}
          aria-current={current === x.id ? 'page' : undefined} {...(x.extra ?? {})}>
          {x.label}{x.n != null && <span class="fr-modtabs__n fr-num">{x.n}</span>}
        </a>
      ))}
      {about && <a class="fr-modtabs__tab" href={href(`/modules/${module}`)}>{t('frame.modtabs.about')}</a>}
    </nav>
  );
  return view ? <div class="fr-modtabs-row">{nav}<ViewSwitch value={view.value} onChange={view.onChange} /></div> : nav;
}
