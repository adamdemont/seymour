// Modules (modules redesign, December 15; design round 1, screens 3 and 4): every module
// Seymour has or will have, by module group, each with a switch to turn it on or off on every
// device (app/sections-on.js) and its About page: what it does, where it keeps your data
// (its commons tables), what it reads outside Seymour, and what it costs (C7).
// The list is the registry (app/modules/registry.js): a new module shows here by itself.

import { useState } from 'preact/hooks';
import { t } from '@core/catalog.js';
import { href, route } from '../router.js';
import { pref, setPref } from '../prefs.js';
import { say } from '../toast.jsx';
import { ScreenHead, Empty } from '../ui.jsx';
import { Icon } from '../Icon.jsx';
import { SWITCHABLE } from '../sections.js';
import { isOn, switchModule } from '../sections-on.js';
import { GROUPS, MODULES, MODULE, TOP, isBuilt, sectionsOf } from '../modules/registry.js';
import { useWords } from '../words.js';
import { GROUP_ICON } from '../modules/group-looks.js';
import { lockRecord, lockSet } from '../lock.js';
import '../modules.css';

/** @typedef {import('../modules/registry.js').Module} Module */

const nameOf = (/** @type {Module} */ m) => t(`frame.mod.${m.id}.name`);
const whatOf = (/** @type {Module} */ m) => t(`frame.mod.${m.id}.what`);

/** Whether a module is on: its own section and its views' (Feeds is Articles, Forums, Social and Saved too). @param {Module} m */
// A module is on while any of its views that can be switched is on (Saved, under Feeds, can't be:
// it keeps what you saved from every module).
const modOn = (m) => { const sw = sectionsOf(m).filter((x) => SWITCHABLE.includes(x)); return sw.length === 0 || sw.some(isOn); };

/** Turns a module and its views on or off together, with one Undo. @param {Module} m @param {boolean} on */
function setModule(m, on) { switchModule(sectionsOf(m), nameOf(m), on); }

/** A module's switch, or its state in a word when it can't be switched. @param {{ m: Module }} props */
function ModSwitch({ m }) {
  const switchable = sectionsOf(m).some((x) => SWITCHABLE.includes(x));
  if (!switchable) return <span class="fr-chip fr-chip--static">{t('frame.mod.always')}</span>;
  const on = modOn(m);
  return (
    <label class="fr-mod__switch">
      <span class="sy-visually-hidden">{nameOf(m)}</span>
      <input type="checkbox" role="switch" class="fr-switch" checked={on} onChange={(e) => setModule(m, /** @type {HTMLInputElement} */ (e.currentTarget).checked)} />
      <span aria-hidden="true">{t(on ? 'frame.mod.on' : 'frame.mod.off')}</span>
    </label>
  );
}

/** One module on the Modules screen. @param {{ m: Module }} props */
function ModRow({ m }) {
  const built = isBuilt(m);
  return (
    <li class={`fr-mod ${built ? '' : 'is-coming'}`}>
      <span class={`fr-modbox fr-g-${m.group}`} aria-hidden="true"><Icon name={built ? /** @type {string} */ (m.section) : 'modules'} /></span>
      <div class="fr-mod__text">
        <a class="fr-mod__name" href={href(`/modules/${m.id}`)} aria-label={t('frame.mod.about', { name: nameOf(m) })}>{nameOf(m)}</a>
        {m.private && <span class="fr-badge fr-mod__private">{t('frame.mod.privateTag')}</span>}
        <p class="fr-mod__what">{whatOf(m)}</p>
      </div>
      {built ? <ModSwitch m={m} /> : <span class="fr-chip fr-chip--static">{t('frame.mod.coming')}</span>}
    </li>
  );
}

/**
 * A private module on (Medical, Budget, Taxes, Documents) and no passcode on this device: a
 * passcode is suggested, so Seymour locks when you step away (data protection, December 16).
 */
function LockNote() {
  lockSet.value; // read, so the note goes once a passcode is set
  const on = MODULES.filter((m) => m.private && m.section && isOn(m.section));
  if (!on.length || lockRecord()) return null;
  const names = on.map(nameOf).join(', ');
  return (
    <p class="fr-modules__lock" role="note">
      <Icon name="shield" />
      <span>{t(on.length === 1 ? 'frame.mod.lockNoteOne' : on.length > 3 ? 'frame.mod.lockNoteMany' : 'frame.mod.lockNote', { names })}</span>
      <a class="fr-btn" href={href('/settings/privacy')}>{t('frame.mod.lockSet')}</a>
    </p>
  );
}

