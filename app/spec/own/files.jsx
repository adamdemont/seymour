// Core > Files' own code (expert pass, December 19): "What can I shred?" — files past the date you
// chose to keep them until, ready for the Trash (with Undo; the Trash keeps them 30 days), and tax
// papers with no date yet, with the IRS's own periods to pick from. Nothing goes without your OK.
// December 20: files are kept in Seymour (app/file-store.js, on this device): scan pages with the
// camera into one PDF or add any file, open them from their card, and export them all as a zip
// with a folder for each kind and an index. The words on scanned pages are read on the device
// (app/ocr.js): they suggest the date and kind, and Find words in your files searches them.

import { useEffect, useState } from 'preact/hooks';
import { t } from '@core/catalog.js';
import { library } from '../../library.js';
import { addRecord, trashRecord, editRecord } from '@db/v2/records.js';
import { pagesToPdf } from '@core/pdf-pages.js';
import { safeName, uniqueNames } from '@core/takeout.js';
import { keepFile, keptFile, keptSums, openKept, isSum } from '../../file-store.js';
import { readText, firstDate, kindOf } from '../../ocr.js';
import { download } from '../../reading.js';
import { say } from '../../toast.jsx';
import { restoreRow } from '../../trash.js';
import { Icon } from '../../Icon.jsx';
import { useWords } from '../../words.js';
import { SummaryList } from '../../RecordsScreen.jsx';
import { Nothing, today, longDate } from '../Tools.jsx';

/** @typedef {import('../Tools.jsx').ToolProps} ToolProps */

/** Whether a value is a whole date (YYYY-MM-DD). @param {unknown} d */
const isDay = (d) => typeof d === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(d);
/** A date some whole years on (a year or a month counts from its end). @param {string} d @param {number} years */
const yearsOn = (d, years) => `${Number(d.slice(0, 4)) + years}${isDay(d) ? d.slice(4, 10) : '-12-31'}`;

/**
 * The IRS's periods for tax records ("How long should I keep records?"): 3 years after filing in
 * general, 6 if income went unreported by more than 25%, 7 for a loss from worthless securities or a
 * bad debt deduction; employment tax records 4 years.
 */
const IRS_YEARS = /** @type {const} */ ([3, 4, 6, 7]);

/** @param {ToolProps} p */
function Shred({ all }) {
  useWords('files');
  const rows = all.vault ?? [];
  const now = today();
  const past = rows.filter((r) => isDay(r.KeepUntilDate) && now > r.KeepUntilDate);
  const undated = rows.filter((r) => !r.KeepUntilDate && r.DocumentType === 'Tax form');
  const trash = async (/** @type {any} */ r) => {
    await library.change(trashRecord('Attachments', r.key, Date.now()));
    say(t('frame.files.trashed', { name: r.FileName }), () => restoreRow('Attachments', r.key), t('frame.undo'));
  };
  const keep = async (/** @type {any} */ r, /** @type {number} */ years) => {
    const from = /** @type {string} */ (r.DocumentDate ?? now);
    await library.change(editRecord('Attachments', r.key, { KeepUntilDate: yearsOn(from, years) }).changes);
    say(t('frame.files.keepSet', { name: r.FileName, date: longDate(yearsOn(from, years)) }));
  };
  if (!past.length && !undated.length) return <Nothing text={rows.length ? t('frame.files.nothingToShred') : t('frame.files.addFirst')} />;
  return (
    <>
      {past.length > 0 && (
        <SummaryList label={t('frame.files.canGo')} items={past.map((r) => ({
          key: r.key, title: r.FileName, meta: [r.DocumentType && t(`frame.files.o.DocumentType.${r.DocumentType}`), t('frame.files.keptUntil', { date: longDate(r.KeepUntilDate) })],
          action: { text: t('frame.files.toTrash'), icon: 'trash', run: () => trash(r) },
        }))} />
      )}
      {undated.length > 0 && (
        <>
          <h3 class="fr-toolsheet__h">{t('frame.files.taxUndated')}</h3>
          <p class="fr-hint">{t('frame.files.irsRule')}</p>
          <ul class="fr-toollinks__list">
            {undated.map((r) => (
              <li key={r.key} class="fr-toolfile">
                <span>{r.FileName}{r.DocumentDate ? ` (${r.DocumentDate})` : ''}</span>
                <span class="fr-toolletter__actions">
                  {IRS_YEARS.map((y) => <button key={y} type="button" class="fr-btn" onClick={() => keep(r, y)}>{t('frame.files.keepYears', { n: y })}</button>)}
                </span>
              </li>
            ))}
          </ul>
        </>
      )}
    </>
  );
}

