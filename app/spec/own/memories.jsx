// Productivity > Memories' own code (expert pass, December 19): bring in photos and videos from a
// folder or a Google Takeout or Apple export, on the device: each file's name, size, type, and when it
// was taken (from the photo's EXIF, or the file's date) and camera. The files themselves stay where
// they are; nothing is uploaded, and photo locations aren't read.

import { useState } from 'preact/hooks';
import { t } from '@core/catalog.js';
import { library } from '../../library.js';
import { addRecord } from '@db/v2/records.js';
import { say } from '../../toast.jsx';
import { Icon } from '../../Icon.jsx';
import { useWords } from '../../words.js';
import { readExif } from '../../exif.js';
import { Facts, Links, source } from '../Tools.jsx';

/** @typedef {import('../Tools.jsx').ToolProps} ToolProps */

const MAX = 5000;
const kind = (/** @type {File} */ f) => (/^image\//.test(f.type) || /\.(jpe?g|png|heic|heif|webp|gif)$/i.test(f.name) ? 'Photo' : /^video\//.test(f.type) || /\.(mp4|mov|m4v|avi|3gp)$/i.test(f.name) ? 'Video' : /^audio\//.test(f.type) ? 'Audio' : null);

/** @param {File} f */
async function rowOf(f) {
  const type = kind(f);
  let exif = { taken: /** @type {string | null} */ (null), make: /** @type {string | null} */ (null), model: /** @type {string | null} */ (null) };
  if (type === 'Photo' && /jpe?g$/i.test(f.type || f.name)) { try { exif = readExif(await f.slice(0, 131_072).arrayBuffer()); } catch { /* keep the file's date */ } }
  const taken = exif.taken ? new Date(exif.taken).getTime() : f.lastModified || null;
  return {
    key: `media:${f.name}:${f.size}:${f.lastModified}`,
    v: { FileName: f.name.slice(0, 250), FilePath: (/** @type {any} */ (f).webkitRelativePath || '').slice(0, 500) || null, MediaType: type, MimeType: f.type || null, SizeBytes: f.size, CapturedAt: Number.isFinite(taken) ? taken : null, CameraMake: exif.make, CameraModel: exif.model, Source: 'Other', AddedAt: Date.now() },
  };
}

function Import() {
  useWords('memories');
  const [found, setFound] = useState(/** @type {{ key: string, v: any }[] | null} */ (null));
  const [reading, setReading] = useState(false);
  const pick = async (/** @type {Event} */ e) => {
    const files = [.../** @type {HTMLInputElement} */ (e.currentTarget).files ?? []].filter((f) => kind(f)).slice(0, MAX);
    setReading(true);
    try { setFound(await Promise.all(files.map(rowOf))); } finally { setReading(false); }
  };
  const save = async () => {
    if (!found) return;
    const now = Date.now();
    for (let i = 0; i < found.length; i += 200) await library.change(found.slice(i, i + 200).flatMap((r) => addRecord('MediaFiles', r.v, now, r.key).changes));
    say(t('frame.memories.im.saved', { n: found.length }));
    setFound(null);
  };
  const dates = (found ?? []).map((r) => r.v.CapturedAt).filter(Boolean).sort((a, b) => a - b);
  const day = (/** @type {number} */ ms) => new Date(ms).toLocaleDateString([], { year: 'numeric', month: 'short', day: 'numeric' });
  return (
    <>
      <div class="fr-toolfile">
        <label class="fr-label" for="fr-mem-files">{t('frame.memories.im.files')}</label>
        <input id="fr-mem-files" type="file" multiple accept="image/*,video/*" onChange={pick} />
      </div>
      <div class="fr-toolfile">
        <label class="fr-label" for="fr-mem-folder">{t('frame.memories.im.folder')}</label>
        <input id="fr-mem-folder" type="file" multiple {...{ webkitdirectory: '' }} onChange={pick} />
        <p class="fr-hint">{t('frame.memories.im.how', { max: MAX.toLocaleString() })}</p>
      </div>
      {reading && <p class="fr-hint" role="status">{t('frame.memories.im.reading')}</p>}
      {found && (
        <>
          <Facts rows={[
            [t('frame.memories.im.photos'), String(found.filter((r) => r.v.MediaType === 'Photo').length)],
            [t('frame.memories.im.videos'), String(found.filter((r) => r.v.MediaType === 'Video').length)],
            dates.length ? [t('frame.memories.im.from'), `${day(dates[0])} – ${day(dates[dates.length - 1])}`] : null,
          ]} />
          <p class="fr-toolletter__actions"><button type="button" class="fr-btn fr-btn--primary" disabled={!found.length} onClick={save}><Icon name="upload" />{t('frame.memories.im.save', { n: found.length })}</button></p>
        </>
      )}
      <Links items={[source('google_takeout'), source('apple_privacy')]} />
    </>
  );
}

/** @type {import('../modules.js').OwnCode} */
export default {
  tools: {
    import: { Sheet: Import, icon: 'image', uses: [] },
  },
};
