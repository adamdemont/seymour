// Home > Belongings' own code (expert pass, December 19): an insurance claim list by room (values,
// serial numbers, what's missing a photo or receipt, as a CSV to send the insurer) and what to do with
// things you don't use (give, sell, donate for a receipt, or recycle). December 20: add a thing by
// photographing its barcode (read on the device; the product from the free Open Facts databases).

import { useState } from 'preact/hooks';
import { t } from '@core/catalog.js';
import { library } from '../../library.js';
import { addRecord } from '@db/v2/records.js';
import { barcodeOf, checks, findProduct, productName, readBarcode } from '../../barcode.js';
import { download } from '../../reading.js';
import { say } from '../../toast.jsx';
import { Icon } from '../../Icon.jsx';
import { useWords } from '../../words.js';
import { Facts, Links, Nothing, Steps, help, usd } from '../Tools.jsx';

/** @typedef {import('../Tools.jsx').ToolProps} ToolProps */

const csvCell = (/** @type {unknown} */ x) => { const s = x == null ? '' : String(x); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };
const worth = (/** @type {any} */ b) => Number(b.EstimatedValue) || Number(b.PurchasePrice) || 0;

/** @param {ToolProps} p */
function ClaimList({ all }) {
  useWords('belongings');
  const items = all.items ?? [];
  if (!items.length) return <Nothing text={t('frame.belongings.claimFirst')} />;
  /** @type {Map<string, any[]>} */ const rooms = new Map();
  for (const b of items) { const r = b.RoomIDName || t('frame.belongings.noRoom'); rooms.set(r, [...(rooms.get(r) ?? []), b]); }
  const total = items.reduce((s, b) => s + worth(b), 0);
  const noPhoto = items.filter((b) => !b.PhotoURL).length;
  const noReceipt = items.filter((b) => worth(b) >= 500 && !b.ReceiptURL).length;
  const csv = () => {
    const head = ['Room', 'Item', 'Category', 'Brand', 'Serial number', 'Purchase date', 'Purchase price', 'Estimated value', 'Photo', 'Receipt'];
    const rows = [...rooms].flatMap(([room, list]) => list.map((b) => [room, b.Name, b.Category, b.BrandIDName, b.SerialNumber, b.PurchaseDate, b.PurchasePrice, b.EstimatedValue, b.PhotoURL, b.ReceiptURL]));
    download('belongings-claim-list.csv', [head, ...rows].map((r) => r.map(csvCell).join(',')).join('\r\n'), 'text/csv');
  };
  return (
    <>
      <Facts rows={[
        [t('frame.belongings.total'), usd(total)],
        ...[...rooms].map(([room, list]) => /** @type {[string, string]} */ ([room, usd(list.reduce((s, b) => s + worth(b), 0))])),
        noPhoto ? [t('frame.belongings.noPhoto'), String(noPhoto), 'bad'] : null,
        noReceipt ? [t('frame.belongings.noReceipt'), String(noReceipt), 'bad'] : null,
      ]} />
      <p class="fr-hint">{t('frame.belongings.claimHow')}</p>
      <p class="fr-toolletter__actions"><button type="button" class="fr-btn fr-btn--primary" onClick={csv}><Icon name="download" />{t('frame.belongings.csv')}</button></p>
    </>
  );
}

/** @param {ToolProps} p */
function SellGive({ all }) {
  useWords('belongings');
  const items = all.items ?? [];
  return (
    <>
      {items.length > 0 && <p class="fr-hint">{t('frame.belongings.sgCount', { n: items.length })}</p>}
      <Steps id="belongings.sellgive" items={['pick', 'give', 'sell', 'donate', 'recycle', 'remove'].map((id) => ({ id, text: t(`frame.belongings.sg.${id}`) }))} />
      <Links items={[help('buy_nothing'), help('textile_recycling'), help('cpsc_p')]} />
    </>
  );
}


const KINDS = ['Furniture', 'Electronics', 'Appliance', 'Jewelry', 'Clothing', 'Kitchenware', 'Tools', 'Art', 'Sports', 'Other'];
/** The words for a lookup that went wrong. @param {string} why */
const trouble = (why) => t(`frame.belongings.bc.${why}`);

