// A module's tabs (modules redesign, December 15; prototype): plain nouns, each its own
// address (/<module>/<tab>), and About last, which opens the module's page in Modules.

import { useEffect, useRef } from 'preact/hooks';
import { t } from '@core/catalog.js';
import { href } from './router.js';
import { ViewSwitch } from './EditTable.jsx';
import { MODULE, MODULES, topOfSection } from './modules/registry.js';
import { SameList } from './SameList.jsx';
import { sectionOf } from './modules/one-home.js';

/** A folded module's tab: what it adds to its module, where that has words (Medicines in Care), else its name. @param {string} section */
const foldName = (section) => {
  const key = `frame.modtabs.fold.${section}`;
  const words = t(key);
  return words === key ? t(`frame.section.${section}`) : words;
};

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
  // A module folded into another (Credit in Debt and credit, Sources in Inbox; the in-depth design, December 19)
  // starts with a way back to it, and the module lists the ones folded into it that its own tabs don't open.
  const own = MODULE[module] ?? MODULES.find((m) => m.section === module || `/${m.section}` === base);
  const parent = own?.partOf ? MODULE[own.partOf] : null;
  const opens = new Set(tabs.map((x, i) => (x.to ?? (i === 0 ? base : `${base}/${x.id}`)).split('?')[0]));
  const folded = MODULES.filter((m) => own && m.partOf === own.id && typeof m.section === 'string' && !opens.has(`/${m.section}`) && `/${m.section}` !== base);
  // A tab that opens another module's screen says which (Mood, in Journal), so it never looks like this module's own list (December 20).
  const away = (/** @type {string | undefined} */ to) => {
    if (!to || !own) return null;
    const there = topOfSection(sectionOf(to));
    return there && there.id !== own.id && typeof there.section === 'string' ? t(`frame.section.${there.section}`) : null;
  };
  const nav = (
    <nav class="fr-modtabs" aria-label={label} ref={ref}>
      {parent && typeof parent.section === 'string' && (
        <a class="fr-modtabs__tab fr-modtabs__up" href={href(`/${parent.section}`)} aria-label={t('frame.modtabs.upLabel', { name: t(`frame.section.${parent.section}`) })}>{t('frame.modtabs.up', { name: t(`frame.section.${parent.section}`) })}</a>
      )}
      {tabs.map((x, i) => {
        const where = away(x.to);
        return (
          <a key={x.id} class={`fr-modtabs__tab ${current === x.id ? 'is-on' : ''} ${where ? 'fr-modtabs__tab--away' : ''}`} href={href(x.to ?? (i === 0 ? base : `${base}/${encodeURIComponent(x.id)}`))}
            aria-current={current === x.id ? 'page' : undefined} {...(x.extra ?? {})}>
            {x.label}{where ? <span class="fr-modtabs__in">{where === x.label ? '' : t('frame.modtabs.in', { name: where })}</span> : null}
            {x.n && !where ? <span class="fr-modtabs__n fr-num">{x.n}</span> : null}
          </a>
        );
      })}
      {folded.map((m) => <a key={m.id} class="fr-modtabs__tab" href={href(`/${m.section}`)}>{foldName(/** @type {string} */ (m.section))}</a>)}
      {about && <a class="fr-modtabs__tab" href={href(`/modules/${module}`)}>{t('frame.modtabs.about')}</a>}
    </nav>
  );
  const first = tabs[0]?.id === current;
  const same = <SameList section={sectionOf(base)} tab={current} first={first} />;
  return view ? <><div class="fr-modtabs-row">{nav}<ViewSwitch value={view.value} onChange={view.onChange} /></div>{same}</> : <>{nav}{same}</>;
}