export function ModulesScreen() {
  const ready = useWords('modules');
  pref('sections.off'); pref('sections.on'); // read, so the switches redraw when either changes
  const [q, setQ] = useState('');
  const [show, setShow] = useState(/** @type {'all' | 'on' | 'off'} */ ('all'));
  if (!ready) return <div class="fr-screen fr-modules" aria-busy="true" />;
  const f = q.trim().toLowerCase();
  const hit = (/** @type {Module} */ m) => !f || nameOf(m).toLowerCase().includes(f) || whatOf(m).toLowerCase().includes(f);
  const mods = TOP.filter(isBuilt);
  const on = mods.filter(modOn).length;
  const counts = { all: mods.length, on, off: mods.length - on };
  const shown = (/** @type {Module} */ m) => show === 'all' || (show === 'on') === modOn(m);
  // Only modules that work are shown (Adam, December 15: no shells); A to Z in each group, as in the panel.
  const groups = GROUPS.map((g) => ({ g, list: mods.filter((m) => m.group === g && hit(m) && shown(m)) })).filter((x) => x.list.length);
  return (
    <div class="fr-screen fr-modules">
      <ScreenHead title={t('frame.screen.modules')} sub={`${t('frame.mod.ofOn', { on: String(on), all: String(mods.length) })} ${t('frame.mod.subAll')}`} />
      <div class="fr-modules__tools">
        <div class="fr-chips" role="group" aria-label={t('frame.mod.show')}>
          {(/** @type {const} */ (['all', 'on', 'off'])).map((k) => (
            <button key={k} type="button" class={`fr-chip ${show === k ? 'is-on' : ''}`} aria-pressed={show === k} onClick={() => setShow(k)}>
              {t(`frame.mod.show${k[0].toUpperCase()}${k.slice(1)}`)} <span class="fr-chip__n">{counts[k]}</span>
            </button>
          ))}
        </div>
        <label class="fr-filter fr-modules__filter">
          <Icon name="search" />
          <input type="search" value={q} placeholder={t('frame.mod.filter')} aria-label={t('frame.mod.filter')} onInput={(e) => setQ(/** @type {HTMLInputElement} */ (e.currentTarget).value)} />
        </label>
      </div>
      <LockNote />
      {/* Jump to a group (layout pass, December 20): nineteen groups make a long page on a phone. */}
      {groups.length > 1 && (
        <ul class="fr-modules__jump" aria-label={t('frame.mod.jump')}>
          {groups.map(({ g }) => <li key={g} class={`fr-g-${g}`}><a href={`#modgroup-${g}`} onClick={(e) => { e.preventDefault(); const h = document.getElementById(`modgroup-${g}`); h?.scrollIntoView({ block: 'start' }); h?.focus({ preventScroll: true }); }}><Icon name={GROUP_ICON[g]} />{t(`frame.group.${g}`)}</a></li>)}
        </ul>
      )}
      {!groups.length && <p class="fr-hint">{f ? t('frame.mod.noMatch', { q: q.trim() }) : t(show === 'off' ? 'frame.mod.noneOff' : 'frame.mod.noneOn')}</p>}
      <div class="fr-modules__groups">
        {groups.map(({ g, list }) => (
          <section key={g} class={`fr-setcard fr-modgroupcard fr-g-${g}`} aria-labelledby={`modgroup-${g}`}>
            <h2 class="fr-setcard__title" id={`modgroup-${g}`} tabIndex={-1}><span class="fr-modgroupcard__icon" aria-hidden="true"><Icon name={GROUP_ICON[g]} /></span>{t(`frame.group.${g}`)}</h2>
            <p class="fr-modgroupcard__blurb">{t(`frame.mod.group.${g}`)}</p>
            <ul class="fr-mods">{list.map((m) => <ModRow key={m.id} m={m} />)}</ul>
          </section>
        ))}
      </div>
    </div>
  );
}

/** About this module (C7): what it does, its data, what it reads, what it costs. */
export function ModuleScreen() {
  const ready = useWords('modules');
  pref('sections.off'); pref('sections.on');
  if (!ready) return <div class="fr-screen fr-module" aria-busy="true" />;
  const m = MODULE[route.value.params.id];
  if (!m || !isBuilt(m)) {
    return (
      <div class="fr-screen">
        <ScreenHead title={t('frame.screen.module')} />
        <Empty title={t('frame.mod.unknown')}><a class="fr-btn" href={href('/modules')}>{t('frame.mod.back')}</a></Empty>
      </div>
    );
  }
  const built = isBuilt(m);
  const on = built && modOn(m);
  const tables = m.commons ?? [];
  return (
    <div class="fr-screen fr-module">
      <p class="fr-module__crumb"><a href={href('/modules')}>{t('frame.mod.back')}</a> · <span class={`fr-g-${m.group} fr-module__group`}>{t(`frame.group.${m.group}`)}</span></p>
      <ScreenHead title={nameOf(m)} sub={whatOf(m)}
        actions={built ? <>{on && <a class="fr-btn fr-btn--primary" href={href(`/${m.section}`)}>{t('frame.mod.open')}</a>}<ModSwitch m={m} /></> : <span class="fr-chip fr-chip--static">{t('frame.mod.coming')}</span>} />
      {m.private && on && <LockNote />}
      <dl class="fr-setcard fr-module__about">
        {!built && <><dt>{t('frame.mod.status')}</dt><dd>{t('frame.mod.statusComing')}</dd></>}
        <dt>{t('frame.mod.keeps')}</dt>
        <dd>{tables.length ? t('frame.mod.keepsText', { tables: tables.join(', ') }) : t('frame.mod.keepsNone')}</dd>
        <dt>{t('frame.mod.reads')}</dt>
        <dd>{m.needs?.length ? <ul>{m.needs.map((n) => <li key={n}>{t(`frame.mod.need.${n}`)}</li>)}</ul> : t('frame.mod.readsNone')}</dd>
        <dt>{t('frame.mod.cost')}</dt>
        <dd>{t('frame.mod.costFree')}</dd>
      </dl>
    </div>
  );
}
