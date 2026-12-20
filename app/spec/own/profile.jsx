// Career > Profile's own code (expert pass, December 19): bring in a LinkedIn data export. The
// Résumé module reads it already (app/records/LinkedInImport.jsx: on this device, the same tables
// Profile shows, one Undo), so this opens that import rather than keeping a second one.

import { t } from '@core/catalog.js';
import { navigate } from '../../router.js';
import { useWords } from '../../words.js';
import { Icon } from '../../Icon.jsx';
import { linkedInOpen } from '../../records/LinkedInImport.jsx';

/** @typedef {import('../Tools.jsx').ToolProps} ToolProps */

/** @param {ToolProps} p */
function Import({ close }) {
  useWords('profile');
  const go = () => {
    close();
    navigate('/resume/experience');
    linkedInOpen.value = true;
  };
  return (
    <>
      <p>{t('frame.profile.import.how')}</p>
      <p class="fr-hint">{t('frame.profile.import.where')}</p>
      <p class="fr-toolletter__actions"><button type="button" class="fr-btn fr-btn--primary" onClick={go}><Icon name="upload" />{t('frame.profile.import.open')}</button></p>
    </>
  );
}

/** @type {import('../modules.js').OwnCode} */
export default {
  tools: {
    import: { Sheet: Import, icon: 'upload', uses: [] },
  },
};
