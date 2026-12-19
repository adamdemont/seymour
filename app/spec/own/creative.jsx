// Hobbies > Creative work's own code (expert pass, December 19): protecting your work (copyright
// registration, or a Creative Commons license to share it) and your practice streak, which can
// become a habit.

import { t } from '@core/catalog.js';
import { library } from '../../library.js';
import { addRecord } from '@db/v2/records.js';
import { say } from '../../toast.jsx';
import { Icon } from '../../Icon.jsx';
import { useWords } from '../../words.js';
import { Facts, Links, Nothing, Steps, help, today } from '../Tools.jsx';
import { practiceWeek } from '../tool-math.js';

/** @typedef {import('../Tools.jsx').ToolProps} ToolProps */

// When and how to register, and the other choice: sharing on your terms.
function Copyright() {
  useWords('creative');
  return (
    <>
      <p class="fr-hint">{t('frame.creative.cr.already')}</p>
      <Steps id="creative.copyright" items={['keep', 'notice', 'register', 'contract', 'share'].map((id) => ({ id, text: t(`frame.creative.cr.${id}`) }))} />
      <Links items={[help('copyright_office'), help('creative_commons')]} />
    </>
  );
}

/** @param {ToolProps} p */
function Streak({ all }) {
  useWords('creative');
  const rows = all.practice ?? [];
  if (!rows.length) return <Nothing text={t('frame.creative.st.first')} />;
  const { bySkill, streak } = practiceWeek(rows, today());
  const habit = async (/** @type {string} */ skill) => {
    const now = Date.now();
    await library.change(addRecord('Habits', { Name: t('frame.creative.st.habitName', { skill }), HabitType: 'Build', Frequency: 'Daily', StartDate: today(), ShowStreak: 1 }, now).changes);
    say(t('frame.creative.st.habitMade', { skill }));
  };
  return (
    <>
      <Facts rows={[[t('frame.creative.st.streak'), t('frame.creative.st.days', { n: streak })], ...bySkill.map(([k, v]) => /** @type {const} */ ([k, t('frame.creative.st.minutes', { n: v })]))]} />
      {bySkill.length === 0 && <Nothing text={t('frame.creative.st.none')} />}
      <p class="fr-toolletter__actions">
        {bySkill.slice(0, 3).map(([k]) => <button key={k} type="button" class="fr-btn" onClick={() => habit(k)}><Icon name="repeat" />{t('frame.creative.st.habit', { skill: k })}</button>)}
      </p>
    </>
  );
}

/** @type {import('../modules.js').OwnCode} */
export default {
  tools: {
    copyright: { Sheet: Copyright, icon: 'shield', uses: [] },
    streak: { Sheet: Streak, icon: 'flame', uses: [] },
  },
};
