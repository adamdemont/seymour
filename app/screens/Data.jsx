// Settings → Sync and data (0.2.5, 0.2.7): a backup with a checkbox per table, restoring
// one, and settings files. Cloud storage and sync come with their module.

import { useState } from 'preact/hooks';
import { t, num } from '@core/catalog.js';
import { setSetting } from '@core/settings.js';
import { notify } from '@core/notices.js';
import { ask } from '@core/dialog.js';
import { BACKUP_TABLES, withNeeds } from '@core/backup-tables.js';
import { Icon } from '../components/Icon.jsx';

const backup = () => import('@core/backup.js');

export function DataPanel() {
  const [picked, setPicked] = useState(new Set(BACKUP_TABLES));
  const [busy, setBusy] = useState(false);
  const effective = withNeeds([...picked]);
  const toggle = (/** @type {string} */ tb) => { const n = new Set(picked); if (n.has(tb)) n.delete(tb); else n.add(tb); setPicked(n); };
  /**
   * @param {Event} e
   * @param {(file: any) => any} run
   */
  async function readFile(e, run) {
    const input = /** @type {HTMLInputElement} */ (e.currentTarget);
    const file = input.files?.[0];
    if (!file) return;
    setBusy(true);
    try { await run(JSON.parse(await file.text())); } catch (err) { notify(t('data.badFile'), { kind: 'warn' }); } finally { setBusy(false); input.value = ''; }
  }
  return (
    <section class="data" aria-labelledby="data-title">
      <h2 class="section-title" id="data-title">{t('data.backup.title')}</h2>
      <div class="sy-panel storage__meter">
        <p class="body">{t('data.backup.text')}</p>
        <div class="data__tables">
          {BACKUP_TABLES.map((tb) => (
            <label key={tb} class="sy-check body"><input type="checkbox" checked={picked.has(tb)} onChange={() => toggle(tb)} /><span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 6 9 17l-5-5" /></svg></span>{t(`data.table.${tb}`)}{!picked.has(tb) && effective.includes(tb) ? <span class="caption muted"> {t('data.needed')}</span> : null}</label>
          ))}
        </div>
        <div class="add__actions">
          <button class="sy-btn sy-btn--primary label" type="button" disabled={busy || !effective.length} onClick={async () => { setBusy(true); try { const n = await (await backup()).downloadBackup(effective); notify(t('data.backup.done', { n }), { kind: 'ok' }); } finally { setBusy(false); } }}><Icon name="download" />{t('data.backup.make')}</button>
          <label class="sy-btn label"><Icon name="plus" />{t('data.backup.restore')}<input type="file" accept="application/json,.json" hidden disabled={busy} onChange={(e) => readFile(e, async (file) => {
            const rows = Object.values(file?.tables ?? {}).reduce((a, r) => a + (/** @type {any[]} */ (r)).length, 0);
            if (!(await ask({ title: t('data.backup.restore'), text: t('data.backup.restoreConfirm', { n: rows }), yes: t('data.backup.restore') }))) return;
            const n = await (await backup()).restoreBackup(file);
            notify(t('data.backup.restored', { n }), { kind: 'ok' });
          })} /></label>
        </div>
      </div>
      <h2 class="section-title">{t('data.settings.title')}</h2>
      <div class="sy-panel storage__meter">
        <p class="body">{t('data.settings.text')}</p>
        <div class="add__actions">
          <button class="sy-btn label" type="button" disabled={busy} onClick={async () => { await (await backup()).downloadSettings(); notify(t('data.settings.done'), { kind: 'ok' }); }}><Icon name="download" />{t('data.settings.make')}</button>
          <label class="sy-btn label"><Icon name="plus" />{t('data.settings.restore')}<input type="file" accept="application/json,.json" hidden disabled={busy} onChange={(e) => readFile(e, async (file) => { const n = await (await backup()).restoreSettings(file, setSetting); notify(t('data.settings.restored', { n: num(n) }), { kind: 'ok' }); })} /></label>
        </div>
      </div>
    </section>
  );
}
