// A module's tabs (modules redesign, December 15; prototype): plain nouns, each its own
// address (/<module>/<tab>), and About last, which opens the module's page in Modules.

import { t } from '@core/catalog.js';
import { href } from './router.js';
import { ViewSwitch } from './EditTable.jsx';

/**
 * view: List or Table, for a module whose rows can be changed in place (app/EditTable.jsx).
 * @param {{ base: string, module: string, tabs: { id: string, label: string, n?: number }[], current: string, label: string,
 *   view?: { value: 'list' | 'table', onChange: (v: 'list' | 'table') => void } }} props
 */
export function ModuleTabs({ base, module, tabs, current, label, view }) {
  const nav = (
    <nav class="fr-modtabs" aria-label={label}>
      {tabs.map((x, i) => (
        <a key={x.id} class={`fr-modtabs__tab ${current === x.id ? 'is-on' : ''}`} href={href(i === 0 ? base : `${base}/${encodeURIComponent(x.id)}`)}
          aria-current={current === x.id ? 'page' : undefined}>
          {x.label}{x.n != null && <span class="fr-modtabs__n fr-num">{x.n}</span>}
        </a>
      ))}
      <a class="fr-modtabs__tab" href={href(`/modules/${module}`)}>{t('frame.modtabs.about')}</a>
    </nav>
  );
  return view ? <div class="fr-modtabs-row">{nav}<ViewSwitch value={view.value} onChange={view.onChange} /></div> : nav;
}
