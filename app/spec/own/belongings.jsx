// Home > Belongings' own code (expert pass, December 19): an insurance claim list by room (values,
// serial numbers, what's missing a photo or receipt, as a CSV to send the insurer) and what to do with
// things you don't use (give, sell, donate for a receipt, or recycle).

import { t } from '@core/catalog.js';
import { download } from '../../reading.js';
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

/** @type {import('../modules.js').OwnCode} */
export default {
  tools: {
    'claim-list': { Sheet: ClaimList, icon: 'shield', uses: [] },
    'sell-give': { Sheet: SellGive, icon: 'gift', uses: [] },
  },
};
