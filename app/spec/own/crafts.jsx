// Hobbies > Crafts' own code (expert pass, December 19): what a project cost to make (materials,
// your time and a share for tools and wear), with prices from a common maker's rule of thumb.

import { useState } from 'preact/hooks';
import { t } from '@core/catalog.js';
import { useWords } from '../../words.js';
import { Facts, usd } from '../Tools.jsx';
import { makerPrice } from '../tool-math.js';

/** @typedef {import('../Tools.jsx').ToolProps} ToolProps */

/** @param {ToolProps} p */
function Cost({ all }) {
  useWords('crafts');
  const [lines, setLines] = useState([{ what: '', cost: '' }, { what: '', cost: '' }, { what: '', cost: '' }]);
  const [hours, setHours] = useState('');
  const [rate, setRate] = useState('15');
  const [overhead, setOverhead] = useState('10');
  const set = (/** @type {number} */ i, /** @type {'what' | 'cost'} */ k, /** @type {string} */ v) => setLines(lines.map((l, j) => (j === i ? { ...l, [k]: v } : l)));
  const price = makerPrice(lines.map((l) => Number(l.cost) || 0), Number(hours) || 0, Number(rate) || 0, Number(overhead) || 0);
  const num = (/** @type {string} */ v) => v.replace(/[^\d.]/g, '');
  return (
    <>
      <fieldset class="fr-toolform">
        <legend class="fr-label">{t('frame.crafts.cost.materials')}</legend>
        {lines.map((l, i) => (
          <div class="fr-toolgrid" key={i}>
            <div class="fr-formfield">
              <label class="fr-label" for={`fr-cr-w${i}`}>{t('frame.crafts.cost.what', { n: i + 1 })}</label>
              <input id={`fr-cr-w${i}`} class="fr-input" list="fr-cr-stash" value={l.what} onInput={(e) => set(i, 'what', /** @type {HTMLInputElement} */ (e.currentTarget).value)} />
            </div>
            <div class="fr-formfield">
              <label class="fr-label" for={`fr-cr-c${i}`}>{t('frame.crafts.cost.cost', { n: i + 1 })}</label>
              <input id={`fr-cr-c${i}`} class="fr-input" inputMode="decimal" value={l.cost} onInput={(e) => set(i, 'cost', num(/** @type {HTMLInputElement} */ (e.currentTarget).value))} />
            </div>
          </div>
        ))}
        <datalist id="fr-cr-stash">{(all.stash ?? []).map((s) => <option key={s.key} value={s.Name} />)}</datalist>
        <p><button type="button" class="fr-btn fr-btn--quiet" onClick={() => setLines([...lines, { what: '', cost: '' }])}>{t('frame.crafts.cost.more')}</button></p>
      </fieldset>
      <div class="fr-toolgrid">
        <div class="fr-formfield">
          <label class="fr-label" for="fr-cr-h">{t('frame.crafts.cost.hours')}</label>
          <input id="fr-cr-h" class="fr-input" inputMode="decimal" value={hours} onInput={(e) => setHours(num(/** @type {HTMLInputElement} */ (e.currentTarget).value))} />
        </div>
        <div class="fr-formfield">
          <label class="fr-label" for="fr-cr-r">{t('frame.crafts.cost.rate')}</label>
          <input id="fr-cr-r" class="fr-input" inputMode="decimal" value={rate} onInput={(e) => setRate(num(/** @type {HTMLInputElement} */ (e.currentTarget).value))} />
        </div>
        <div class="fr-formfield">
          <label class="fr-label" for="fr-cr-o">{t('frame.crafts.cost.overhead')}</label>
          <input id="fr-cr-o" class="fr-input" inputMode="decimal" value={overhead} onInput={(e) => setOverhead(num(/** @type {HTMLInputElement} */ (e.currentTarget).value))} />
        </div>
      </div>
      <Facts rows={[
        [t('frame.crafts.cost.mat'), usd(price.materials)],
        [t('frame.crafts.cost.labor'), usd(price.labor)],
        [t('frame.crafts.cost.extra'), usd(price.overhead)],
        [t('frame.crafts.cost.total'), usd(price.cost), 'good'],
        [t('frame.crafts.cost.wholesale'), usd(price.wholesale)],
        [t('frame.crafts.cost.retail'), usd(price.retail)],
      ]} />
      <p class="fr-hint">{t('frame.crafts.cost.how')}</p>
    </>
  );
}

/** @type {import('../modules.js').OwnCode} */
export default {
  tools: {
    cost: { Sheet: Cost, icon: 'calculator', uses: [] },
  },
};
