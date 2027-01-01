// Big files (recordings, long papers) on your other devices, through the same folder as the changes (library/sync.js).
//
//   files/<key of its Attachments row>.sey   the whole file, sealed with the library's key and bound to this library and this name
//
// A file never changes: a new one gets a new row and a new name. So it is sent once and fetched once, and there is nothing to merge. Its row
// decides everything. A row that stays on a device (library/stays.js) never reaches `sync`, so neither does its file. A row that is deleted
// for good, or made private later, takes the file out of the folder.
import { openBytes, sealBytes } from './crypt.js';
import { pack, unpack } from './sync.js';

const NAME = /^files\/([\w-]{8,64})\.sey$/; export const fileName = (key) => `files/${key}.sey`;
const about = (sync, path) => `${sync.library}|sync|${path}`; const absent = (e) => e.status === 404;

/**
 * One round, after the changes went and came. Returns { sent, got, removed, waiting, problems }: waiting is how many aren't in the folder yet.
 * sync: a Sync. wanted: the keys of the rows here that name a big file. have: the keys of the files on this device.
 * read(key), keep(key, bytes): this device's own files. on(): false once sharing stopped or the library was locked.
 */
export async function shareFiles({ sync, wanted, have, read, keep, on = () => true }) {
  const r = { sent: 0, got: 0, removed: 0, waiting: 0, problems: [] }; const { folder, key, merge } = sync; const live = merge.view().rows; const shared = (k) => live.has(`Attachments|${k}`);
  const there = new Set(); for (const f of await folder.list(['files'])) { const k = NAME.exec(f.path)?.[1]; if (k && !f.offline && f.size !== 0) there.add(k); }
  for (const k of there) if (!shared(k) && merge.rows.get(`Attachments|${k}`)?.d) { if (!on()) return r; await folder.remove(fileName(k)); there.delete(k); r.removed++; }
  for (const k of wanted) {
    if (!on()) return r; if (!shared(k)) continue; const path = fileName(k);
    if (have.has(k)) {
      if (there.has(k)) continue; const bytes = await read(k).catch(() => null); if (!bytes) { r.problems.push({ key: k, why: 'here' }); continue; }
      try { await folder.write(path, pack(await sealBytes(key, about(sync, path), bytes)), { ifAbsent: true }); r.sent++; } catch (e) { if (e.name !== 'Conflict') throw e; }
      continue;
    }
    if (!there.has(k)) { r.waiting++; continue; }
    let box; try { box = await folder.read(path); } catch (e) { if (!absent(e)) throw e; r.waiting++; continue; }
    let bytes; try { bytes = await openBytes(key, about(sync, path), unpack(box)); } catch { r.problems.push({ key: k, why: 'damaged' }); continue; }
    if (!on()) return r; try { await keep(k, bytes); r.got++; } catch (e) { r.problems.push({ key: k, why: 'room', say: e.message }); break; }
  }
  return r;
}
