// Starter sets (R17 step 1; prototype round 10, November 21): the first minute. Someone who
// follows nothing yet sees Welcome on Home: a dozen interests to pick from, what each brings
// (every source listed, ticked, to untick), and Follow these, which follows them all at once
// with each interest as a category. It goes through the import ledger, so Recent imports can
// undo the whole set, and the toast's Undo does at once. Add has the same picker as Starter
// sets, for later. Seymour still starts empty: nothing is followed until you choose.

import { useEffect, useState } from 'preact/hooks';
import { t } from '@core/catalog.js';
import { siteOf } from '@core/forum-platform.js';
import { sectionOf } from '@db/v2/opml.js';
import { keyFor } from '@db/keys.js';
import * as store from '@db/v2/store.js';
import { library } from './library.js';
import { checkDue } from './checker.js';
import { useWords, wordsFor } from './words.js';
import { say } from './toast.jsx';
import { setPref } from './prefs.js';
import { addOpen } from './Add.jsx';
import { navigate } from './router.js';
import { Icon } from './Icon.jsx';
import { Brand, brandOf } from './Brand.jsx';
import { INTERESTS } from './starters.js';

/** @typedef {import('./starters.js').Starter & { interest: string }} Picked */

const KIND = /** @type {const} */ ({ Articles: 'Site', Forums: 'Forum', Social: 'Account', Podcasts: 'Show', Videos: 'Channel' });
const SECTION_ORDER = ['Articles', 'Podcasts', 'Videos', 'Forums', 'Social'];
const ALL = INTERESTS.flatMap((i) => i.sources.map((s) => s.url));

/**
 * Follows the sources picked, each interest a category (one that's here already is used as
 * it is), as one import. Its items are checked at once.
 * @param {Picked[]} picked
 * @returns {Promise<{ id: number, made: number }>}
 */
export async function followStarters(picked) {
  await wordsFor('starters');
  const now = Date.now();
  const ids = INTERESTS.map((i) => i.id).filter((id) => picked.some((s) => s.interest === id));
  const names = Object.fromEntries(ids.map((id) => [id, t(`frame.start.interest.${id}`)]));
  const keys = Object.fromEntries(await Promise.all(ids.map(async (id) => [id, await keyFor.category(null, names[id])])));
  const here = new Set(/** @type {{ key: string }[]} */ (await library.query('panel.categories')).map((c) => c.key));
  /** @type {any[]} */ const changes = [];
  for (const id of ids) {
    if (here.has(keys[id])) continue;
    changes.push({ o: 'put', t: 'Categories', k: keys[id], v: { Name: names[id], ParentID: null, CreatedAt: now } });
  }
  for (const s of picked) {
    const guess = sectionOf(s.url, s.name);
    const same = guess.section === s.section;
    const f = await store.followSource({ section: s.section, kind: KIND[s.section], name: s.name, address: s.url, format: same ? guess.format : 'RSS',
      platform: s.section === 'Forums' ? siteOf(s.url) : same ? guess.platform : null, categoryKey: keys[s.interest], now });
    changes.push(...f.changes);
  }
  const r = /** @type {any} */ (await library.importRun({ app: t('frame.start.app'), what: t('frame.start.what', { n: picked.length, names: ids.map((id) => names[id]).join(', ') }), file: '', changes }));
  checkDue({ all: true }).catch(() => {});
  return { id: r.id, made: r.made ?? picked.length };
}

/** How many of each kind: "9 sites, 3 shows, 2 channels". @param {Picked[]} list */
const kinds = (list) => SECTION_ORDER.map((s) => [s, list.filter((x) => x.section === s).length])
  .filter(([, n]) => n).map(([s, n]) => t(`frame.start.kind.${s}`, { n })).join(', ');

/**
 * The interests to pick, what each brings, and Follow these. onFollowed: after they're
 * followed (the toast with Undo is said here). section: only that section's sources, and
 * only the interests that have some (from a section's empty screen).
 * @param {{ onFollowed?: () => void, children?: any, section?: string | null }} props
 */
