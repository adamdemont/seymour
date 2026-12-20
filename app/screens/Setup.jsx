// First-run setup (the prototype Adam approved, December 16): six short steps on a new
// library. What Seymour does; which modules (a starting point, then any module by group);
// where home is (My places); where the library syncs (the real Connect a cloud); a few
// things to follow (starter sets); and done. Every step can be skipped, and every choice
// is the same one Modules, Weather, Settings and Add make later. The step survives a trip
// to a cloud's sign-in page (kept in this tab's session).

import { DemoTry } from '../DemoBanner.jsx';
import { useState } from 'preact/hooks';
import { t, num } from '@core/catalog.js';
import { useQuery } from '../library.js';
import { navigate, href } from '../router.js';
import { pref, setPref } from '../prefs.js';
import { Icon } from '../Icon.jsx';
import { GROUPS, TOP, sectionsOf } from '../modules/registry.js';
import { SWITCHABLE, OPT_IN } from '../sections.js';
import { FindPlace } from './Weather.jsx';
import { SyncSettings } from '../SyncSettings.jsx';
import { Picker } from '../Starters.jsx';
import { useSync } from '../sync.js';

const STEPS = 6;
const KEPT = 'seymour.setup';

/** Core's modules: on in every starting point. */
const CORE = TOP.filter((m) => m.group === 'core').map((m) => /** @type {string} */ (m.section));
/** Core, every module of these groups and these extra modules, never a sensitive one (those you turn on yourself). */
const startOf = (/** @type {string[]} */ groups, /** @type {string[]} */ extra = []) => [...new Set([...CORE,
  ...TOP.filter((m) => groups.includes(m.group)).map((m) => /** @type {string} */ (m.section)), ...extra])].filter((id) => !OPT_IN.includes(id));

/**
 * Starting points (the in-depth design's F-06, December 19, plus Seymour's first one, Just reading): the modules each
 * turns on, by their section ids. Five or six choices, not nineteen groups (Hick's law); every module stays one tap away below.
 */
export const STARTS = /** @type {Record<string, string[]>} */ ({
  basics: startOf([], ['budget', 'bills', 'medical', 'medicines', 'homes', 'weather', 'alerts']),
  reader: ['feeds', 'podcasts', 'tasks', 'events'],
  money: startOf(['finances', 'legal', 'government'], ['homes', 'belongings', 'mail']),
  family: startOf(['family', 'home', 'food', 'health', 'social']),
  work: startOf(['career', 'education', 'business'], ['income', 'taxes', 'retirement']),
  all: startOf([...GROUPS]),
});

/** @returns {{ step: number, picks: string[] | null, start: string | null }} */
function kept() {
  try { return { step: 0, picks: null, start: null, ...JSON.parse(sessionStorage.getItem(KEPT) ?? '{}') }; } catch { return { step: 0, picks: null, start: null }; }
}
/** @param {{ step: number, picks: string[] | null, start: string | null }} v */
function keep(v) { try { sessionStorage.setItem(KEPT, JSON.stringify(v)); } catch { /* this tab only */ } }

/** The modules on now, by section id. */
function onNow() {
  const off = new Set(/** @type {string[]} */ (pref('sections.off') ?? []));
  return TOP.filter((m) => !off.has(/** @type {string} */ (m.section))).map((m) => /** @type {string} */ (m.section));
}

/** Setup is over: Today, with what was chosen. */
export function finishSetup() {
  setPref('setup.done', true);
  setPref('start.dismissed', true);
  try { sessionStorage.removeItem(KEPT); } catch { /* nothing kept */ }
  navigate('/home');
}

