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
import { readProduct, checkProduct } from '../products.js';
import '../jobs.css';

/** @typedef {import('../products.js').ProductRow} ProductRow */
const json = (/** @type {string | null} */ s, /** @type {any} */ fallback) => { try { return s ? JSON.parse(s) : fallback; } catch { return fallback; } };
const val = (/** @type {Event} */ e) => /** @type {HTMLInputElement} */ (e.currentTarget).value;
const dayOf = (/** @type {number | null} */ at) => (at ? new Intl.DateTimeFormat(getFormatLocale(), { month: 'short', day: 'numeric' }).format(new Date(at)) : '');

export function ProductsScreen() {
  const ready = useWords('products');
  const rows = /** @type {ProductRow[] | null} */ (useQuery('products.list').result.value ?? null);
  const [adding, setAdding] = useState(false);
  const [perm, setPerm] = useState(permission());
  if (!ready || rows === null) return <div class="fr-screen fr-jobs" />;
  const targets = rows.some((p) => p.target != null);
  return (
    <div class="fr-screen fr-jobs fr-products">
      <ScreenHead title={t('frame.section.products')} sub={t('frame.products.sub')}
        actions={rows.length ? <button type="button" class="fr-btn" aria-expanded={adding} onClick={() => setAdding(!adding)}><Icon name="plus" />{t('frame.products.add')}</button> : undefined} />
      {(adding || !rows.length) && (
        <>
          {!rows.length && <Empty title={t('frame.products.empty.title')} text={t('frame.products.empty.text')} />}
          <AddProduct onDone={() => setAdding(false)} onCancel={rows.length ? () => setAdding(false) : undefined} />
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

/** Adding one: its link, read now, shown, then kept with an optional target. @param {{ onDone: () => void, onCancel?: () => void }} props */
function AddProduct({ onDone, onCancel }) {
  const [link, setLink] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const input = useRef(/** @type {HTMLInputElement | null} */ (null));
  useEffect(() => { if (onCancel) input.current?.focus(); }, []);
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
  const history = /** @type {{ at: number, price: number }[]} */ (json(p.history, []));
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
        <ConfirmButton label={t('frame.products.remove')} confirm={t('frame.products.removeConfirm', { title: p.title })}
          onConfirm={() => { library.change(store.removeProduct(p.key)); say(t('frame.products.removed', { title: p.title })); }} />
      </form>
    </li>
  );
}
