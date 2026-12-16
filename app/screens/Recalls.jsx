// Recalls (Government; modules redesign, December 16; prototype "Recalls"): safety recalls for
// your vehicles and the things you own. Tabs Open (what needs doing, and recalls that may be
// yours), Belongings (the things checked, as a list or a table) and Resolved (fixed, or not
// yours). Vehicles come from Vehicles; NHTSA's recalls for a make, model and year are kept as
// they're found. A thing is checked by its brand against CPSC; a match is only offered, since
// a brand and model can be a near miss, and you say whether it's yours.

import { useEffect, useState } from 'preact/hooks';
import { t } from '@core/catalog.js';
import * as recalls from '@db/v2/store-recalls.js';
import * as store from '@db/v2/store.js';
import { linkRecords } from '@db/v2/store-more.js';
import { library, useQuery } from '../library.js';
import { ScreenHead, Empty, ConfirmButton } from '../ui.jsx';
import { FormSheet, Field } from '../FormSheet.jsx';
import { say } from '../toast.jsx';
import { restoreRow } from '../trash.js';
import { Icon } from '../Icon.jsx';
import { useWords } from '../words.js';
import { route, href } from '../router.js';
import { ModuleTabs } from '../ModuleTabs.jsx';
import { EditTable, useView } from '../EditTable.jsx';
import { found, checking, checkAll, answer, signature } from '../recalls.js';

/**
 * @typedef {{ key: string, name: string, category: string | null, brand: string | null, model: string | null, purchased: string | null, warranty: string | null, notes: string | null, open: number }} Thing
 * @typedef {{ key: string, year: number | null, make: string | null, model: string | null, trim: string | null, nickname: string | null, status: string }} Vehicle
 * @typedef {{ key: string, source: string, campaign: string | null, component: string | null, summary: string | null, issued: string | null, status: string, repaired: string | null,
 *   hazard: string | null, remedy: string | null, url: string | null, vehicleKey: string | null, thingKey: string | null }} Recall
 */