const KINDS = /** @type {const} */ (['ID', 'Record', 'Receipt', 'Statement', 'Tax form', 'Policy', 'Contract', 'Medical', 'School', 'Manual', 'Photo', 'Letter', 'Other']);
/** The largest file kept (the browser's storage is shared with the rest of Seymour). */
const MAX_FILE = 100 * 1024 * 1024;
/** @param {File} f */
const tooLarge = (f) => f.size > MAX_FILE;
/** A scanned page's longest side, in pixels: sharp enough to read and print, small enough to sync. */
const PAGE_PX = 2200;
/** The most of a scan's words kept with it (about 8 dense pages; enough to find it by). */
const MAX_TEXT = 20000;
/** How many words a text has. @param {string} s */
const words = (s) => (s.match(/\S+/g) ?? []).length;

/** A photo as a JPEG page, turned upright and no bigger than PAGE_PX. @param {Blob} file @returns {Promise<import('@core/pdf-pages.js').Page>} */
async function pageOf(file) {
  const bmp = await createImageBitmap(file, /** @type {any} */ ({ imageOrientation: 'from-image' }));
  const scale = Math.min(1, PAGE_PX / Math.max(bmp.width, bmp.height));
  const width = Math.max(1, Math.round(bmp.width * scale));
  const height = Math.max(1, Math.round(bmp.height * scale));
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const g = /** @type {CanvasRenderingContext2D} */ (canvas.getContext('2d'));
  g.fillStyle = '#fff';
  g.fillRect(0, 0, width, height);
  g.drawImage(bmp, 0, 0, width, height);
  bmp.close?.();
  const blob = await new Promise((done, fail) => canvas.toBlob((b) => (b ? done(b) : fail(new Error('No JPEG'))), 'image/jpeg', 0.85));
  return { jpeg: new Uint8Array(await /** @type {Blob} */ (blob).arrayBuffer()), width, height };
}

/** A file's name without its extension, as a starting name. @param {string} n */
const bare = (n) => n.replace(/\.[^.]+$/, '').trim();