function Picker({ onFollowed, children, section = null }) {
  const wanted = section ? section[0].toUpperCase() + section.slice(1) : null;
  const interests = wanted ? INTERESTS.map((i) => ({ ...i, sources: i.sources.filter((s) => s.section === wanted) })).filter((i) => i.sources.length) : INTERESTS;
  const [chosen, setChosen] = useState(/** @type {string[]} */ ([]));
  const [off, setOff] = useState(/** @type {Set<string>} */ (new Set()));
  const [have, setHave] = useState(/** @type {Set<string>} */ (new Set()));
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    library.query('search.followed', { addresses: ALL }).then((rows) => setHave(new Set(/** @type {{ address: string }[]} */ (rows).map((r) => r.address)))).catch(() => {});
  }, []);
  const sets = interests.filter((i) => chosen.includes(i.id));
  // A source in two of the interests picked comes once, with the first.
  const seen = new Set();
  /** @type {Picked[]} */ const rows = sets.flatMap((i) => i.sources.filter((s) => !seen.has(s.url) && seen.add(s.url)).map((s) => ({ ...s, interest: i.id })));
  const picked = rows.filter((s) => !off.has(s.url) && !have.has(s.url));
  const toggle = (/** @type {string} */ id) => setChosen((c) => (c.includes(id) ? c.filter((x) => x !== id) : [...c, id]));
  const tick = (/** @type {string} */ url, /** @type {boolean} */ on) => { const n = new Set(off); if (on) n.delete(url); else n.add(url); setOff(n); };
  const follow = async () => {
    setBusy(true);
    setFailed(false);
    try {
      const r = await followStarters(picked);
      say(t('frame.start.followed', { n: picked.length }), () => library.importUndo(r.id), t('frame.undo'));
      setChosen([]);
      setOff(new Set());
      onFollowed?.();
    } catch (e) {
      console.warn('Following a starter set:', /** @type {Error} */ (e)?.message);
      setFailed(true);
    } finally {
      setBusy(false);
    }
  };
  return (
    <div class="fr-start">
      <div class="fr-start__chips" role="group" aria-label={t('frame.start.pickLabel')}>
        {interests.map((i) => (
          <button key={i.id} type="button" class={`fr-chip ${chosen.includes(i.id) ? 'is-on' : ''}`} aria-pressed={chosen.includes(i.id)} onClick={() => toggle(i.id)}>
            {chosen.includes(i.id) ? <Icon name="check" /> : <Brand name={`topic:${i.id}`} class="fr-start__topic" />}{t(`frame.start.interest.${i.id}`)}
          </button>
        ))}
      </div>
      {!sets.length ? <p class="fr-hint">{t('frame.start.none')}</p> : (
        <>
          <p class="fr-start__sum" aria-live="polite"><b>{t('frame.start.summary', { n: picked.length })}</b>{picked.length ? ` · ${kinds(picked)}` : ''}</p>
          <div class="fr-start__sets">
            {sets.map((i) => (
              <section key={i.id} class="fr-start__set" aria-label={t('frame.start.setLabel', { name: t(`frame.start.interest.${i.id}`) })}>
                <h3 class="fr-label">{t(`frame.start.interest.${i.id}`)}</h3>
                <ul class="fr-start__list">
                  {rows.filter((s) => s.interest === i.id).map((s) => (
                    <li key={s.url}>
                      <label class="fr-start__row">
                        <input type="checkbox" checked={have.has(s.url) || !off.has(s.url)} disabled={have.has(s.url)}
                          onChange={(e) => tick(s.url, /** @type {HTMLInputElement} */ (e.currentTarget).checked)} />
                        {/* Its platform's mark where it has one (YouTube, Stack Exchange...), else its section's icon. */}
                        {brandOf({ address: s.url }) ? <Brand name={brandOf({ address: s.url })} class="fr-start__mark" /> : <Icon name={s.section.toLowerCase()} />}
                        <span class="fr-start__name">{s.name}</span>
                        {have.has(s.url) ? <span class="fr-badge">{t('frame.start.following')}</span> : <span class="fr-rows__meta">{t(`frame.section.${s.section.toLowerCase()}`)}</span>}
                      </label>
                    </li>
                  ))}
                </ul>
              </section>
            ))}
          </div>
          <p class="fr-hint">{t('frame.start.categoryNote')}</p>
        </>
      )}
      {failed && <p class="fr-error" role="alert">{t('frame.start.failed')}</p>}
      <div class="fr-toolbar">
        {sets.length > 0 && <button type="button" class="fr-btn fr-btn--primary" disabled={busy || !picked.length} onClick={follow}>{busy ? t('frame.start.busy') : t('frame.start.follow', { n: picked.length })}</button>}
        {children}
      </div>
    </div>
  );
}

/** Add's Starter sets, of every section or one. @param {{ onClose: () => void, section?: string | null }} props */
export function StarterSheet({ onClose, section = null }) {
  if (!useWords('starters')) return null;
  return (
    <div class="fr-sheet__body">
      <p class="fr-hint">{t('frame.start.sheetLead')}</p>
      <Picker onFollowed={onClose} section={section} />
    </div>
  );
}

/**
 * Welcome, on Home while you follow nothing: the picker, Bring in from another app, Add your
 * own, and Not now, which puts it away on this device (Add's Starter sets stay).
 */
export function Welcome() {
  if (!useWords('starters')) return null;
  return (
    <section class="fr-setcard fr-welcome" aria-labelledby="fr-welcome">
      <h2 class="fr-welcome__title" id="fr-welcome">{t('frame.start.title')}</h2>
      <p class="fr-welcome__lead">{t('frame.start.lead')}</p>
      <Picker>
        <button type="button" class="fr-btn" onClick={() => navigate('/bring')}>{t('frame.start.bring')}</button>
        <button type="button" class="fr-btn" onClick={() => { addOpen.value = {}; }}>{t('frame.start.own')}</button>
        <button type="button" class="fr-btn fr-btn--quiet" onClick={() => setPref('start.dismissed', true)}>{t('frame.start.notNow')}</button>
      </Picker>
      <p class="fr-hint fr-welcome__legal">{t('frame.start.legal')} <a href="/privacy">{t('frame.about.privacy')}</a> · <a href="/terms">{t('frame.about.terms')}</a> · <a href="/about">{t('frame.about.page')}</a></p>
    </section>
  );
}
