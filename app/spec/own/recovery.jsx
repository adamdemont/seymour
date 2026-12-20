// Health > Recovery's own code (expert pass, December 19): a ten-minute plan to ride out a craving,
// with your own reasons and what helped before, and naloxone: where to get it and how to use it.

import { useEffect, useState } from 'preact/hooks';
import { t } from '@core/catalog.js';
import { library } from '../../library.js';
import { addRecord } from '@db/v2/records.js';
import { say } from '../../toast.jsx';
import { Icon } from '../../Icon.jsx';
import { useWords } from '../../words.js';
import { Links, Steps, help } from '../Tools.jsx';

/** @typedef {import('../Tools.jsx').ToolProps} ToolProps */

/** @param {ToolProps} p */
function Urge({ all }) {
  useWords('recovery');
  const [start, setStart] = useState(/** @type {number | null} */ (null));
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    if (!start) return undefined;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [start]);
  const helped = [...new Set((all.cravings ?? []).map((r) => String(r.WhatHelped ?? '').trim()).filter(Boolean))].slice(0, 5);
  const reasons = (all.days ?? []).map((r) => String(r.Description ?? '').trim()).filter(Boolean).slice(0, 3);
  const left = start ? Math.max(0, 600 - Math.floor((now - start) / 1000)) : 600;
  const save = async () => {
    const at = Date.now();
    await library.change(addRecord('MoodLog', { LoggedAt: at, Trigger: null, WhatHelped: t('frame.recovery.rodeOut') }, at).changes);
    say(t('frame.recovery.saved'));
    setStart(null);
  };
  return (
    <>
      <p class="fr-tooltimer__clock" role="timer" aria-live="off">{`${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`}</p>
      <p class="fr-toolletter__actions">
        {!start
          ? <button type="button" class="fr-btn fr-btn--primary" onClick={() => { setStart(Date.now()); setNow(Date.now()); }}><Icon name="play" />{t('frame.recovery.start')}</button>
          : <button type="button" class="fr-btn fr-btn--primary" onClick={save}><Icon name="done" />{t('frame.recovery.made')}</button>}
      </p>
      <Steps id="recovery.urge" items={['breathe', 'delay', 'move', 'call', 'eat', 'surf'].map((id) => ({ id, text: t(`frame.recovery.u.${id}`) }))} />
      {(reasons.length > 0 || helped.length > 0) && (
        <div class="fr-toolfacts">
          {reasons.length > 0 && <><h3 class="fr-toolsheet__h">{t('frame.recovery.reasons')}</h3><ul class="fr-toollinks__list">{reasons.map((x) => <li key={x}>{x}</li>)}</ul></>}
          {helped.length > 0 && <><h3 class="fr-toolsheet__h">{t('frame.recovery.helped')}</h3><ul class="fr-toollinks__list">{helped.map((x) => <li key={x}>{x}</li>)}</ul></>}
        </div>
      )}
      <Links heading={t('frame.recovery.talk')} items={[help('samhsa_helpline'), help('lifeline_988')]} />
    </>
  );
}

// Naloxone reverses an opioid overdose: where to get it, and what to do.
function Naloxone() {
  useWords('recovery');
  return (
    <>
      <p class="fr-hint">{t('frame.recovery.nx.what')}</p>
      <Steps id="recovery.naloxone" heading={t('frame.recovery.nx.steps')} items={['signs', 'call', 'give', 'breathe', 'again', 'stay'].map((id) => ({ id, text: t(`frame.recovery.nx.${id}`) }))} />
      <p class="fr-hint">{t('frame.recovery.nx.law')}</p>
      <Links items={[help('naloxone_finder'), help('findtreatment_p'), help('samhsa_helpline')]} />
    </>
  );
}

/** @type {import('../modules.js').OwnCode} */
export default {
  tools: {
    urge: { Sheet: Urge, icon: 'hourglass', uses: [] },
    naloxone: { Sheet: Naloxone, icon: 'pill', uses: [] },
  },
};
