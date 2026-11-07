// The reader's Download dialog (0.3.13, 0.3.14; docs/screens.md, "The reader") and the
// not-enough-space dialog (0.3.9), loaded the first time either opens (OfflineDialogs).
// Download: the formats the item's type allows, and where it goes: kept in Seymour (listed
// and sized on the Storage screen), the device's Downloads folder, or both; what's already
// kept, each with Save to this device. Not enough space: what's needed and what's free, the
// largest offline items to delete with a running total, or saving to the device instead.

import { useEffect, useRef, useState } from 'preact/hooks';
import { t, num } from '@core/catalog.js';
import { useQuery } from '@core/use-query.js';
import { setting } from '@core/settings.js';
import { imageProxyOn } from '@core/services.js';
import { itemType, loadPart } from '@core/modules.js';
import { library } from '@core/library.js';
import {
  downloadDialog, saveToDevice, savedFile, savedCopy, keepDownload, keepOffline, saveToDeviceWhenDone, deleteCopies, trashCopies,
  room, space, askSpace, mediaNeeds, stopBytes, size,
} from '@core/offline.js';
import { FORMATS, formatsFor, fileName, mediaExt, build } from '@core/formats.js';
import { Icon } from './Icon.jsx';

const TICK = <span><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 6 9 17l-5-5" /></svg></span>;

/** Escape closes a dialog; focus starts inside it and goes back where it was. */
function useDialog(/** @type {() => void} */ close) {
  const box = useRef(/** @type {HTMLFormElement | null} */ (null));
  useEffect(() => {
    const before = /** @type {HTMLElement | null} */ (document.activeElement);
    /** @type {HTMLElement | null | undefined} */ (box.current?.querySelector('input, button'))?.focus();
    return () => { if (before?.isConnected) before.focus(); };
  }, []);
  const onKeyDown = (/** @type {KeyboardEvent} */ e) => { if (e.key === 'Escape') { e.stopPropagation(); close(); } };
  return { box, onKeyDown };
}

/** The images an item has saved, as files by their address in the text, for the documents. */
async function savedImageFiles(/** @type {any[]} */ rows) {
  /** @type {Map<string, Blob>} */ const out = new Map();
  const copy = savedCopy(rows, 'Images');
  if (!copy) return out;
  try {
    const list = JSON.parse(await /** @type {File} */ (await savedFile(`${copy.path}manifest.json`)).text());
    for (const [url, m] of Object.entries(list.images ?? {})) {
      const f = await savedFile(`${copy.path}${/** @type {any} */ (m).file}`);
      if (f) out.set(url, f.type ? f : new Blob([f], { type: /** @type {any} */ (m).type || 'image/png' }));
    }
  } catch { /* fetched again instead */ }
  return out;
}

