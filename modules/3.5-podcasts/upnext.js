// Up Next (3.5.4): the player's queue, as UpNext rows that sync like other link tables
// (sync/spec.js: created once by a put, switched on and off by "present", ordered by
// UpNext.Position, a fractional index, so two devices reordering at once still merge).

import { library } from '../../core/library.js';
import { between } from '../../core/position.js';

/** @returns {Promise<any[]>} the queue, in order */
export const queue = () => library.query('podcasts.upNext');

/** Changes that put an episode in the queue at a position. */
const placed = (/** @type {string} */ key, /** @type {string} */ position) => [
  { o: /** @type {const} */ ('put'), t: 'UpNext', k: key, v: { CreatedAt: Date.now(), Position: position } },
  { o: /** @type {const} */ ('set'), t: 'UpNext', k: key, v: { present: true } },
  { o: /** @type {const} */ ('set'), t: 'UpNext', k: key, v: { Position: position } },
];

/** Adds an episode at the end of Up Next, or first with Play next; one already there moves. */
export async function enqueue(/** @type {string} */ key, { first = false } = {}) {
  const rows = (await queue()).filter((r) => r.key !== key);
  const position = first ? between('', rows[0]?.upNextPosition ?? '') : between(rows[rows.length - 1]?.upNextPosition ?? '', '');
  await library.change(placed(key, position));
}

/** Takes an episode out of Up Next. */
export async function dequeue(/** @type {string} */ key) {
  await library.change([{ o: 'set', t: 'UpNext', k: key, v: { present: false } }]);
}

/** Moves an episode one place up or down: a new position between its new neighbors. */
export async function move(/** @type {string} */ key, /** @type {1 | -1} */ dir) {
  const rows = await queue();
  const i = rows.findIndex((r) => r.key === key);
  const j = i + dir;
  if (i < 0 || j < 0 || j >= rows.length) return;
  const [a, b] = dir < 0 ? [rows[j - 1]?.upNextPosition ?? '', rows[j].upNextPosition] : [rows[j].upNextPosition, rows[j + 1]?.upNextPosition ?? ''];
  await library.change([{ o: 'set', t: 'UpNext', k: key, v: { Position: between(a, b) } }]);
}
