// Local > Transit's own code (expert pass, December 19): reduced fares (seniors, people with
// disabilities, students, low-income riders, veterans) and ADA paratransit, with what each costs you
// now from your passes.

import { t } from '@core/catalog.js';
import { useWords } from '../../words.js';
import { Facts, Links, Steps, help, usd } from '../Tools.jsx';

/** @typedef {import('../Tools.jsx').ToolProps} ToolProps */

/** @param {ToolProps} p */
function Reduced({ all }) {
  useWords('transit');
  const passes = (all.passes ?? []).filter((x) => x.PassType === 'Transit');
  return (
    <>
      {passes.length > 0 && <Facts heading={t('frame.transit.rd.yours')} rows={passes.map((x) => [x.Name, x.Balance != null ? usd(Number(x.Balance)) : ''])} />}
      <Steps id="transit.reduced" items={['seniors', 'disability', 'low', 'students', 'veterans', 'paratransit', 'apply'].map((id) => ({ id, text: t(`frame.transit.rd.${id}`) }))} />
      <Links items={[help('reduced_fare_transit'), help('paratransit_ada')]} />
    </>
  );
}

/** @type {import('../modules.js').OwnCode} */
export default {
  tools: {
    reduced: { Sheet: Reduced, icon: 'cash', uses: [] },
  },
};
