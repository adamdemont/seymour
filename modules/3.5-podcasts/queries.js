// The Podcasts module's named queries (core/queries.js, addQueries), run by the library
// worker (modules/queries.js) and re-run by the page when what they read changes.

import { ITEM_ROW, ITEM_JOINS } from '../../core/queries.js';

/** @type {Record<string, { sql: string, tables: string[], shape: 'rows' | 'row' | 'value', bind: (p: any) => any[] }>} */
export default {
  // Up Next (3.5.4), in its order: UpNext.Position, a fractional index (core/position.js).
  'podcasts.upNext': {
    sql: `SELECT ${ITEM_ROW}, u.Position AS upNextPosition FROM UpNext u JOIN Items i ON i.ID = u.ItemID ${ITEM_JOINS}
      WHERE NOT i.InTrash ORDER BY u.Position, u.CreatedAt LIMIT 200`,
    tables: ['UpNext', 'Items', 'ItemBodies', 'Feeds', 'Categories'],
    shape: 'rows',
    bind: () => [],
  },
};
