// Backups (0.2.5) and settings files (0.2.7): a JSON file of the synced tables you tick,
// written by this device and read into any library through the merge, so importing a
// backup into an empty library gives the same counts, and into a full one adds what's
// missing without undoing anything.

import { library } from './library.js';
import { download } from './export-view.js';
import { SPEC, columnsOf } from '../sync/spec.js';
import { BACKUP_TABLES, withNeeds } from './backup-tables.js';
export { BACKUP_TABLES, withNeeds } from './backup-tables.js';

/** @param {string[]} tables */
export async function makeBackup(tables) {
  const data = await library.request('dump', { tables: withNeeds(tables) });
  return { seymour: 'backup', version: 1, at: new Date().toISOString(), device: library.info?.deviceId ?? null, tables: data };
}

export async function downloadBackup(/** @type {string[]} */ tables) {
  const b = await makeBackup(tables);
  const count = Object.values(b.tables).reduce((a, rows) => a + rows.length, 0);
  download(`seymour-backup-${b.at.slice(0, 10)}.json`, JSON.stringify(b), 'application/json');
  await library.logEvent('data.exported', { what: Object.keys(b.tables).join(', '), file: 'backup' }, {});
  return count;
}

/** Reads a backup into the library: every row a put, parents first. Returns how many rows went in. */
export async function restoreBackup(/** @type {any} */ file) {
  if (!file || file.seymour !== 'backup' || typeof file.tables !== 'object') throw new Error('not a Seymour backup');
  const order = BACKUP_TABLES.filter((t) => file.tables[t]);
  let count = 0;
  for (const t of order) {
    const rows = /** @type {{ k: string, v: Record<string, unknown> }[]} */ (file.tables[t]);
    for (let i = 0; i < rows.length; i += 500) {
      // Columns this version doesn't know (a backup from a newer one) are left out: the
      // library refuses a change that carries them (docs/sync.md, "Versions").
      const columns = columnsOf(t);
      const slice = rows.slice(i, i + 500).map((r) => ({ k: r.k, v: Object.fromEntries(Object.entries(r.v ?? {}).filter(([c]) => columns.has(c) && c !== 'present')) }));
      const changes = slice.flatMap((r) => (/** @type {any} */ (SPEC)[t].toggle
        ? [{ o: /** @type {const} */ ('put'), t, k: r.k, v: r.v }, { o: /** @type {const} */ ('set'), t, k: r.k, v: { present: true } }]
        : [{ o: /** @type {const} */ ('put'), t, k: r.k, v: r.v }]));
      await library.change(changes);
      count += slice.length;
    }
  }
  await library.logEvent('data.imported', { imported: count, file: 'backup' }, {});
  return count;
}

/** Settings alone (0.2.7): the library's and this device's. */
export async function downloadSettings() {
  const rows = await library.query('settings.all');
  const file = { seymour: 'settings', version: 1, at: new Date().toISOString(), settings: rows.map((/** @type {any} */ r) => ({ key: r.key, value: JSON.parse(r.value), device: !!r.device })) };
  download(`seymour-settings-${file.at.slice(0, 10)}.json`, JSON.stringify(file, null, 2), 'application/json');
  await library.logEvent('data.exported', { what: 'settings', file: 'settings' }, {});
}

export async function restoreSettings(/** @type {any} */ file, /** @type {(key: string, value: unknown) => Promise<unknown>} */ setSetting) {
  if (!file || file.seymour !== 'settings' || !Array.isArray(file.settings)) throw new Error('not a Seymour settings file');
  let n = 0;
  for (const s of file.settings) { try { await setSetting(s.key, s.value); n += 1; } catch { /* a setting this version doesn't know */ } }
  return n;
}