// Scan pages with the camera (or pick photos) into one PDF, or add any files as they are.
/** @param {ToolProps} p */
function Scan({ close }) {
  useWords('files');
  const [pages, setPages] = useState(/** @type {File[]} */ ([]));
  const [others, setOthers] = useState(/** @type {File[]} */ ([]));
  const [name, setName] = useState('');
  const [kind, setKind] = useState('');
  const [date, setDate] = useState('');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  // The words on the photographed pages, read on the device while the rest is filled in.
  const [text, setText] = useState('');
  const [reading, setReading] = useState(/** @type {{ done: number, of: number } | null} */ (null));
  const [unread, setUnread] = useState(false);
  useEffect(() => {
    if (!pages.length) { setText(''); setReading(null); return undefined; }
    let live = true;
    setReading({ done: 0, of: pages.length });
    setUnread(false);
    readText(pages, (done) => { if (live) setReading({ done, of: pages.length }); })
      .then((words) => {
        if (!live) return;
        setText(words);
        const day = firstDate(words);
        const k = kindOf(words);
        if (day) setDate((d) => d || day);
        if (k) setKind((was) => was || k);
      })
      .catch(() => { if (live) setUnread(true); })
      .finally(() => { if (live) setReading(null); });
    return () => { live = false; };
  }, [pages]);
  const take = (/** @type {FileList | null} */ list, /** @type {boolean} */ camera) => {
    const files = [...(list ?? [])];
    const tooBig = files.filter(tooLarge);
    setProblem(tooBig.length ? t('frame.files.sc.tooBig', { name: tooBig[0].name }) : '');
    const ok = files.filter((f) => !tooLarge(f));
    const photos = ok.filter((f) => camera && /^image\//.test(f.type));
    const rest = ok.filter((f) => !photos.includes(f));
    if (photos.length) setPages((p) => [...p, ...photos]);
    if (rest.length) setOthers((o) => [...o, ...rest]);
    if (!name && ok[0]) setName(photos.length ? t('frame.files.sc.scanName', { date: longDate(today()) }) : bare(ok[0].name));
  };
  const save = async () => {
    setBusy(true);
    setProblem('');
    try {
      const now = Date.now();
      /** @type {any[]} */ const changes = [];
      const row = (/** @type {string} */ fileName, /** @type {{ sum: string, size: number, type: string }} */ kept, /** @type {string} */ words = '') => {
        const made = addRecord('Attachments', { FileName: fileName, MediaType: kept.type, SizeBytes: kept.size, Checksum: kept.sum,
          DocumentType: kind || null, DocumentDate: date || null, RowTab: 'files.vault' }, now);
        // The scan's words go in its Description, longer than a typed one may be (Find words in your files).
        const put = made.changes.find((c) => c.o === 'put');
        if (words && put) /** @type {any} */ (put).v = { .../** @type {any} */ (put).v, Description: words.slice(0, MAX_TEXT) };
        changes.push(...made.changes);
      };
      if (pages.length) {
        const pdf = pagesToPdf(await Promise.all(pages.map(pageOf)), { title: name });
        const kept = await keepFile(new Blob([/** @type {any} */ (pdf)], { type: 'application/pdf' }));
        row(`${safeName(name || t('frame.files.sc.scan'))}.pdf`, kept, text);
      }
      for (const f of others) {
        const kept = await keepFile(f);
        row(others.length === 1 && !pages.length && name ? `${safeName(name)}${/\.[^.]+$/.exec(f.name)?.[0] ?? ''}` : f.name, kept);
      }
      if (!changes.length) return;
      await library.change(changes);
      say(t('frame.files.sc.saved', { n: changes.filter((c) => c.o === 'put').length }));
      close();
    } catch (e) {
      setProblem(/QuotaExceeded/i.test(String(/** @type {any} */ (e)?.name ?? e)) ? t('frame.files.sc.full') : t('frame.files.sc.failed'));
    } finally {
      setBusy(false);
    }
  };
  const n = (pages.length ? 1 : 0) + others.length; // files kept: the pages make one PDF
  return (
    <div class="fr-toolform">
      <div class="fr-toolbtns">
        <label class="fr-btn fr-btn--primary fr-file"><Icon name="camera" />{t('frame.files.sc.camera')}
          <input type="file" accept="image/*" capture="environment" multiple class="sy-visually-hidden" onChange={(e) => { const i = /** @type {HTMLInputElement} */ (e.currentTarget); take(i.files, true); i.value = ''; }} />
        </label>
        <label class="fr-btn fr-file"><Icon name="upload" />{t('frame.files.sc.choose')}
          <input type="file" multiple class="sy-visually-hidden" onChange={(e) => { const i = /** @type {HTMLInputElement} */ (e.currentTarget); take(i.files, false); i.value = ''; }} />
        </label>
      </div>
      <p class="fr-hint">{t('frame.files.sc.how')}</p>
      {pages.length > 0 && <p class="fr-hint" role="status">{t('frame.files.sc.pages', { n: pages.length })}</p>}
      {others.length > 0 && <p class="fr-hint" role="status">{t('frame.files.sc.files', { names: others.map((f) => f.name).join(', ') })}</p>}
      {reading && <p class="fr-hint" role="status">{t('frame.files.sc.reading', { n: reading.done + 1, of: reading.of })}</p>}
      {!reading && text && <p class="fr-hint" role="status">{t('frame.files.sc.read', { n: words(text) })}</p>}
      {!reading && unread && <p class="fr-hint" role="status">{t('frame.files.sc.unread')}</p>}
      {n > 0 && (
        <>
          <div class="fr-formfield">
            <label class="fr-label" for="fr-sc-name">{t('frame.files.sc.name')}</label>
            <input id="fr-sc-name" class="fr-input" maxLength={200} value={name} onInput={(e) => setName(/** @type {HTMLInputElement} */ (e.currentTarget).value)} />
          </div>
          <div class="fr-toolgrid">
            <div class="fr-formfield">
              <label class="fr-label" for="fr-sc-kind">{t('frame.files.f.DocumentType')}</label>
              <select id="fr-sc-kind" class="fr-input" value={kind} onChange={(e) => setKind(/** @type {HTMLSelectElement} */ (e.currentTarget).value)}>
                <option value="">{t('frame.files.sc.anyKind')}</option>
                {KINDS.map((k) => <option key={k} value={k}>{t(`frame.files.o.DocumentType.${k}`)}</option>)}
              </select>
            </div>
            <div class="fr-formfield">
              <label class="fr-label" for="fr-sc-date">{t('frame.files.f.DocumentDate')}</label>
              <input id="fr-sc-date" class="fr-input" type="date" value={date} onInput={(e) => setDate(/** @type {HTMLInputElement} */ (e.currentTarget).value)} />
            </div>
          </div>
          <p class="fr-toolletter__actions">
            <button type="button" class="fr-btn fr-btn--primary" disabled={busy} onClick={save}><Icon name="save" />{busy ? t('frame.files.sc.saving') : t('frame.files.sc.save', { n })}</button>
            <button type="button" class="fr-btn" disabled={busy} onClick={() => { setPages([]); setOthers([]); setName(''); }}><Icon name="undo" />{t('frame.files.sc.startOver')}</button>
          </p>
        </>
      )}
      {problem && <p class="fr-toolwarn" role="alert">{problem}</p>}
      <p class="fr-hint">{t('frame.files.sc.where')}</p>
    </div>
  );
}


/** A line of a file's words around the first word searched for. @param {string} text @param {string} word */
function around(text, word) {
  const at = text.toLowerCase().indexOf(word);
  if (at < 0) return '';
  const from = Math.max(0, at - 50);
  return `${from > 0 ? '…' : ''}${text.slice(from, at + word.length + 70).replace(/\s+/g, ' ').trim()}…`;
}

// Find words in your files: their names and the words read from scans, searched on the device.
/** @param {ToolProps} p */
function Find({ all }) {
  useWords('files');
  const [q, setQ] = useState('');
  const rows = all.vault ?? [];
  const wanted = q.toLowerCase().split(/\s+/).filter(Boolean);
  const hits = wanted.length ? rows.filter((r) => { const hay = `${r.FileName ?? ''}\n${r.Description ?? ''}`.toLowerCase(); return wanted.every((w) => hay.includes(w)); }) : [];
  const open = async (/** @type {any} */ r) => { if (!(await openKept(r))) say(t('frame.files.notHere')); };
  return (
    <div class="fr-toolform">
      <div class="fr-formfield">
        <label class="fr-label" for="fr-files-find">{t('frame.files.fd.words')}</label>
        <input id="fr-files-find" class="fr-input" type="search" autoComplete="off" maxLength={200} value={q} onInput={(e) => setQ(/** @type {HTMLInputElement} */ (e.currentTarget).value)} />
      </div>
      {wanted.length > 0 && <p class="fr-hint" role="status">{t('frame.files.fd.count', { n: hits.length })}</p>}
      {hits.length > 0 && (
        <SummaryList label={t('frame.files.fd.found')} items={hits.slice(0, 50).map((r) => ({
          key: r.key, title: r.FileName,
          meta: [r.DocumentType && t(`frame.files.o.DocumentType.${r.DocumentType}`), r.DocumentDate && longDate(r.DocumentDate), around(String(r.Description ?? ''), wanted[0])],
          action: isSum(r.Checksum) ? { text: t('frame.files.open'), icon: 'ext', run: () => open(r) } : undefined,
        }))} />
      )}
      <p class="fr-hint">{t('frame.files.fd.how')}</p>
    </div>
  );
}

/** CSV cell. @param {unknown} v */
const cell = (v) => { const s = String(v ?? ''); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s; };

// Every file kept in Seymour as one zip: a folder for each kind and index.csv listing them all.
/** @param {ToolProps} p */
function Export({ all }) {
  useWords('files');
  const rows = all.vault ?? [];
  const [busy, setBusy] = useState(false);
  const [missing, setMissing] = useState(/** @type {number | null} */ (null));
  const make = async () => {
    setBusy(true);
    try {
      const [{ makeZip }, here] = await Promise.all([import('@core/zip-write.js'), keptSums()]);
      const now = Date.now();
      const unique = uniqueNames();
      /** @type {import('@core/zip-write.js').ZipEntry[]} */ const files = [];
      const index = [['File', 'Name', 'Kind', 'Person', 'Date', 'Keep until', 'Bytes', 'SHA-256', 'Where it was'].join(',')];
      let gone = 0;
      for (const r of rows) {
        const folder = safeName(r.DocumentType ? t(`frame.files.o.DocumentType.${r.DocumentType}`) : t('frame.files.ex.noKind'));
        const blob = isSum(r.Checksum) && here.has(r.Checksum) ? await keptFile(r.Checksum) : null;
        const path = blob ? unique(`${folder}/${safeName(r.FileName, 'file')}`) : '';
        if (blob) files.push({ name: path, data: blob, store: true, modified: Number(r.UpdatedAt) || now });
        else if (isSum(r.Checksum)) gone += 1;
        index.push([path || (isSum(r.Checksum) ? t('frame.files.ex.notHere') : r.FileURL ?? ''), r.FileName, r.DocumentType, r.PersonIDName, r.DocumentDate, r.KeepUntilDate, r.SizeBytes, r.Checksum, r.OriginalLocation].map(cell).join(','));
      }
      files.unshift({ name: 'index.csv', data: `${index.join('\n')}\n`, modified: now });
      download(`Seymour files ${today()}.zip`, await makeZip(files, { now }), 'application/zip');
      setMissing(gone);
    } finally {
      setBusy(false);
    }
  };
  if (!rows.length) return <Nothing text={t('frame.files.ex.none')} />;
  return (
    <>
      <p class="fr-hint">{t('frame.files.ex.what', { n: rows.length })}</p>
      <p class="fr-toolletter__actions"><button type="button" class="fr-btn fr-btn--primary" disabled={busy} onClick={make}><Icon name="download" />{busy ? t('frame.files.ex.making') : t('frame.files.ex.make')}</button></p>
      {missing != null && <p class="fr-hint" role="status">{missing ? t('frame.files.ex.someMissing', { n: missing }) : t('frame.files.ex.done')}</p>}
    </>
  );
}

/** @type {import('../modules.js').OwnCode} */
export default {
  tabs: {
    vault: { tab: { actions: [{
      id: 'open', icon: 'ext', label: 'frame.files.open', primary: true, when: (r) => isSum(r.Checksum),
      run: async (r) => { if (!(await openKept(r))) say(t('frame.files.notHere')); return []; },
    }] } },
  },
  tools: {
    scan: { Sheet: Scan, icon: 'camera', uses: [] },
    keep: { Sheet: Shred, icon: 'scissors', when: (all) => (all.vault ?? []).length > 0 },
    find: { Sheet: Find, icon: 'search', uses: [], when: (all) => (all.vault ?? []).length > 0 },
    export: { Sheet: Export, icon: 'download', uses: [], when: (all) => (all.vault ?? []).length > 0 },
  },
};