const TABS = /** @type {const} */ (['open', 'belongings', 'resolved']);
const val = (/** @type {Event} */ e) => /** @type {HTMLInputElement} */ (e.currentTarget).value;
const iso = (/** @type {Date} */ d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const today = () => iso(new Date());
/** "Mar 14, 2024", "Mar 2024" or "2024". @param {string} d */
const shortDate = (d) => {
  const [y, m, day] = d.split('-').map(Number);
  if (!m) return String(y);
  return new Date(y, m - 1, day || 1).toLocaleDateString(undefined, day ? { month: 'short', day: 'numeric', year: 'numeric' } : { month: 'short', year: 'numeric' });
};
const clock = (/** @type {number} */ at) => new Date(at).toLocaleString(undefined, new Date(at).toDateString() === new Date().toDateString() ? { hour: 'numeric', minute: '2-digit' } : { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
/** "2019 Honda CR-V", or its nickname. @param {Vehicle} v */
const vehicleName = (v) => v.nickname || [v.year, v.make, v.model, v.trim].filter(Boolean).join(' ') || t('frame.recalls.aVehicle');
/** "Acme blender (Acme AB-200)". @param {Thing} th */
const thingName = (th) => th.name;
const thingMeta = (/** @type {Thing} */ th) => [th.brand, th.model ? t('frame.recalls.modelIs', { model: th.model }) : '', th.category ? t(`frame.recalls.cat.${th.category}`) : '', th.purchased ? t('frame.recalls.bought', { date: shortDate(th.purchased) }) : ''].filter(Boolean).join(' · ');
const checkable = (/** @type {Vehicle} */ v) => v.status === 'Active' && Boolean(v.make && v.model && v.year);

export function RecallsScreen() {
  const ready = useWords('recalls');
  const list = /** @type {Recall[] | null} */ (useQuery('recalls.list').result.value ?? null);
  const things = /** @type {Thing[] | null} */ (useQuery('recalls.things').result.value ?? null);
  const vehicleRows = /** @type {Vehicle[] | null} */ (useQuery('vehicles.list').result.value ?? null);
  const vehicles = vehicleRows ?? [];
  const [adding, setAdding] = useState(false);
  const [view, setView] = useView('recalls');
  const tab = /** @type {typeof TABS[number]} */ (TABS.find((x) => x === route.value.params.tab) ?? 'open');
  const loaded = list !== null && things !== null && vehicleRows !== null;
  const refs = (things ?? []).map((x) => ({ key: x.key, name: x.name, brand: x.brand, model: x.model }));
  const sig = signature(vehicles, refs);
  const check = (/** @type {boolean} */ force) => {
    if (!list || !sig) return;
    checkAll({ vehicles, things: refs, kept: new Set(list.map((r) => r.key)), force })
      .then(() => { if (force) say(found.value.failed ? t('frame.recalls.checkedSome') : t('frame.recalls.checkedAll')); });
  };
  // Once a day on this device when Recalls opens, and again when what's checked changes.
  useEffect(() => { if (loaded) check(false); }, [loaded, sig]);
  if (!ready || !loaded) return <div class="fr-screen fr-resume fr-g-government" />;
  const kept = new Set(list.map((r) => r.key));
  const offers = found.value.offers.filter((o) => things.some((x) => x.key === o.thingKey) && !kept.has(recalls.recallKey('cpsc', o.recall.number ?? String(o.recall.id), o.thingKey)));
  const open = list.filter((r) => r.status === 'Open' || r.status === 'Scheduled');
  const resolved = list.filter((r) => r.status === 'Repaired' || r.status === 'Not Applicable');
  const cars = vehicles.filter(checkable);
  const owner = (/** @type {Recall} */ r) => {
    const v = r.vehicleKey ? vehicles.find((x) => x.key === r.vehicleKey) : null;
    if (v) return vehicleName(v);
    const th = r.thingKey ? things.find((x) => x.key === r.thingKey) : null;
    return th ? thingName(th) : t('frame.recalls.something');
  };
  return (
    <div class="fr-screen fr-resume fr-g-government">
      <ScreenHead title={t('frame.section.recalls')}
        sub={things.length || cars.length ? t('frame.recalls.sub', { things: t('frame.recalls.nThings', { n: things.length }), vehicles: t('frame.recalls.nVehicles', { n: cars.length }) }) : t('frame.recalls.subEmpty')}
        actions={<>
          <button type="button" class="fr-btn" disabled={checking.value || !(things.length || cars.length)} aria-busy={checking.value ? 'true' : undefined} onClick={() => check(true)}>
            <Icon name="refresh" />{checking.value ? t('frame.recalls.checking') : t('frame.recalls.checkNow')}
          </button>
          <button type="button" class="fr-btn fr-btn--primary" onClick={() => setAdding(true)}><Icon name="plus" />{t('frame.recalls.add')}</button>
        </>} />
      <ModuleTabs base="/recalls" module="recalls" label={t('frame.section.recalls')} current={tab}
        tabs={[{ id: 'open', label: t('frame.recalls.tab.open'), n: open.length + offers.length }, { id: 'belongings', label: t('frame.recalls.tab.belongings'), n: things.length }, { id: 'resolved', label: t('frame.recalls.tab.resolved'), n: resolved.length }]}
        view={tab === 'belongings' && things.length ? { value: view, onChange: setView } : undefined} />
      {adding && <ThingForm open thing={null} onClose={() => setAdding(false)} />}
      {tab === 'belongings' ? <BelongingsTab things={things} view={view} onAdd={() => setAdding(true)} />
        : tab === 'resolved' ? <ResolvedTab rows={resolved} owner={owner} />
          : <OpenTab open={open} offers={offers} things={things} cars={cars} owner={owner} onAdd={() => setAdding(true)} />}
    </div>
  );
}

/** @param {{ open: Recall[], offers: import('../recalls.js').Offer[], things: Thing[], cars: Vehicle[], owner: (r: Recall) => string, onAdd: () => void }} props */
function OpenTab({ open, offers, things, cars, owner, onAdd }) {
  const f = found.value;
  if (!things.length && !cars.length) {
    return (
      <Empty title={t('frame.recalls.empty.title')} text={t('frame.recalls.empty.text')}>
        <p class="fr-empty__actions">
          <button type="button" class="fr-btn fr-btn--primary" onClick={onAdd}><Icon name="plus" />{t('frame.recalls.add')}</button>
          <a class="fr-btn" href={href('/vehicles')}><Icon name="car" />{t('frame.recalls.addVehicle')}</a>
        </p>
      </Empty>
    );
  }
  return (
    <>
      <dl class="fr-stats fr-recalls__stats">
        <div class="fr-stat"><dt>{t('frame.recalls.stat.things')}</dt><dd class="fr-num">{things.length}</dd></div>
        <div class="fr-stat"><dt>{t('frame.recalls.stat.vehicles')}</dt><dd class="fr-num">{cars.length}</dd></div>
        <div class="fr-stat"><dt>{t('frame.recalls.stat.open')}</dt><dd class={`fr-num ${open.length ? 'fr-recalls__bad' : ''}`}>{open.length}</dd></div>
        <div class="fr-stat"><dt>{t('frame.recalls.stat.last')}</dt><dd class="fr-num">{checking.value ? t('frame.recalls.checking') : f.at ? clock(f.at) : t('frame.recalls.stat.never')}</dd></div>
      </dl>
      {f.failed && !checking.value && <p class="fr-recalls__note" role="status">{t('frame.recalls.someFailed')}</p>}
      {offers.length > 0 && (
        <section aria-labelledby="fr-recalls-offers">
          <h2 class="fr-recalls__h" id="fr-recalls-offers">{t('frame.recalls.offers')}</h2>
          <p class="fr-resume__meta">{t('frame.recalls.offersHelp')}</p>
          <ul class="fr-resume__list">{offers.map((o) => <OfferCard key={`${o.thingKey}:${o.recall.id}`} o={o} thing={/** @type {Thing} */ (things.find((x) => x.key === o.thingKey))} />)}</ul>
        </section>
      )}
      <section aria-labelledby="fr-recalls-open">
        <h2 class="fr-recalls__h" id="fr-recalls-open">{t('frame.recalls.openTitle')}</h2>
        {open.length ? <ul class="fr-resume__list">{open.map((r) => <RecallCard key={r.key} r={r} owner={owner(r)} />)}</ul>
          : <p class="fr-resume__meta fr-recalls__none"><Icon name="check" />{f.at ? t('frame.recalls.noneOpen') : t('frame.recalls.notChecked')}</p>}
      </section>
      <p class="fr-recalls__note"><Icon name="lock" />{t('frame.recalls.privacy')}</p>
      {f.recent.length > 0 && (
        <section aria-labelledby="fr-recalls-recent">
          <h2 class="fr-recalls__h" id="fr-recalls-recent">{t('frame.recalls.recent')}</h2>
          <ul class="fr-recalls__recent">
            {f.recent.map((r) => (
              <li key={r.id}>
                {r.url ? <a href={r.url} target="_blank" rel="noopener noreferrer">{r.title}</a> : r.title}
                <span class="fr-resume__meta"> · {t('frame.recalls.cpscOn', { date: r.date ? shortDate(r.date) : '' })}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
      <p class="fr-resume__meta fr-recalls__credit">{t('frame.recalls.credit')}</p>
    </>
  );
}

/** @param {{ o: import('../recalls.js').Offer, thing: Thing }} props */
function OfferCard({ o, thing }) {
  const r = o.recall;
  const product = r.products.map((p) => [p.name, p.model ? `(${p.model})` : ''].filter(Boolean).join(' ')).filter(Boolean).join('; ');
  return (
    <li class="fr-resume__row fr-recalls__card fr-recalls__card--maybe">
      <div class="fr-recalls__main">
        <div class="fr-resume__name">{r.title}</div>
        <div class="fr-resume__meta">{[t('frame.recalls.cpscOn', { date: r.date ? shortDate(r.date) : '' }), o.level === 'model' ? t('frame.recalls.matchModel', { name: thing.name, model: thing.model ?? '' }) : t('frame.recalls.matchKind', { name: thing.name })].join(' · ')}</div>
        {product && <p class="fr-recalls__p"><b>{t('frame.recalls.products')}</b> {product}</p>}
        {r.hazard && <p class="fr-recalls__p"><b>{t('frame.recalls.hazard')}</b> {r.hazard}</p>}
        <div class="fr-resume__actions">
          <button type="button" class="fr-btn fr-btn--primary" onClick={() => { answer(o, 'Open'); say(t('frame.recalls.saidMine', { name: thing.name })); }}><Icon name="check" />{t('frame.recalls.mine')}</button>
          <button type="button" class="fr-btn" onClick={() => { answer(o, 'Not Applicable'); say(t('frame.recalls.saidNotMine')); }}><Icon name="close" />{t('frame.recalls.notMine')}</button>
          {r.url && <a class="fr-btn fr-btn--quiet" href={r.url} target="_blank" rel="noopener noreferrer"><Icon name="ext" />{t('frame.recalls.read', { source: 'CPSC' })}</a>}
        </div>
      </div>
    </li>
  );
}

/** @param {{ r: Recall, owner: string }} props */
function RecallCard({ r, owner }) {
  const set = (/** @type {string} */ status, /** @type {string} */ said) => {
    const was = { status: r.status, repaired: r.repaired };
    library.change(recalls.setRecallStatus(r.key, status, today()));
    say(said, () => library.change([{ o: 'set', t: 'Recalls', k: r.key, v: { Status: was.status, RepairedDate: was.repaired } }]), t('frame.undo'));
  };
  const task = () => {
    const what = r.component ?? r.summary ?? t('frame.recalls.aRecall');
    const notes = [r.remedy, r.url].filter(Boolean).join('\n\n');
    const made = store.addTask({ title: t('frame.recalls.taskTitle', { name: owner, what: what.length > 80 ? `${what.slice(0, 79)}…` : what }), notes: notes || null, now: Date.now() });
    // Linked back, for Tasks > Modules.
    library.change([...made.changes, ...linkRecords({ table: 'Tasks', key: made.key }, 'From', { table: 'Recalls', key: r.key }, Date.now(), '/recalls/open').changes]);
    say(t('frame.recalls.taskAdded', { name: owner }));
  };
  const park = r.hazard?.startsWith('PARK');
  return (
    <li class={`fr-resume__row fr-recalls__card ${park ? 'fr-recalls__card--urgent' : ''}`}>
      <div class="fr-recalls__main">
        <div class="fr-resume__name">{owner}{r.status === 'Scheduled' && <span class="fr-badge fr-badge--going fr-recalls__badge">{t('frame.recalls.status.Scheduled')}</span>}</div>
        <div class="fr-resume__meta">{[r.component, `${r.source}${r.campaign ? ` ${r.campaign}` : ''}`, r.issued ? t('frame.recalls.issued', { date: shortDate(r.issued) }) : ''].filter(Boolean).join(' · ')}</div>
        {r.summary && <p class="fr-recalls__p">{r.summary}</p>}
        {(r.hazard || r.remedy) && (
          <div class="fr-recalls__todo">
            <div class="fr-vehicles__k">{t('frame.recalls.whatToDo')}</div>
            {r.hazard && <p class="fr-recalls__p"><b>{t('frame.recalls.hazard')}</b> {r.hazard}</p>}
            {r.remedy && <p class="fr-recalls__p"><b>{t('frame.recalls.remedy')}</b> {r.remedy}</p>}
          </div>
        )}
        <div class="fr-resume__actions">
          <button type="button" class="fr-btn fr-btn--primary" onClick={task}><Icon name="check" />{t('frame.recalls.makeTask')}</button>
          {r.status !== 'Scheduled' && <button type="button" class="fr-btn" onClick={() => set('Scheduled', t('frame.recalls.saidScheduled', { name: owner }))}><Icon name="calendar-clock" />{t('frame.recalls.scheduled')}</button>}
          <button type="button" class="fr-btn" onClick={() => set('Repaired', t('frame.recalls.saidFixed', { name: owner }))}><Icon name="done" />{t('frame.recalls.fixed')}</button>
          <button type="button" class="fr-btn fr-btn--quiet" onClick={() => set('Not Applicable', t('frame.recalls.saidNotApply'))}>{t('frame.recalls.notApply')}</button>
          {r.url && <a class="fr-btn fr-btn--quiet" href={r.url} target="_blank" rel="noopener noreferrer"><Icon name="ext" />{t('frame.recalls.read', { source: r.source })}</a>}
        </div>
      </div>
    </li>
  );
}

/** @param {{ rows: Recall[], owner: (r: Recall) => string }} props */
function ResolvedTab({ rows, owner }) {
  if (!rows.length) return <Empty title={t('frame.recalls.resolvedEmpty.title')} text={t('frame.recalls.resolvedEmpty.text')} />;
  return (
    <ul class="fr-resume__list">
      {rows.map((r) => (
        <li key={r.key} class="fr-resume__row">
          <div>
            <div class="fr-resume__name">{owner(r)}: {r.component ?? r.summary}</div>
            <div class="fr-resume__meta">{[r.status === 'Repaired' ? (r.repaired ? t('frame.recalls.fixedOn', { date: shortDate(r.repaired) }) : t('frame.recalls.status.Repaired')) : t('frame.recalls.status.Not Applicable'),
              `${r.source}${r.campaign ? ` ${r.campaign}` : ''}`].join(' · ')}</div>
          </div>
          <div class="fr-resume__actions">
            <button type="button" class="fr-btn fr-btn--quiet" onClick={() => { library.change(recalls.setRecallStatus(r.key, 'Open', today())); say(t('frame.recalls.reopened')); }}><Icon name="restart" />{t('frame.recalls.reopen')}</button>
          </div>
        </li>
      ))}
    </ul>
  );
}

/** @param {{ things: Thing[], view: 'list' | 'table', onAdd: () => void }} props */
function BelongingsTab({ things, view, onAdd }) {
  const brands = /** @type {{ key: string, name: string }[]} */ (useQuery('recalls.brands').result.value ?? []);
  const orgs = /** @type {{ key: string, name: string }[]} */ (useQuery('career.orgs').result.value ?? []);
  if (!things.length) {
    return (
      <Empty title={t('frame.recalls.thingsEmpty.title')} text={t('frame.recalls.thingsEmpty.text')}>
        <p class="fr-empty__actions"><button type="button" class="fr-btn fr-btn--primary" onClick={onAdd}><Icon name="plus" />{t('frame.recalls.add')}</button></p>
      </Empty>
    );
  }
  if (view === 'table') {
    /** @type {import('../EditTable.jsx').Column<Thing>[]} */
    const columns = [
      { id: 'name', label: t('frame.recalls.col.name'), type: 'text', get: (x) => x.name, required: true, maxLength: 200 },
      { id: 'brand', label: t('frame.recalls.col.brand'), type: 'text', get: (x) => x.brand, maxLength: 120 },
      { id: 'model', label: t('frame.recalls.col.model'), type: 'text', get: (x) => x.model, maxLength: 100 },
      { id: 'category', label: t('frame.recalls.col.category'), type: 'select', get: (x) => x.category,
        options: [['', t('frame.recalls.cat.none')], ...recalls.CATEGORIES.map((c) => /** @type {[string, string]} */ ([c, t(`frame.recalls.cat.${c}`)]))], show: (_, v) => (v ? t(`frame.recalls.cat.${v}`) : '') },
      { id: 'purchased', label: t('frame.recalls.col.purchased'), type: 'text', get: (x) => x.purchased, valid: (s) => /^\d{4}(-\d{2}(-\d{2})?)?$/.test(s), show: (_, v) => (typeof v === 'string' && v ? shortDate(v) : '') },
      { id: 'notes', label: t('frame.recalls.col.notes'), type: 'text', get: (x) => x.notes, maxLength: 2000 },
    ];
    return <EditTable label={t('frame.recalls.tab.belongings')} rows={things} rowKey={(x) => x.key} rowName={(x) => x.name} columns={columns}
      save={(x, p) => {
        const v = { name: x.name, category: x.category, brand: x.brand, model: x.model, purchased: x.purchased, warranty: x.warranty, notes: x.notes, .../** @type {any} */ (p) };
        return recalls.editBelonging(x.key, { ...v, category: v.category || null, brand: brandIn(v.brand, brands, orgs) }, Date.now());
      }} />;
  }
  return <ul class="fr-resume__list">{things.map((x) => <ThingRow key={x.key} x={x} />)}</ul>;
}

/** A typed brand, with whether it (and its organization) is there already. @param {string | null} name @param {{ key: string }[]} brands @param {{ key: string }[]} orgs */
function brandIn(name, brands, orgs) {
  const n = (name ?? '').trim();
  if (!n) return null;
  const k = recalls.brandKey(n);
  const orgKey = `org:${k.slice('brand:'.length)}`;
  return { name: n, exists: brands.some((b) => b.key === k), orgExists: orgs.some((o) => o.key === orgKey) };
}

/** @param {{ x: Thing }} props */
function ThingRow({ x }) {
  const [editing, setEditing] = useState(false);
  return (
    <li class="fr-resume__row">
      <div>
        <div class="fr-resume__name">{x.name}
          {x.open > 0 && <span class="fr-badge fr-recalls__badge fr-recalls__badge--bad">{t('frame.recalls.hasRecall', { n: x.open })}</span>}
          {x.open === 0 && !x.brand && <span class="fr-badge fr-recalls__badge">{t('frame.recalls.noBrand')}</span>}
        </div>
        <div class="fr-resume__meta">{thingMeta(x) || t('frame.recalls.noDetails')}</div>
      </div>
      <div class="fr-resume__actions">
        <button type="button" class="fr-btn fr-btn--quiet" onClick={() => setEditing(true)}><Icon name="edit" />{t('frame.recalls.change')}</button>
        <ConfirmButton icon="trash" class="fr-btn--quiet" label={t('frame.recalls.remove')} confirm={t('frame.recalls.removeConfirm')} onConfirm={() => {
          library.change([{ o: 'set', t: 'Belongings', k: x.key, v: { TrashedAt: Date.now() } }]);
          say(t('frame.recalls.removed', { name: x.name }), () => restoreRow('Belongings', x.key), t('frame.undo'));
        }} />
      </div>
      {editing && <ThingForm open thing={x} onClose={() => setEditing(false)} />}
    </li>
  );
}

/** Add or change something you own. @param {{ open: boolean, thing: Thing | null, onClose: () => void }} props */
function ThingForm({ open, thing, onClose }) {
  const brands = /** @type {{ key: string, name: string }[]} */ (useQuery('recalls.brands').result.value ?? []);
  const orgs = /** @type {{ key: string, name: string }[]} */ (useQuery('career.orgs').result.value ?? []);
  const [name, setName] = useState(thing?.name ?? '');
  const [brand, setBrand] = useState(thing?.brand ?? '');
  const [model, setModel] = useState(thing?.model ?? '');
  const [category, setCategory] = useState(thing?.category ?? '');
  const [purchased, setPurchased] = useState(thing?.purchased ?? '');
  const [notes, setNotes] = useState(thing?.notes ?? '');
  const reset = () => { setName(''); setBrand(''); setModel(''); setCategory(''); setPurchased(''); setNotes(''); };
  const datePattern = /^\d{4}(-\d{2}(-\d{2})?)?$/;
  const ok = name.trim().length > 0 && (!purchased || datePattern.test(purchased));
  const save = () => {
    if (!ok) return;
    const v = { name, brand: brandIn(brand, brands, orgs), model, category: category || null, purchased: purchased || null, warranty: thing?.warranty ?? null, notes };
    if (thing) library.change(recalls.editBelonging(thing.key, v, Date.now()));
    else library.change(recalls.addBelonging(v, Date.now()).changes);
    say(t(thing ? 'frame.recalls.saved' : 'frame.recalls.added', { name: name.trim() }));
    onClose();
  };
  return (
    <FormSheet open={open} onClose={onClose} id={thing ? `fr-thing-${thing.key}` : 'fr-thingform'} title={thing ? t('frame.recalls.changeTitle', { name: thing.name }) : t('frame.recalls.addTitle')}
      onSubmit={save} onClear={reset} submit={t(thing ? 'frame.recalls.save' : 'frame.recalls.addIt')} canSubmit={ok}>
      <Field label={t('frame.recalls.name')} wide><input class="fr-input" type="text" value={name} maxLength={200} required autoComplete="off" placeholder={t('frame.recalls.namePlaceholder')} onInput={(e) => setName(val(e))} /></Field>
      <Field label={t('frame.recalls.brand')} hint={t('frame.recalls.brandHelp')}>
        <input class="fr-input" type="text" value={brand} maxLength={120} autoComplete="off" list="fr-recalls-brands" onInput={(e) => setBrand(val(e))} />
        <datalist id="fr-recalls-brands">{brands.map((b) => <option key={b.key} value={b.name} />)}</datalist>
      </Field>
      <Field label={t('frame.recalls.model')} hint={t('frame.recalls.modelHelp')}><input class="fr-input" type="text" value={model} maxLength={100} autoComplete="off" onInput={(e) => setModel(val(e))} /></Field>
      <Field label={t('frame.recalls.category')}>
        <select class="fr-select" value={category} onChange={(e) => setCategory(val(e))}>
          <option value="">{t('frame.recalls.cat.none')}</option>
          {recalls.CATEGORIES.map((c) => <option key={c} value={c}>{t(`frame.recalls.cat.${c}`)}</option>)}
        </select>
      </Field>
      <Field label={t('frame.recalls.purchased')} hint={t('frame.recalls.purchasedHelp')}>
        <input class="fr-input" type="text" value={purchased} maxLength={10} autoComplete="off" placeholder="2025-11" aria-invalid={purchased && !datePattern.test(purchased) ? true : undefined} onInput={(e) => setPurchased(val(e))} />
      </Field>
      <Field label={t('frame.recalls.notes')} wide><input class="fr-input" type="text" value={notes} maxLength={2000} autoComplete="off" onInput={(e) => setNotes(val(e))} /></Field>
      <p class="fr-hint fr-recalls__formnote"><Icon name="lock" />{t('frame.recalls.noSerial')}</p>
    </FormSheet>
  );
}
