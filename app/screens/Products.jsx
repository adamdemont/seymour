// Products (December 11; docs/modules/products.md): a section you turn on. Paste a product
// page's link and Seymour reads the price the store publishes for search engines, then
// checks it up to four times a day while Seymour is open (app/products.js): the price now,
// the lowest seen, a small chart of every price, in stock or not, and "tell me under" a
// price you pick. Never Amazon, never affiliate links. Synced table Products.

import { useEffect, useRef, useState } from 'preact/hooks';
import { t, getFormatLocale } from '@core/catalog.js';
import * as store from '@db/v2/store-more.js';
import { library, useQuery } from '../library.js';
import { ScreenHead, Empty, ConfirmButton } from '../ui.jsx';
import { say } from '../toast.jsx';
import { Icon } from '../Icon.jsx';
import { useWords } from '../words.js';
import { permission, allow } from '../notify.js';
import { money, storeOf, priceNumber } from '../product-price.js';
import { readProduct, checkProduct, pricesOf } from '../products.js';
import { startAdd, takeStart } from '../start-add.js';
import { route, href, navigate } from '../router.js';
import { today, daysBetween } from '@db/v2/records.js';
import '../jobs.css';

/** @typedef {import('../products.js').ProductRow} ProductRow */
const val = (/** @type {Event} */ e) => /** @type {HTMLInputElement} */ (e.currentTarget).value;
const dayOf = (/** @type {number | null} */ at) => (at ? new Intl.DateTimeFormat(getFormatLocale(), { month: 'short', day: 'numeric' }).format(new Date(at)) : '');

export function ProductsScreen() {
  const ready = useWords('products');
  const all = /** @type {ProductRow[] | null} */ (useQuery('products.list').result.value ?? null);
  const [adding, setAdding] = useState(false);
  const [perm, setPerm] = useState(permission());
  const [typed, setTyped] = useState('');
  // Follow anything (app/start-add.js): a product page's link typed in Add.
  const asked = startAdd.value;
  useEffect(() => {
    if (all === null || !ready || asked?.module !== 'products') return;
    const s = takeStart('products');
    if (s) { setTyped(String(s.values.link ?? '')); setAdding(true); }
  }, [all === null, ready, asked]);
  if (!ready || all === null) return <div class="fr-screen fr-jobs" />;
  const tab = route.value.params.tab;
  if (tab === 'wishlist' || tab === 'purchases') {
    return (
      <div class="fr-screen fr-jobs fr-products">
        <ScreenHead title={t('frame.section.products')} sub={t(`frame.products.${tab}.sub`)} add={{ label: t('frame.products.add'), onClick: () => { setAdding(true); navigate('/products'); } }} />
        {tab === 'wishlist' ? <Wishlist watched={all} onWatch={(link) => { setTyped(link); setAdding(true); navigate('/products'); }} /> : <Purchases products={all} />}
      </div>
    );
  }
  const rows = all.filter((p) => !p.status || p.status === 'Watching');
  const targets = rows.some((p) => p.target != null);
  return (
    <div class="fr-screen fr-jobs fr-products">
      <ScreenHead title={t('frame.section.products')} sub={t('frame.products.sub')}
        add={{ label: t('frame.products.add'), expanded: adding || !rows.length, onClick: () => { if (rows.length) setAdding(!adding); else /** @type {HTMLInputElement | null} */ (document.querySelector('.fr-products input'))?.focus(); } }} />
      {(adding || !rows.length) && (
        <>
          {!rows.length && <Empty title={t('frame.products.empty.title')} text={t('frame.products.empty.text')} />}
          <AddProduct key={typed} start={typed} onDone={() => setAdding(false)} onCancel={rows.length ? () => setAdding(false) : undefined} />
        </>
      )}
      {targets && perm === 'default' && (
        <div class="fr-setcard fr-toolbar">
          <span>{t('frame.products.allowText')}</span>
          <button type="button" class="fr-btn fr-btn--primary" onClick={async () => setPerm(await allow())}>{t('frame.products.allow')}</button>
        </div>
      )}
      <ul class="fr-jobs__list">
        {rows.map((p) => <ProductCard key={p.key} p={p} />)}
      </ul>
      {rows.length > 0 && <p class="fr-hint">{t('frame.products.how')}</p>}
    </div>
  );
}

