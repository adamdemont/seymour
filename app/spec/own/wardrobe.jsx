// Home > Wardrobe's own code (expert pass, December 19): a give-away list of clothes not worn in a
// year (and ones never marked worn), with where to give, sell or recycle them.

import { t } from '@core/catalog.js';
import { useWords } from '../../words.js';
import { Facts, Links, Nothing, Steps, help, today } from '../Tools.jsx';

/** @typedef {import('../Tools.jsx').ToolProps} ToolProps */

/** @param {ToolProps} p */
function GiveAway({ all }) {
  useWords('wardrobe');
  const clothes = all.closet ?? [];
  if (!clothes.length) return <Nothing text={t('frame.wardrobe.gaFirst')} />;
  const d = new Date(`${today()}T12:00:00`);
  d.setFullYear(d.getFullYear() - 1);
  const yearAgo = d.toISOString().slice(0, 10);
  const old = clothes.filter((c) => yearAgo.localeCompare(String(c.LastWornDate ?? '9')) === 1);
  const never = clothes.filter((c) => !c.LastWornDate);
  const name = (/** @type {any} */ c) => [c.Name, c.Size && t('frame.wardrobe.size', { size: c.Size })].filter(Boolean).join(', ');
  return (
    <>
      {old.length > 0
        ? <Facts heading={t('frame.wardrobe.notWorn')} rows={old.map((c) => [name(c), String(c.LastWornDate)])} />
        : <p class="fr-hint">{t('frame.wardrobe.allWorn')}</p>}
      {never.length > 0 && <p class="fr-hint">{t('frame.wardrobe.never', { n: never.length })}</p>}
      <Steps id="wardrobe.giveaway" items={['try', 'fix', 'give', 'donate', 'recycle'].map((id) => ({ id, text: t(`frame.wardrobe.ga.${id}`) }))} />
      <Links items={[help('buy_nothing'), help('textile_recycling')]} />
    </>
  );
}

/** @type {import('../modules.js').OwnCode} */
export default {
  tools: {
    'give-away': { Sheet: GiveAway, icon: 'gift', uses: [] },
  },
};
