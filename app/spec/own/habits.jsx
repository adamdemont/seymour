// Productivity > Habits' own code (December 20): bring your habits from Loop Habit Tracker. Loop's
// "Export as CSV" zip is read on the device (core/loop-io.js) and brought in through the import
// ledger (app/imports.js), so Settings > Import and export can undo it for 30 days and bringing the
// same export in again adds nothing twice.

import { useState } from 'preact/hooks';
import { t } from '@core/catalog.js';
import { say } from '../../toast.jsx';
import { Icon } from '../../Icon.jsx';
import { useWords } from '../../words.js';
import { readAny, bringIn, undoImport, OUT_BY_DEFAULT } from '../../imports.js';
import { Facts, Links, Nothing, Steps, source } from '../Tools.jsx';

/** @typedef {import('../Tools.jsx').ToolProps} ToolProps */

/** Loop's own menus (its strings.xml and preferences.xml, checked December 20, 2026). */
const STEPS = ['open', 'settings', 'export', 'send', 'pick'];

/** @param {ToolProps} props */
function Bring({ close }) {
  useWords('habits');
  useWords('imports');
  const [file, setFile] = useState(/** @type {File | null} */ (null));
  const [plan, setPlan] = useState(/** @type {import('../../imports.js').Plan | null | undefined} */ (undefined));
  const [archived, setArchived] = useState(false);
  const [busy, setBusy] = useState(false);
  const pick = async (/** @type {Event} */ e) => {
    const input = /** @type {HTMLInputElement} */ (e.currentTarget);
    // The input keeps showing the file chosen; choosing the same one again reads it again.
    const f = input.files?.[0] ?? null;
    if (!f) return;
    setFile(f); setPlan(undefined); setBusy(true);
    const p = await readAny(f).catch(() => null);
    setPlan(p?.reader === 'loop' ? p : null);
    setBusy(false);
  };
  const bring = async () => {
    if (!plan || !file) return;
    setBusy(true);
    const r = /** @type {any} */ (await bringIn(plan, { archived: OUT_BY_DEFAULT.has('archived') && !archived }, file.name).catch(() => null));
    setBusy(false);
    if (!r?.applied) { say(t('frame.imp.failed')); return; }
    say(t('frame.habits.lp.done', { what: r.what }), () => undoImport(r.id));
    close();
  };
  const lands = plan?.lands ?? [];
  return (
    <>
      <Steps id="habits.loop" heading={t('frame.habits.lp.how')} items={STEPS.map((id) => ({ id, text: t(`frame.habits.lp.${id}`) }))} />
      <div class="fr-toolfile">
        <label class="fr-label" for="fr-loop-file">{t('frame.habits.lp.file')}</label>
        <input id="fr-loop-file" type="file" accept=".zip,application/zip" onChange={pick} onClick={(e) => { /** @type {HTMLInputElement} */ (e.currentTarget).value = ''; }} />
      </div>
      {busy && !plan && <p class="fr-hint" role="status" aria-busy="true">{t('frame.imp.reading')}</p>}
      {file && plan === null && <Nothing text={t('frame.habits.lp.notLoop', { file: file.name })} />}
      {plan && (
        <>
          <Facts rows={lands.filter((l) => !l.option).map((l) => /** @type {[string, number]} */ ([l.where, l.n]))} />
          {lands.filter((l) => l.option).map((l) => (
            <label key={l.where} class="fr-check">
              <input type="checkbox" checked={archived} onChange={() => setArchived(!archived)} />
              <span>{t('frame.habits.lp.archived', { n: l.n })}</span>
            </label>
          ))}
          {plan.dupes > 0 && <p class="fr-hint">{t('frame.habits.lp.again', { n: plan.dupes })}</p>}
          <ul class="fr-imp-history">{plan.history.map((h) => <li key={h}>{h}</li>)}</ul>
          <p class="fr-toolletter__actions"><button type="button" class="fr-btn fr-btn--primary" disabled={busy} onClick={bring}><Icon name="upload" />{busy ? t('frame.sync.passWorking') : t('frame.imp.bringGo')}</button></p>
        </>
      )}
      <Links items={[source('loop_habits')]} />
    </>
  );
}

export default {
  tools: {
    'import-habits': { Sheet: Bring, icon: 'upload', uses: ['loop_habits'] },
  },
};