export function SetupScreen() {
  const [state, setState] = useState(kept);
  const set = (/** @type {Partial<typeof state>} */ v) => { const n = { ...state, ...v }; setState(n); keep(n); };
  const go = (/** @type {number} */ step) => { set({ step: Math.max(0, Math.min(STEPS - 1, step)) }); document.getElementById('fr-title')?.focus(); };
  const picks = state.picks ?? onNow();
  const { step } = state;
  // Steps between Modules and Ready can be skipped; the first and last can't.
  const middle = 1 < step && step < STEPS - 1;
  return (
    <div class="fr-screen fr-setup">
      <div class="fr-setup__box">
        <ol class="fr-setup__steps" aria-label={t('frame.setup.progress', { n: step + 1, of: STEPS })}>
          {Array.from({ length: STEPS }, (_, i) => <li key={i} class={i <= step ? 'is-on' : ''} aria-current={i === step ? 'step' : undefined}><span class="sy-visually-hidden">{t('frame.setup.stepN', { n: i + 1 })}</span></li>)}
        </ol>
        {step === 0 && <Hello onStart={() => go(1)} />}
        {step === 1 && <Modules picks={picks} start={state.start} onPick={(p, start = state.start) => set({ picks: p, start })} />}
        {step === 2 && <Home />}
        {step === 3 && <Sync picks={picks} />}
        {step === 4 && <Follow />}
        {step === 5 && <Ready picks={picks} />}
        {step > 0 && (
          <div class="fr-setup__nav">
            <button type="button" class="fr-btn fr-btn--quiet" onClick={() => go(step - 1)}>{t('frame.setup.back')}</button>
            <span class="fr-setup__gap" />
            {middle && <button type="button" class="fr-btn fr-btn--quiet" onClick={() => go(step + 1)}>{t('frame.setup.skip')}</button>}
            {step === 1 && <button type="button" class="fr-btn fr-btn--primary" disabled={!picks.length} onClick={() => { applyPicks(picks); go(2); }}>{t('frame.setup.continueWith', { n: picks.length })}</button>}
            {middle && <button type="button" class="fr-btn fr-btn--primary" onClick={() => go(step + 1)}>{t('frame.setup.continue')}</button>}
            {step === STEPS - 1 && <button type="button" class="fr-btn fr-btn--primary" onClick={finishSetup}>{t('frame.setup.openToday')}</button>}
          </div>
        )}
      </div>
    </div>
  );
}

/** Switches on the modules picked and off the rest (every module's sections together). @param {string[]} picks */
function applyPicks(picks) {
  const on = new Set(TOP.filter((m) => picks.includes(/** @type {string} */ (m.section))).flatMap(sectionsOf));
  setPref('sections.off', SWITCHABLE.filter((id) => !on.has(id) && !OPT_IN.includes(id)));
  // A sensitive module starts off and is on only while it's in sections.on: on here only if picked by its own chip.
  setPref('sections.on', OPT_IN.filter((id) => on.has(id)));
}

/** @param {{ onStart: () => void }} props */
function Hello({ onStart }) {
  return (
    <div class="fr-setup__hello">
      <img src="/favicon.svg" alt="" width="72" height="72" class="fr-setup__mark" />
      <h1 class="fr-setup__title" id="fr-title" tabIndex={-1}>{t('frame.setup.hello')}</h1>
      <p class="fr-setup__lead">{t('frame.setup.helloLead')}</p>
      <ul class="fr-setup__four">
        {/** @type {const} */ ([['follow', 'plus'], ['notice', 'changed'], ['act', 'check'], ['remember', 'saved']]).map(([id, icon]) => (
          <li key={id} class="fr-setup__tile"><Icon name={icon} /><span><b>{t(`frame.setup.four.${id}`)}</b><span class="fr-hint">{t(`frame.setup.four.${id}.text`)}</span></span></li>
        ))}
      </ul>
      <div class="fr-setup__go">
        <button type="button" class="fr-btn fr-btn--primary" onClick={onStart}>{t('frame.setup.start')}</button>
        <button type="button" class="fr-btn" onClick={finishSetup}>{t('frame.setup.skipAll')}</button>
        <DemoTry />
      </div>
      <p class="fr-hint">{t('frame.setup.helloNote')}</p>
      <p class="fr-hint">{t('frame.demo.tryAbout')}</p>
    </div>
  );
}