/** @param {{ ask: { key: string, format?: string, where?: string } }} props */
export function DownloadDialog({ ask }) {
  const q = useQuery('items.one', { key: ask.key });
  const copies = useQuery('offline.forItem', { key: ask.key });
  const item = /** @type {any} */ (q.result.value);
  const rows = /** @type {any[]} */ (copies.result.value ?? []);
  const close = () => { downloadDialog.value = null; };
  const { box, onKeyDown } = useDialog(close);
  const plug = item ? itemType(item.type) : null;
  const formats = item ? formatsFor(item, plug?.downloads, plug?.downloadSetting ? String(setting(plug.downloadSetting) ?? '') : null) : [];
  const [chosen, setChosen] = useState(ask.format ?? '');
  const format = formats.includes(chosen) ? chosen : (formats[0] ?? '');
  const where = ask.where ?? String(setting('download_destination') ?? 'device');
  const [keepHere, setKeepHere] = useState(where !== 'device');
  const [toDevice, setToDevice] = useState(where !== 'seymour');
  const [state, setState] = useState(/** @type {{ kind: 'idle' | 'working' | 'done' | 'failed', text?: string }} */ ({ kind: 'idle' }));
  const kept = rows.filter((r) => r.kind === 'Download' && r.status === 'Done' && !r.trashedAt);
  const media = savedCopy(rows, 'Media');

  async function go() {
    if (!item || !format || (!keepHere && !toDevice)) return;
    setState({ kind: 'working', text: t('download.making') });
    try {
      if (format === 'published') {
        const name = fileName(item.name, mediaExt(media?.contentType ?? item.mediaType, item.mediaUrl));
        if (media) {
          const file = await savedFile(media.path);
          if (toDevice && file) saveToDevice(file.type ? file : new Blob([file], { type: media.contentType || 'audio/mpeg' }), name);
          setState({ kind: 'done', text: toDevice ? t('download.saved') : t('download.alreadyKept') });
          return;
        }
        // Not saved yet: the episode downloads into Seymour first (resumable, with progress),
        // then goes to the Downloads folder; kept or not, as chosen.
        const needed = mediaNeeds(item);
        if (needed > (await room())) {
          const s = await space();
          const answer = await askSpace({ needed, free: s?.free ?? 0, title: item.name, canSave: false });
          if (answer !== 'freed') { setState({ kind: 'idle' }); return; }
        }
        await keepOffline([item.key], { kinds: ['Media'] });
        if (toDevice) saveToDeviceWhenDone(item.key, { name, keep: keepHere });
        setState({ kind: 'done', text: toDevice ? t('download.downloadingThenSave') : t('download.downloading') });
        return;
      }
      const f = /** @type {Record<string, { ext: string }>} */ (FORMATS)[format];
      // A type can say what its download holds beyond the item's own words (a post's thread, 2.1.1).
      const shape = await loadPart(plug?.downloadAs);
      const made = await build(format, shape ? await shape(item) : item, { savedImages: await savedImageFiles(rows), device: library.info?.deviceId ?? '', proxy: imageProxyOn() });
      if (keepHere) {
        if (made.blob.size > (await room())) {
          const s = await space();
          const answer = await askSpace({ needed: made.blob.size, free: s?.free ?? 0, title: item.name, canSave: !toDevice });
          if (answer === 'device') { saveToDevice(made.blob, made.name); setState({ kind: 'done', text: t('download.saved') }); return; }
          if (answer !== 'freed') { setState({ kind: 'idle' }); return; }
        }
        await keepDownload(item.key, format, made.blob, f.ext);
      }
      if (toDevice) saveToDevice(made.blob, made.name);
      await library.logEvent('download.done', { item: item.name, size: made.blob.size, format: t(`download.format.${format}`) }, {}).catch(() => {});
      setState({ kind: 'done', text: keepHere && toDevice ? t('download.keptAndSaved') : keepHere ? t('download.keptHere') : t('download.saved') });
    } catch (e) {
      setState({ kind: 'failed', text: t('download.couldNot', { reason: String(/** @type {any} */ (e)?.message ?? e) }) });
    }
  }

  async function saveKept(/** @type {any} */ r) {
    const file = await savedFile(r.path);
    if (file && item) saveToDevice(file.type ? file : new Blob([file], { type: r.contentType || 'application/octet-stream' }), fileName(item.name, /** @type {any} */ (FORMATS)[r.format]?.ext ?? 'bin'));
  }

  return (
    <div class="sy-scrim sheet__scrim" onClick={close} onKeyDown={onKeyDown}>
      <div class="sy-dialog download-dialog" role="dialog" aria-modal="true" aria-labelledby="download-title" aria-describedby="download-item" onClick={(e) => e.stopPropagation()}>
        <form ref={box} class="download" onSubmit={(e) => { e.preventDefault(); go(); }}>
          <h2 class="section-title" id="download-title">{t('download.title')}</h2>
          <p class="body download__item" id="download-item">{item?.name ?? ''}</p>
          <fieldset>
            <legend class="label">{t('download.format')}</legend>
            {formats.map((f) => (
              <label key={f} class="sy-radio body">
                <input type="radio" name="download-format" value={f} checked={format === f} onChange={() => setChosen(f)} />
                <span>{t(`download.format.${f}`)}<small class="caption">{f === 'published' ? t('download.format.published.help') : `.${/** @type {any} */ (FORMATS)[f].ext}`}</small></span>
              </label>
            ))}
          </fieldset>
          <fieldset>
            <legend class="label">{t('download.where')}</legend>
            <label class="sy-check body"><input type="checkbox" checked={keepHere} onChange={(e) => setKeepHere(/** @type {HTMLInputElement} */ (e.currentTarget).checked)} />{TICK}{t('download.where.seymour')}</label>
            <label class="sy-check body"><input type="checkbox" checked={toDevice} onChange={(e) => setToDevice(/** @type {HTMLInputElement} */ (e.currentTarget).checked)} />{TICK}{t('download.where.device')}</label>
          </fieldset>
          {kept.length > 0 && (
            <div class="download__kept">
              <p class="label">{t('download.keptTitle')}</p>
              <ul class="download__list">
                {kept.map((r) => (
                  <li key={r.id} class="body download__keptRow">
                    <span>{t(`download.format.${r.format}`)} <span class="caption muted sy-num">{size(r.bytes)}</span></span>
                    <button class="sy-btn sy-btn--quiet label" type="button" onClick={() => saveKept(r)}>{t('download.saveToDevice')}</button>
                    <button class="sy-btn sy-btn--quiet label" type="button" onClick={() => trashCopies([r.id], r.bytes)}>{t('download.removeKept')}</button>
                  </li>
                ))}
              </ul>
            </div>
          )}
          <p class={`meta download__state${state.kind === 'failed' ? ' download__state--failed' : ''}`} role="status">{state.text ?? ''}</p>
          <div class="sy-dialog__foot">
            <span class="toolbar__gap" />
            <button class="sy-btn label" type="button" onClick={close}>{state.kind === 'done' ? t('download.close') : t('dialog.cancel')}</button>
            <button class="sy-btn sy-btn--primary label" type="submit" disabled={!item || state.kind === 'working' || (!keepHere && !toDevice)}><Icon name="download" />{t('download.go')}</button>
          </div>
        </form>
      </div>
    </div>
  );
}