// Add by barcode: photograph it (or type its number), Seymour finds the product, you say the rest.
/** @param {ToolProps} p */
function Scan({ close }) {
  useWords('belongings');
  const [number, setNumber] = useState('');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const [found, setFound] = useState(/** @type {import('../../barcode.js').Product | null} */ (null));
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [kind, setKind] = useState('');
  const [bought, setBought] = useState('');
  const [paid, setPaid] = useState('');
  const look = async (/** @type {string} */ digits) => {
    setNumber(digits); setFound(null); setProblem('');
    if (!checks(digits)) { setCode(''); setProblem(trouble('badNumber')); return; }
    setCode(digits);
    try {
      const p = await findProduct(digits);
      setFound(p);
      if (p) setName(productName(p));
      else setProblem(trouble('notFound'));
    } catch {
      setProblem(trouble('offline'));
    }
  };
  const photo = async (/** @type {File | undefined} */ f) => {
    if (!f) return;
    setBusy(true); setProblem('');
    try {
      const digits = await readBarcode(f);
      if (digits) await look(digits);
      else setProblem(trouble('unread'));
    } catch {
      setProblem(trouble('unread'));
    } finally {
      setBusy(false);
    }
  };
  const typed = async () => {
    const digits = barcodeOf(number);
    if (!digits) { setProblem(trouble('badNumber')); return; }
    setBusy(true);
    try { await look(digits); } finally { setBusy(false); }
  };
  const save = async () => {
    const price = Number(paid.replace(/[$,\s]/g, ''));
    const made = addRecord('Belongings', {
      Name: name.trim(), Category: kind || null, PurchaseDate: bought || null,
      PurchasePrice: paid && Number.isFinite(price) && price >= 0 ? price : null,
      Notes: code ? t('frame.belongings.bc.note', { code }) : null,
    }, Date.now());
    await library.change(made.changes);
    say(t('frame.belongings.bc.saved', { name: name.trim() }));
    close();
  };
  const ready = Boolean(code) && !busy;
  return (
    <div class="fr-toolform">
      <div class="fr-toolbtns">
        <label class="fr-btn fr-btn--primary fr-file"><Icon name="camera" />{t('frame.belongings.bc.camera')}
          <input type="file" accept="image/*" capture="environment" class="sy-visually-hidden" onChange={(e) => { const i = /** @type {HTMLInputElement} */ (e.currentTarget); photo(i.files?.[0]); i.value = ''; }} />
        </label>
      </div>
      <div class="fr-formfield">
        <label class="fr-label" for="fr-bc-number">{t('frame.belongings.bc.number')}</label>
        <div class="fr-toolbtns">
          <input id="fr-bc-number" class="fr-input" inputMode="numeric" autoComplete="off" maxLength={20} value={number}
            onInput={(e) => setNumber(/** @type {HTMLInputElement} */ (e.currentTarget).value)}
            onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); typed(); } }} />
          <button type="button" class="fr-btn" disabled={busy || !number.trim()} onClick={typed}><Icon name="search" />{t('frame.belongings.bc.look')}</button>
        </div>
      </div>
      {busy && <p class="fr-hint" role="status">{t('frame.belongings.bc.looking')}</p>}
      {problem && <p class="fr-toolwarn" role="alert">{problem}</p>}
      {found && (
        <>
          <Facts rows={[
            [t('frame.belongings.bc.product'), found.name],
            found.brand ? [t('frame.belongings.bc.brand'), found.brand] : null,
            found.quantity ? [t('frame.belongings.bc.size'), found.quantity] : null,
            [t('frame.belongings.bc.barcode'), found.code],
          ]} />
          <p class="fr-hint"><a href={found.page} target="_blank" rel="noopener noreferrer">{t('frame.belongings.bc.from', { source: found.source })}</a></p>
        </>
      )}
      {ready && (
        <>
          <div class="fr-formfield">
            <label class="fr-label" for="fr-bc-name">{t('frame.belongings.f.Name')}</label>
            <input id="fr-bc-name" class="fr-input" maxLength={200} value={name} onInput={(e) => setName(/** @type {HTMLInputElement} */ (e.currentTarget).value)} />
          </div>
          <div class="fr-toolgrid">
            <div class="fr-formfield">
              <label class="fr-label" for="fr-bc-kind">{t('frame.belongings.f.Category')}</label>
              <select id="fr-bc-kind" class="fr-input" value={kind} onChange={(e) => setKind(/** @type {HTMLSelectElement} */ (e.currentTarget).value)}>
                <option value="">{t('frame.belongings.bc.anyKind')}</option>
                {KINDS.map((k) => <option key={k} value={k}>{t(`frame.belongings.o.Category.${k}`)}</option>)}
              </select>
            </div>
            <div class="fr-formfield">
              <label class="fr-label" for="fr-bc-bought">{t('frame.belongings.f.PurchaseDate')}</label>
              <input id="fr-bc-bought" class="fr-input" type="date" value={bought} onInput={(e) => setBought(/** @type {HTMLInputElement} */ (e.currentTarget).value)} />
            </div>
            <div class="fr-formfield">
              <label class="fr-label" for="fr-bc-paid">{t('frame.belongings.f.PurchasePrice')}</label>
              <input id="fr-bc-paid" class="fr-input" inputMode="decimal" maxLength={12} value={paid} onInput={(e) => setPaid(/** @type {HTMLInputElement} */ (e.currentTarget).value)} />
            </div>
          </div>
          <p class="fr-toolletter__actions">
            <button type="button" class="fr-btn fr-btn--primary" disabled={!name.trim()} onClick={save}><Icon name="save" />{t('frame.belongings.bc.save')}</button>
          </p>
        </>
      )}
      <p class="fr-hint">{t('frame.belongings.bc.how')}</p>
    </div>
  );
}

/** @type {import('../modules.js').OwnCode} */
export default {
  tools: {
    scan: { Sheet: Scan, icon: 'barcode', uses: ['open_food_facts', 'open_beauty_facts', 'open_products_facts'] },
    'claim-list': { Sheet: ClaimList, icon: 'shield', uses: [] },
    'sell-give': { Sheet: SellGive, icon: 'gift', uses: [] },
  },
};
