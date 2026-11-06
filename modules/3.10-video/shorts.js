// Shorts already in the library, when the Shorts setting changes (3.10.6). New ones follow
// the setting as they arrive (items.js); these move too, so a list never mixes the two:
//   separate  each Short becomes the Short type, with its own entry in the sidebar
//   show      each goes back among the videos, with its label
//   hide      the ones you haven't done anything with go to the Trash, with Undo; one you
//             starred, saved, noted, tagged, queued or started stays among the videos
// The type is part of the item (Items.ContentType), so the change is each item's put sent
// again (workers/library-ops.js, LocalChange.again), made once here and synced.

import { library } from '../../core/library.js';
import { trashItems } from '../../core/actions.js';

/** @param {import('./items.js').Shorts} to */
export async function moveShorts(to) {
  /** @type {{ key: string, contentType: string | null, yours: number }[]} */
  const shorts = await library.query('items.shorts');
  const retype = (/** @type {string | null} */ type, /** @type {typeof shorts} */ rows) => rows.filter((r) => r.contentType !== type)
    .map((r) => ({ o: /** @type {const} */ ('put'), again: true, t: 'Items', k: r.key, v: { ContentType: type } }));
  if (to === 'separate') {
    const changes = retype('Short', shorts);
    if (changes.length) await library.change(changes);
    return { moved: changes.length, trashed: 0 };
  }
  const kept = to === 'hide' ? shorts.filter((r) => r.yours) : shorts;
  const changes = retype(null, kept);
  if (changes.length) await library.change(changes);
  const gone = to === 'hide' ? shorts.filter((r) => !r.yours).map((r) => r.key) : [];
  if (gone.length) await trashItems(gone);
  return { moved: changes.length, trashed: gone.length };
}