/** Adding one: its link, read now, shown, then kept with an optional target. @param {{ onDone: () => void, onCancel?: () => void, start?: string }} props */
function AddProduct({ onDone, onCancel, start = '' }) {
  const [link, setLink] = useState(start);
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const input = useRef(/** @type {HTMLInputElement | null} */ (null));
  useEffect(() => { if (onCancel || start) input.current?.focus(); }, []);
  const add = async (/** @type {Event} */ e) => {
    e.preventDefault();
    let url = link.trim();
    if (!/^https?:\/\//i.test(url)) url = `https://${url}`;
    try { url = new URL(url).href; } catch { setNote(t('frame.products.problem.unreachable')); return; }
    setBusy(true); setNote('');
    const found = await readProduct(url);
    setBusy(false);
    if ('problem' in found) { setNote(t(`frame.products.problem.${found.problem}`)); return; }
    library.change(store.addProduct({ url: found.url, title: found.title, store: storeOf(found.url), image: found.image, price: found.price, currency: found.currency, inStock: found.inStock, now: Date.now() }).changes);
    say(t('frame.products.added', { title: found.title, price: money(found.price, found.currency, getFormatLocale()) }));
    setLink('');
    onDone();
  };
  return (
    <form class="fr-setcard fr-jobs__follow" onSubmit={add} aria-labelledby="products-add">
      <h2 class="fr-setcard__title" id="products-add">{t('frame.products.addTitle')}</h2>
      <p class="fr-setrow__help" id="products-add-help">{t('frame.products.addHelp')}</p>
      <div class="fr-toolbar">
        <label class="sy-visually-hidden" for="products-link">{t('frame.products.linkLabel')}</label>
        <input id="products-link" ref={input} class="fr-input fr-jobs__link" type="url" inputMode="url" autoComplete="off" value={link} placeholder="https://" aria-describedby="products-add-help"
          onInput={(e) => setLink(val(e))} />
        <button type="submit" class="fr-btn fr-btn--primary" disabled={busy || !link.trim()}>{t(busy ? 'frame.products.reading' : 'frame.products.addGo')}</button>
        {onCancel && <button type="button" class="fr-btn fr-btn--quiet" onClick={onCancel}>{t('frame.products.cancel')}</button>}
      </div>
      {note && <p class="fr-wx__note" role="status">{note}</p>}
    </form>
  );
}

/** Every price as a small line, lowest at the bottom. @param {{ history: { at: number, price: number }[], label: string }} props */
function Chart({ history, label }) {
  if (history.length < 2) return null;
  const w = 160; const h = 40;
  const prices = history.map((x) => x.price);
  const lo = Math.min(...prices); const hi = Math.max(...prices);
  const t0 = history[0].at; const span = Math.max(1, history[history.length - 1].at - t0);
  const pts = history.map((x) => `${((x.at - t0) / span * (w - 4) + 2).toFixed(1)},${(hi === lo ? h / 2 : h - 3 - (x.price - lo) / (hi - lo) * (h - 6)).toFixed(1)}`).join(' ');
  return <svg class="fr-products__chart" viewBox={`0 0 ${w} ${h}`} width={w} height={h} role="img" aria-label={label}><polyline points={pts} fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" /></svg>;
}

/** One product: picture, name, store, price now, lowest, chart, stock, target, check now, remove. @param {{ p: ProductRow }} props */
function ProductCard({ p }) {
  const locale = getFormatLocale();
  const [target, setTarget] = useState(p.target != null ? String(p.target) : '');
  const [busy, setBusy] = useState(false);
  // A target changed on another device shows here too.
  useEffect(() => { setTarget(p.target != null ? String(p.target) : ''); }, [p.target]);
  const history = pricesOf(p);
  const first = history[0]?.price ?? p.price;
  const m = (/** @type {number} */ n) => money(n, p.currency, locale);
  const change = p.price != null && first != null && first > 0 ? Math.round((p.price - first) / first * 100) : 0;
  const under = p.target != null && p.price != null && p.price <= p.target;
  const saveTarget = (/** @type {Event} */ e) => {
    e.preventDefault();
    const n = target.trim() ? priceNumber(target) : null;
    library.change(store.productTarget(p.key, n));
    say(n == null ? t('frame.products.targetOff') : t('frame.products.targetSet', { price: m(n) }));
  };
  return (
    <li class={`fr-setcard fr-products__item ${under ? 'is-under' : ''}`}>
      <div class="fr-jobs__job">
        {p.image ? <img class="fr-products__img" src={p.image} alt="" width={72} height={72} loading="lazy" referrerPolicy="no-referrer" /> : null}
        <div class="fr-jobs__main">
          <h3 class="fr-jobs__title"><a href={p.url} target="_blank" rel="noopener noreferrer" referrerPolicy="no-referrer">{p.title}</a></h3>
          <p class="fr-setrow__help">{[p.store, p.inStock === 1 ? t('frame.products.inStock') : p.inStock === 0 ? t('frame.products.outOfStock') : null].filter(Boolean).join(' · ')}</p>
          <p class="fr-products__price">
            {p.price != null ? <strong>{m(p.price)}</strong> : null}
            {change ? <span class={`fr-chip fr-chip--static ${change < 0 ? 'is-down' : 'is-up'}`}>{t(change < 0 ? 'frame.products.down' : 'frame.products.up', { n: Math.abs(change) })}</span> : null}
            {under ? <span class="fr-chip fr-chip--static is-down">{t('frame.products.underTarget')}</span> : null}
          </p>
          <p class="fr-hint">
            {p.lowest != null ? t('frame.products.lowest', { price: m(p.lowest), day: dayOf(p.lowestAt) }) : ''}
            {p.checkedAt ? ` · ${t('frame.products.checked', { day: dayOf(p.checkedAt) })}` : ''}
          </p>
          {p.problem ? <p class="fr-wx__note">{t(`frame.products.problem.${['refused', 'unreachable', 'no-price'].includes(p.problem) ? p.problem : 'unreachable'}`)}</p> : null}
        </div>
        <Chart history={history} label={t('frame.products.chart', { n: history.length, low: p.lowest != null ? m(p.lowest) : '', high: m(Math.max(...history.map((x) => x.price), p.price ?? 0)) })} />
      </div>
      <form class="fr-toolbar fr-products__target" onSubmit={saveTarget}>
        <label class="fr-jobs__field">
          <span class="fr-jobs__label">{t('frame.products.target')}</span>
          <input class="fr-input" inputMode="decimal" value={target} placeholder={p.price != null ? m(Math.floor(p.price * 0.9)) : ''} onInput={(e) => setTarget(val(e))} />
        </label>
        <button type="submit" class="fr-btn">{t('frame.products.save')}</button>
        <button type="button" class="fr-btn" disabled={busy} onClick={async () => { setBusy(true); const r = await checkProduct(p).catch(() => ({ problem: 'unreachable' })); setBusy(false); say('problem' in r ? t(`frame.products.problem.${r.problem}`) : t('frame.products.checkedNow', { price: money(r.price, r.currency, locale) })); }}>
          {t(busy ? 'frame.products.reading' : 'frame.products.checkNow')}
        </button>
        <button type="button" class="fr-btn" onClick={async () => {
          await library.change(store.boughtProduct(p, today(), Date.now()));
          say(t('frame.products.boughtSaid', { title: p.title }), () => library.change(store.unboughtProduct(p.key, Date.now())), t('frame.products.undo'));
        }}><Icon name="done" />{t('frame.products.bought')}</button>
        <ConfirmButton label={t('frame.products.remove')} confirm={t('frame.products.removeConfirm', { title: p.title })}
          onConfirm={() => { library.change(store.removeProduct(p.key)); say(t('frame.products.removed', { title: p.title })); }} />
      </form>
    </li>
  );
}

/** The first https link in some words, if any. @param {unknown} x */
const linkIn = (x) => /https:\/\/[^\s\u003c\u003e"']+/.exec(String(x ?? ''))?.[0] ?? null;

/**
 * Wishlist (prototype Shopping, Wishlist): what's on your Wishlist lists and the gift ideas not
 * bought yet, each with Watch price, which opens Add with its link when Seymour knows it.
 * @param {{ watched: ProductRow[], onWatch: (link: string) => void }} props
 */
function Wishlist({ watched, onWatch }) {
  const rows = /** @type {any[] | null} */ (useQuery('products.wishlist').result.value ?? null);
  const locale = getFormatLocale();
  if (!rows) return null;
  if (!rows.length) {
    return (
      <Empty title={t('frame.products.wishlist.empty.title')} text={t('frame.products.wishlist.empty.text')}>
        <p class="fr-empty__actions">
          <a class="fr-btn fr-btn--primary" href={href('/lists')}><Icon name="checklist" />{t('frame.products.wishlist.toLists')}</a>
          <a class="fr-btn" href={href('/gifts')}><Icon name="gift" />{t('frame.products.wishlist.toGifts')}</a>
        </p>
      </Empty>
    );
  }
  const urls = new Set(watched.map((p) => p.url));
  return (
    <>
      <ul class="fr-resume__list fr-records__summary" aria-label={t('frame.hub.wishlist')}>
        {rows.map((w) => {
          const link = w.url ?? linkIn(w.notes) ?? linkIn(w.name);
          const isWatched = Boolean(link && urls.has(link));
          return (
            <li key={`${w.kind}:${w.key}`} class="fr-resume__row fr-recalls__card fr-records__card">
              <div class="fr-recalls__main">
                <div class="fr-resume__name fr-records__name">{w.name}{isWatched && <span class="fr-badge fr-recalls__badge fr-records__badge--ok">{t('frame.products.wishlist.watched')}</span>}</div>
                <div class="fr-resume__meta">{[
                  w.kind === 'gift' ? (w.person ? t('frame.products.wishlist.giftFor', { name: w.person }) : t('frame.products.wishlist.gift')) : t('frame.products.wishlist.onList', { list: w.list }),
                  w.price != null ? t('frame.products.wishlist.about', { price: money(w.price, 'USD', locale) }) : null,
                ].filter(Boolean).join(' · ')}</div>
                {!isWatched && (
                  <div class="fr-resume__actions">
                    <button type="button" class="fr-btn" onClick={() => onWatch(link ?? '')}><Icon name="eye" />{t('frame.products.wishlist.watch')}</button>
                  </div>
                )}
              </div>
            </li>
          );
        })}
      </ul>
      <p class="fr-hint">{t('frame.products.wishlist.note')}</p>
    </>
  );
}

/**
 * Purchases (prototype Shopping, Purchases): what you've bought, newest first: products you
 * marked Bought it, things you own with a purchase date or a warranty, and your devices; what
 * waiting for a lower price saved, and warranties ending soon.
 * @param {{ products: ProductRow[] }} props
 */
function Purchases({ products }) {
  const rows = /** @type {any[] | null} */ (useQuery('products.purchases').result.value ?? null);
  const locale = getFormatLocale();
  if (!rows) return null;
  if (!rows.length) return <Empty title={t('frame.products.purchases.empty.title')} text={t('frame.products.purchases.empty.text')} />;
  const now = today();
  const year = now.slice(0, 4);
  const fromProduct = new Map(products.map((p) => [store.boughtKey(p.key), p]));
  /** What waiting saved on a bought product: its first price seen less what it was bought at. @param {any} r */
  const saved = (r) => {
    const p = fromProduct.get(r.key);
    if (!p || r.price == null) return 0;
    const first = pricesOf(p)[0]?.price;
    return first != null && first > r.price ? Math.round((first - r.price) * 100) / 100 : 0;
  };
  const ending = (/** @type {any} */ r) => r.warranty && r.warranty >= now && 90 >= daysBetween(now, r.warranty);
  const savedYear = rows.filter((r) => String(r.purchased ?? '').startsWith(year)).reduce((s, r) => s + saved(r), 0);
  const day = (/** @type {string} */ d) => new Date(`${d.length === 4 ? `${d}-07-01` : d.length === 7 ? `${d}-15` : d}T12:00`).toLocaleDateString(locale, d.length === 4 ? { year: 'numeric' } : d.length === 7 ? { month: 'short', year: 'numeric' } : { month: 'short', day: 'numeric', year: 'numeric' });
  return (
    <>
      <dl class="fr-stats fr-records__stats">
        <div class="fr-stat"><dt>{t('frame.products.purchases.saved')}</dt><dd class="fr-num">{money(savedYear, 'USD', locale)}<span class="fr-records__note">{t('frame.products.purchases.thisYear', { year })}</span></dd></div>
        <div class="fr-stat"><dt>{t('frame.products.purchases.ending')}</dt><dd class="fr-num">{rows.filter(ending).length}<span class="fr-records__note">{t('frame.products.purchases.in90')}</span></dd></div>
      </dl>
      <ul class="fr-resume__list fr-records__summary" aria-label={t('frame.hub.purchases')}>
        {rows.map((r) => {
          const s = saved(r);
          const left = r.warranty ? daysBetween(now, r.warranty) : null;
          return (
            <li key={`${r.kind}:${r.key}`} class={`fr-resume__row fr-recalls__card fr-records__card ${ending(r) ? 'fr-records__card--warn' : ''}`}>
              <div class="fr-recalls__main">
                <div class="fr-resume__name fr-records__name">{r.name}
                  {s > 0 && <span class="fr-badge fr-recalls__badge fr-records__badge--ok">{t('frame.products.purchases.savedBadge', { amount: money(s, r.currency ?? 'USD', locale) })}</span>}
                  {ending(r) && <span class="fr-badge fr-recalls__badge fr-records__badge--warn">{t('frame.products.purchases.endsIn', { n: left ?? 0 })}</span>}
                </div>
                <div class="fr-resume__meta">{[
                  r.kind === 'device' ? t('frame.products.purchases.device') : fromProduct.has(r.key) ? t('frame.products.purchases.watched') : t('frame.products.purchases.thing'),
                  r.purchased ? t('frame.products.purchases.on', { date: day(r.purchased) }) : null,
                  r.price != null ? money(r.price, r.currency ?? 'USD', locale) : null, r.store,
                  r.warranty ? t(r.warranty >= now ? 'frame.products.purchases.warranty' : 'frame.products.purchases.warrantyEnded', { date: day(r.warranty) }) : null,
                ].filter(Boolean).join(' · ')}</div>
                <div class="fr-resume__actions">
                  <a class="fr-btn fr-btn--quiet" href={href(r.kind === 'device' ? '/devices' : '/recalls/belongings')}><Icon name="edit" />{t(r.kind === 'device' ? 'frame.products.purchases.inDevices' : 'frame.products.purchases.inRecalls')}</a>
                </div>
              </div>
            </li>
          );
        })}
      </ul>
      <p class="fr-hint">{t('frame.products.purchases.note')}</p>
    </>
  );
}