/**
 * Not enough space (0.3.9): what's needed and free, the largest offline items with a
 * running total of those ticked, and deleting them for good to make room, saving to the
 * device instead, or neither.
 * @param {{ q: import('@core/offline.js').SpaceQuestion }} props
 */
export function SpaceDialog({ q }) {
  const list = useQuery('offline.list');
  const rows = /** @type {any[]} */ (list.result.value ?? []).filter((r) => r.bytes > 0).slice(0, 20);
  const [picked, setPicked] = useState(/** @type {Set<string>} */ (new Set()));
  const [busy, setBusy] = useState(false);
  const { box, onKeyDown } = useDialog(() => q.resolve(null));
  const total = rows.filter((r) => picked.has(r.key)).reduce((n, r) => n + r.bytes, 0);
  const short = Math.max(0, q.needed + stopBytes() - q.free);
  const enough = total >= short;
  const toggle = (/** @type {string} */ k) => { const n = new Set(picked); if (n.has(k)) n.delete(k); else n.add(k); setPicked(n); };
  async function free() {
    setBusy(true);
    const ids = rows.filter((r) => picked.has(r.key)).flatMap((r) => String(r.ids ?? '').split(',').map(Number).filter(Boolean));
    await deleteCopies(ids).catch(() => null);
    setBusy(false);
    q.resolve('freed');
  }
  return (
    <div class="sy-scrim sheet__scrim" onClick={() => q.resolve(null)} onKeyDown={onKeyDown}>
      <div class="sy-dialog download-dialog" role="alertdialog" aria-modal="true" aria-labelledby="nospace-title" aria-describedby="nospace-text" onClick={(e) => e.stopPropagation()}>
        <form ref={box} class="nospace" onSubmit={(e) => { e.preventDefault(); if (enough) free(); }}>
          <h2 class="section-title" id="nospace-title">{t('space.title')}</h2>
          <p class="body" id="nospace-text">{t('space.text', { title: q.title, needed: size(q.needed), free: size(q.free), spare: size(stopBytes()) })}</p>
          {rows.length > 0 ? (
            <fieldset>
              <legend class="label">{t('space.pick')}</legend>
              {rows.map((r) => (
                <label key={r.key} class="sy-check body nospace__row">
                  <input type="checkbox" checked={picked.has(r.key)} onChange={() => toggle(r.key)} />{TICK}
                  <span class="nospace__name">{r.name}</span><span class="caption muted sy-num">{size(r.bytes)}</span>
                </label>
              ))}
            </fieldset>
          ) : <p class="meta muted">{t('space.nothing')}</p>}
          <p class="meta sy-num" role="status">{enough ? t('space.enough', { total: size(total), n: num(picked.size) }) : t('space.more', { total: size(total), more: size(short - total) })}</p>
          <div class="sy-dialog__foot">
            <span class="toolbar__gap" />
            <button class="sy-btn label" type="button" onClick={() => q.resolve(null)}>{t('dialog.cancel')}</button>
            {q.canSave && <button class="sy-btn label" type="button" onClick={() => q.resolve('device')}>{t('space.toDevice')}</button>}
            <button class="sy-btn sy-btn--danger label" type="submit" disabled={!enough || busy || !picked.size}>{t('space.free')}</button>
          </div>
        </form>
      </div>
    </div>
  );
}
