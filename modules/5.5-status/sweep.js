// What the Status pages module does after each round of checks (core/modules.js,
// afterCheck), in the tab in charge (5.5.1): a resolved incident goes to the Trash once
// Resolved incidents says (at once, after a day, after 7 days, or never), a favorite or
// one saved for later staying; and, with Notice for new incidents on, a new open incident
// gets a notice. It asks the Alerts module's queries by name, through the core.

import { library } from '../../core/library.js';
import { setting } from '../../core/settings.js';
import { notify } from '../../core/notices.js';
import { t } from '../../core/catalog.js';

const DAY = 86_400_000;
const AFTER = /** @type {Record<string, number | null>} */ ({ now: 0, day: DAY, week: 7 * DAY, keep: null });
const NOTICED = 'seymour.status.noticed';

/** @param {{ now: number }} run */
export default async function sweep({ now }) {
  const after = AFTER[String(setting('status_resolved') ?? 'week')] ?? 7 * DAY;
  if (after !== null) {
    const rows = /** @type {any[]} */ (await library.query('alerts.ended', { feedType: 'Status', before: now - after }));
    const changes = rows.filter((r) => !r.favoritedAt && !r.savedAt).map((r) => ({ o: /** @type {const} */ ('set'), t: 'Items', k: r.key, v: { TrashedAt: now } }));
    if (changes.length) await library.change(changes);
  }
  if (setting('status_notice') !== true) return;
  let since = now - DAY;
  try { const v = Number(localStorage.getItem(NOTICED)); if (Number.isFinite(v) && v > 0) since = v; } catch { /* first time here */ }
  const fresh = /** @type {any[]} */ (await library.query('alerts.arrivedAny', { feedType: 'Status', since, now }));
  try { localStorage.setItem(NOTICED, String(now)); } catch { /* not kept: a notice may repeat once */ }
  for (const r of fresh.slice(0, 3)) notify(t('status.notice', { name: r.name }), { kind: 'warn', href: `/items/all/${encodeURIComponent(r.key)}`, hrefLabel: t('status.open'), ms: 0 });
}
