// Business > Products' own code (expert pass, December 19): true profit by month after marketplace fees
// and shipping, and whether you collect sales tax yourself (marketplace facilitator laws).

import { t } from '@core/catalog.js';
import { useWords } from '../../words.js';
import { Facts, Nothing, Links, help, usd } from '../Tools.jsx';

/** @typedef {import('../Tools.jsx').ToolProps} ToolProps */

/** A sale's money: what came in, what went out, what's left. @param {any} r */
const money = (r) => {
  const inn = (Number(r.SalePrice) || 0) + (Number(r.ShippingCharged) || 0);
  const out = (Number(r.MarketplaceFees) || 0) + (Number(r.ShippingCost) || 0);
  return { inn, out, net: inn - out };
};

/** @param {ToolProps} p */
function Profit({ all }) {
  useWords('inventory');
  const sales = all.sales ?? [];
  if (!sales.length) return <Nothing text={t('frame.inventory.noSales')} />;
  /** @type {Map<string, { n: number, inn: number, out: number }>} */ const by = new Map();
  for (const r of sales) {
    const m = String(r.SaleDate ?? '').slice(0, 7);
    const x = by.get(m) ?? { n: 0, inn: 0, out: 0 };
    const v = money(r);
    by.set(m, { n: x.n + 1, inn: x.inn + v.inn, out: x.out + v.out });
  }
  const tot = sales.map(money).reduce((a, v) => ({ inn: a.inn + v.inn, out: a.out + v.out }), { inn: 0, out: 0 });
  const feeShare = tot.inn > 0 ? Math.round((tot.out / tot.inn) * 1000) / 10 : 0;
  return (
    <>
      <Facts heading={t('frame.inventory.allSales', { n: sales.length })} rows={[
        [t('frame.inventory.cameIn'), usd(tot.inn)],
        [t('frame.inventory.feesShipping'), usd(tot.out)],
        [t('frame.inventory.feeShare'), `${feeShare}%`],
        [t('frame.inventory.kept'), usd(tot.inn - tot.out), tot.inn - tot.out < 0 ? 'bad' : 'good'],
      ]} />
      <Facts heading={t('frame.inventory.byMonth')} rows={[...by].sort((a, b) => b[0].localeCompare(a[0])).slice(0, 12).map(([m, x]) => /** @type {const} */ ([t('frame.inventory.month', { month: m, n: x.n }), usd(x.inn - x.out)]))} />
      <p class="fr-hint">{t('frame.inventory.costHint')}</p>
    </>
  );
}

/** The sheet takes nothing from the module: the rules are the same for everyone. */
function SalesTax() {
  useWords('inventory');
  return (
    <>
      <Facts rows={[
        [t('frame.inventory.tax.marketplace'), t('frame.inventory.tax.marketplaceYes')],
        [t('frame.inventory.tax.own'), t('frame.inventory.tax.ownYes')],
        [t('frame.inventory.tax.none'), t('frame.inventory.tax.noneStates')],
      ]} />
      <p class="fr-hint">{t('frame.inventory.tax.hint')}</p>
      <Links items={[help('state_sales_tax'), help('sba_sbdc')]} />
    </>
  );
}

/** @type {import('../modules.js').OwnCode} */
export default {
  tools: {
    profit: { Sheet: Profit, icon: 'trend', uses: [] },
    'sales-tax': { Sheet: SalesTax, icon: 'receipt', uses: [] },
  },
};
