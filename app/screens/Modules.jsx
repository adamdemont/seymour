// Settings → Modules (docs/screens.md, "Settings"; 0.13.1): each module with what it adds,
// the outside services it needs, the modules it relies on and those that rely on it, and
// its switch. Off, a module's sidebar entries, settings, Add sources and checks go, and
// its data stays; the switch syncs (core/module-switch.js). Blogs, the base type, is
// always on. Loaded when the section first opens.

import { t } from '@core/catalog.js';
import { registeredModules, isModuleOn, dependentsOf, reliedOnBy } from '@core/modules.js';
import { switchModule, moduleName } from '@core/module-switch.js';

/** Names in a line, or the words for none. @param {string[]} list @param {string} none */
const listed = (list, none) => (list.length ? list.join(', ') : none);

export default function ModulesPanel() {
  const all = registeredModules();
  return (
    <div class="sy-panel settings__group modules">
      {all.map((m) => {
        const id = `module-${m.id.replace('.', '-')}`;
        const on = isModuleOn(m.id);
        const needs = (m.connections ?? []).filter((c) => !c.soon).map((c) => c.name());
        const relies = reliedOnBy(m.id).map(moduleName);
        const reliedBy = dependentsOf(m.id).map(moduleName);
        return (
          <div key={m.id} class="sy-setting module" data-module={m.id}>
            <label class="body" id={`${id}-label`} for={id}>{moduleName(m)}</label>
            <span class="caption sy-setting__help module__about" id={`${id}-about`}>
              {m.about?.()}
              <span class="module__facts">{t('modules.needs', { names: listed(needs, t('modules.needsNothing')) })}</span>
              <span class="module__facts">{t('modules.reliesOn', { names: listed(relies, t('modules.nothing')) })}</span>
              {reliedBy.length > 0 && <span class="module__facts">{t('modules.reliedOnBy', { names: reliedBy.join(', ') })}</span>}
              {m.base && <span class="module__facts">{t('modules.base')}</span>}
            </span>
            <label class="sy-switch" for={id}>
              <input id={id} type="checkbox" role="switch" checked={on} disabled={!!m.base} aria-describedby={`${id}-about`}
                onChange={async (e) => { const box = /** @type {HTMLInputElement} */ (e.currentTarget); const want = box.checked; if (!(await switchModule(m.id, want))) box.checked = isModuleOn(m.id); }} />
              <span />
            </label>
          </div>
        );
      })}
    </div>
  );
}
