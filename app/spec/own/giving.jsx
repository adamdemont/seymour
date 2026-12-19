// Finances > Giving's own code (expert pass, December 19): checking a charity before you give, and
// this year's giving by charity with the gifts of $250 or more that still need a written receipt.

import { useState } from 'preact/hooks';
import { t } from '@core/catalog.js';
import { useWords } from '../../words.js';
import { download } from '../../reading.js';
import { Icon } from '../../Icon.jsx';
import { Facts, Links, Nothing, Steps, help, usd } from '../Tools.jsx';

/** @typedef {import('../Tools.jsx').ToolProps} ToolProps */

/** @param {ToolProps} p */
function Check({ all }) {
  useWords('giving');
  const known = (all.charities ?? []).map((r) => String(r.Name ?? ''));
  const [name, setName] = useState('');
  // A name close to one you already give to (a letter or two off) is how look-alike charities work.
  const close = name.trim().length > 3 ? known.filter((k) => k.toLowerCase() !== name.trim().toLowerCase() && near(k.toLowerCase(), name.trim().toLowerCase())) : [];
  return (
    <>
      <div class="fr-formfield">
        <label class="fr-label" for="fr-give-name">{t('frame.giving.name')}</label>
        <input id="fr-give-name" class="fr-input" list="fr-give-known" value={name} onInput={(e) => setName(/** @type {HTMLInputElement} */ (e.currentTarget).value)} />
        <datalist id="fr-give-known">{known.map((k) => <option key={k} value={k} />)}</datalist>
      </div>
      {close.length > 0 && <p class="fr-hint fr-toolfacts__bad" role="status">{t('frame.giving.lookAlike', { names: close.join(', ') })}</p>}
      <Steps id="giving.check" items={[
        { id: 'irs', text: t('frame.giving.c.irs'), href: help('irs_teos').href, link: help('irs_teos').text },
        { id: 'ein', text: t('frame.giving.c.ein') },
        { id: '990', text: t('frame.giving.c.990') },
        { id: 'site', text: t('frame.giving.c.site') },
        { id: 'pay', text: t('frame.giving.c.pay') },
        { id: 'pressure', text: t('frame.giving.c.pressure') },
      ]} />
      <Links items={[help('ftc_charity_scams')]} />
    </>
  );
}

/** How many single-letter changes turn one name into another, up to two. @param {string} a @param {string} b */
function near(a, b) {
  if (Math.abs(a.length - b.length) > 2) return false;
  const d = Array.from({ length: a.length + 1 }, (_, i) => [i, ...Array(b.length).fill(0)]);
  for (let j = 1; j <= b.length; j++) d[0][j] = j;
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
  return d[a.length][b.length] <= 2;
}

/** @param {ToolProps} p */
function Year({ all }) {
  useWords('giving');
  const years = [...new Set((all.donations ?? []).map((r) => String(r.DonationDate ?? '').slice(0, 4)).filter(Boolean))].sort().reverse();
  const [year, setYear] = useState(years[0] ?? String(new Date().getFullYear()));
  const gifts = (all.donations ?? []).filter((r) => String(r.DonationDate ?? '').startsWith(year));
  if (!gifts.length && !years.length) return <Nothing text={t('frame.giving.addGifts')} />;
  /** @type {Map<string, number>} */ const by = new Map();
  for (const g of gifts) by.set(g.DonorOrganizationIDName ?? '—', (by.get(g.DonorOrganizationIDName ?? '—') ?? 0) + (Number(g.Amount) || 0));
  const total = gifts.reduce((s, g) => s + (Number(g.Amount) || 0), 0);
  const deductible = gifts.filter((g) => g.IsTaxDeductible).reduce((s, g) => s + (Number(g.Amount) || 0), 0);
  const noReceipt = gifts.filter((g) => (Number(g.Amount) || 0) >= 250 && !g.ReceiptURL && !g.ReceiptSentAt);
  const csv = () => {
    const q = (/** @type {unknown} */ v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const rows = [['Date', 'Charity', 'Amount', 'Method', 'Deductible', 'Receipt'].join(','), ...gifts.map((g) => [g.DonationDate, g.DonorOrganizationIDName, g.Amount, g.Method, g.IsTaxDeductible ? 'Yes' : 'No', g.ReceiptURL ? 'Yes' : 'No'].map(q).join(','))];
    download(`giving-${year}.csv`, rows.join('\n'), 'text/csv');
  };
  return (
    <>
      {years.length > 1 && (
        <div class="fr-formfield">
          <label class="fr-label" for="fr-give-year">{t('frame.giving.year')}</label>
          <select id="fr-give-year" class="fr-input" value={year} onChange={(e) => setYear(/** @type {HTMLSelectElement} */ (e.currentTarget).value)}>
            {years.map((y) => <option key={y} value={y}>{y}</option>)}
          </select>
        </div>
      )}
      <Facts heading={t('frame.giving.byCharity', { year })} rows={[...by].sort((a, b) => b[1] - a[1]).map(([k, v]) => /** @type {const} */ ([k, usd(v)]))} />
      <Facts rows={[
        [t('frame.giving.total'), usd(total)],
        [t('frame.giving.deductible'), usd(deductible)],
        noReceipt.length > 0 && [t('frame.giving.missing'), String(noReceipt.length), 'bad'],
      ]} />
      {noReceipt.length > 0 && <ul class="fr-toollinks__list">{noReceipt.map((g) => <li key={g.key}>{g.DonationDate}: {g.DonorOrganizationIDName} {usd(Number(g.Amount))}</li>)}</ul>}
      <p class="fr-hint">{t('frame.giving.yearHint')}</p>
      <p class="fr-toolletter__actions"><button type="button" class="fr-btn" onClick={csv}><Icon name="download" />{t('frame.giving.csv')}</button></p>
    </>
  );
}

/** @type {import('../modules.js').OwnCode} */
export default {
  tools: {
    check: { Sheet: Check, icon: 'shield-check', uses: ['irs_eo', 'propublica_np'] },
    year: { Sheet: Year, icon: 'receipt', uses: [] },
  },
};