/** @param {{ picks: string[], start: string | null, onPick: (picks: string[], start?: string | null) => void }} props */
function Modules({ picks, start, onPick }) {
  const toggle = (/** @type {string} */ id) => onPick(picks.includes(id) ? picks.filter((x) => x !== id) : [...picks, id], null);
  return (
    <>
      <h1 class="fr-setup__h" id="fr-title" tabIndex={-1}>{t('frame.setup.modules')}</h1>
      <p class="fr-setup__lead">{t('frame.setup.modulesLead')}</p>
      <ul class="fr-setup__starts">
        {Object.entries(STARTS).map(([id, list]) => (
          <li key={id}>
            <button type="button" class={`fr-option ${start === id ? 'is-on' : ''}`} aria-pressed={start === id} onClick={() => onPick([...list], id)}>
              <Icon name="modules" />
              <span class="fr-option__text"><span class="fr-option__title">{t(`frame.setup.start.${id}`)}</span><span class="fr-hint">{t(`frame.setup.start.${id}.text`)}</span></span>
            </button>
          </li>
        ))}
      </ul>
      {GROUPS.map((g) => (
        <div key={g} class={`fr-setup__group fr-g-${g}`}>
          <p class="fr-label"><span class="fr-modbadge"><span class="fr-modbadge__dot" aria-hidden="true" />{t(`frame.group.${g}`)}</span></p>
          <div class="fr-chips" role="group" aria-label={t(`frame.group.${g}`)}>
            {TOP.filter((m) => m.group === g).map((m) => {
              const id = /** @type {string} */ (m.section);
              const on = picks.includes(id);
              return (
                <button key={id} type="button" class={`fr-chip ${on ? 'is-on' : ''}`} aria-pressed={on} onClick={() => toggle(id)}>
                  {on && <Icon name="check" />}{t(`frame.section.${id}`)}{m.private && <><Icon name="lock" /><span class="sy-visually-hidden">{t('frame.setup.private')}</span></>}
                </button>
              );
            })}
          </div>
        </div>
      ))}
    </>
  );
}

function Home() {
  const places = /** @type {{ key: string, name: string, label: string | null }[] | undefined} */ (useQuery('places.list').result.value);
  const [adding, setAdding] = useState(false);
  return (
    <>
      <h1 class="fr-setup__h" id="fr-title" tabIndex={-1}>{t('frame.setup.home')}</h1>
      <p class="fr-setup__lead">{t('frame.setup.homeLead')}</p>
      {places && places.length > 0 && (
        <ul class="fr-rows">
          {places.map((p) => <li key={p.key} class="fr-rows__row"><Icon name="pin" /><div class="fr-rows__body"><p class="fr-rows__title">{p.name}</p><p class="fr-rows__meta">{p.label ?? ''}</p></div></li>)}
        </ul>
      )}
      {!places ? null : (!places.length || adding)
        ? <FindPlace count={places.length} nameAs={places.length ? '' : t('frame.setup.homeName')} onDone={() => setAdding(false)} onCancel={places.length ? () => setAdding(false) : undefined} />
        : <button type="button" class="fr-btn" onClick={() => setAdding(true)}><Icon name="plus" />{t('frame.setup.anotherPlace')}</button>}
    </>
  );
}

/** @param {{ picks: string[] }} props */
function Sync({ picks }) {
  const privateOn = TOP.some((m) => m.private && picks.includes(/** @type {string} */ (m.section)));
  return (
    <>
      <h1 class="fr-setup__h" id="fr-title" tabIndex={-1}>{t('frame.setup.sync')}</h1>
      <p class="fr-setup__lead">{t('frame.setup.syncLead')}</p>
      {privateOn && <p class="fr-setcard fr-setup__note" role="note"><Icon name="lock" /> <span><b>{t('frame.setup.privateTitle')}</b> {t('frame.setup.privateText')} <a href={href('/settings/privacy')}>{t('frame.setup.privateLink')}</a></span></p>}
      <SyncSettings />
    </>
  );
}

function Follow() {
  return (
    <>
      <h1 class="fr-setup__h" id="fr-title" tabIndex={-1}>{t('frame.setup.follow')}</h1>
      <p class="fr-setup__lead">{t('frame.setup.followLead')}</p>
      <Picker welcome>
        <a class="fr-btn" href={href('/bring')}>{t('frame.setup.bring')}</a>
      </Picker>
    </>
  );
}

/** @param {{ picks: string[] }} props */
function Ready({ picks }) {
  const places = /** @type {{ name: string, label: string | null }[]} */ (useQuery('places.list').result.value ?? []);
  const s = useSync();
  const home = places[0];
  return (
    <div class="fr-setup__hello">
      <span class="fr-setup__done"><Icon name="check" /></span>
      <h1 class="fr-setup__title" id="fr-title" tabIndex={-1}>{t('frame.setup.ready')}</h1>
      <p class="fr-setup__lead">{[
        t('frame.setup.readyModules', { n: num(picks.length) }),
        home ? t('frame.setup.readyHome', { place: home.label ?? home.name }) : t('frame.setup.readyNoHome'),
        s.connected ? t('frame.setup.readySync') : t('frame.setup.readyNoSync'),
      ].join(' ')}</p>
    </div>
  );
}
