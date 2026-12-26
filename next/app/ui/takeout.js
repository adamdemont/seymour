// Taking things out: a plain ZIP any program can open, and an encrypted copy into a folder you chose, such as one your cloud drive keeps in step.
import { html, useEffect, useState, app, Icon, toast, saveFile, redraw } from './base.js';
import * as vault from './vault.js';
import { blobOf, hasFile } from './files.js';
import { cell, zip } from '../core/docfile.js';
import { toTakeOut } from '../core/yours.js';
import { plainRow } from '../core/backup.js';
import { today } from '../core/dates.js';


const safe = (n) => String(n ?? '').normalize('NFC').replace(/[\\/:*?"<>|\u0000-\u001f]+/g, ' ').replace(/\.{2,}/g, ' ').replace(/\s+/g, ' ').trim().replace(/^\.+/, '').slice(0, 100) || 'File';
/** Names inside a ZIP, never the same twice. */
export const namer = () => { const had = new Set(); return (path) => { const m = /^(.*?)(\.[a-z0-9]{1,5})?$/i.exec(path); let p = path; for (let i = 2; had.has(p.toLowerCase()); i++) p = `${m[1]} ${i}${m[2] ?? ''}`; had.add(p.toLowerCase()); return p; }; };
/** The person just gave the password, so locked records go along under their own names. */
const openly = (s, f) => { const was = s.hideLocked; s.hideLocked = false; try { return f(); } finally { s.hideLocked = was; } };
const SKIP = new Set(['RecordChanges', 'ChangeBatches', 'Logs', 'LibraryLock', 'OutsideRequests', 'RecentSearches', 'CaptureHints']);
/** Every list with something of yours in it, as [name, csv]: a link shows the name of what it points to. */
export function plainLists(s) {
  const out = []; for (const [n, t] of s.tables) {
    if (SKIP.has(n)) continue; const rows = s.all(n).filter((r) => toTakeOut(s, t, r)); if (!rows.length) continue; const cols = t.columns.filter((c) => !/^(?:FileURL|Checksum)$/.test(c.name) && rows.some((r) => r[c.name] !== null && r[c.name] !== undefined && r[c.name] !== ''));
    const val = (r, c) => (c.references && r[c.name] ? s.title(c.references, s.get(c.references, r[c.name])) : /DATETIME/.test(c.type) && typeof r[c.name] === 'number' ? new Date(r[c.name]).toISOString() : c.type === 'BOOLEAN' ? (r[c.name] ? 'Yes' : 'No') : r[c.name]);
    out.push([`Lists/${n}.csv`, `\uFEFF${['ID', ...cols.map((c) => c.name)].map(cell).join(',')}\r\n${rows.map((r) => [r.ID, ...cols.map((c) => val(r, c))].map(cell).join(',')).join('\r\n')}`, rows.length]);
  } return out;
}
const ext = { 'image/jpeg': '.jpg', 'image/png': '.png', 'application/pdf': '.pdf', 'audio/webm': '.webm', 'audio/mp4': '.m4a', 'audio/mpeg': '.mp3' };
/** Files as [path, bytes], with the ones this device does not have listed apart. pathOf gives the folder. */
export async function filesOut(s, list, pathOf = () => '', say = () => {}) {
  const name = namer(); const out = []; const gone = []; const rows = []; let size = 0; for (const [i, a] of list.entries()) { if (i % 20 === 0) say(`File ${i + 1} of ${list.length}...`); const n = safe(a.Name || a.FileName); const end = /\.[a-z0-9]{1,5}$/i.exec(a.FileName ?? '')?.[0]; const at = [...String(pathOf(a) || '').split('/').filter(Boolean).map(safe), /\.[a-z0-9]{2,5}$/i.test(n) ? n : `${n}${/^data:image\/jpeg/.test(a.FileURL ?? '') ? '.jpg' : ext[a.MediaType] ?? end ?? ''}`].join('/'); const b = hasFile(a) ? await blobOf(a) : null; if (!b) { gone.push(a); rows.push([a, '']); continue; } size += b.size; if (size > 1.5e9) throw new Error('That is more than one ZIP can hold here. Take it in parts, by folder.'); const p = name(`Files/${at}`); out.push([p, new Uint8Array(await b.arrayBuffer())]); rows.push([a, p]); }
  const index = `\uFEFFFile,Name,Kind,Date,Notes,In this ZIP\r\n${rows.map(([a, p]) => [p || a.FileName, a.Name, a.DocumentType, a.DocumentDate, a.Description, p ? 'Yes' : 'No, this device does not have it'].map(cell).join(',')).join('\r\n')}`; return { files: out, gone, index };
}
export const readme = (day) => `Your Seymour library, ${day}.\r\n\r\nLists holds one spreadsheet for each kind of record. They open in Excel, Numbers, Google Sheets or LibreOffice.\r\nFiles holds your photos, papers and recordings. Files index.csv says what each one is.\r\nEverything.json holds every record the way Seymour keeps it.\r\n\r\nNothing in here is encrypted. Anyone who opens this ZIP can read it.\r\n`;
export function PlainZip() {
  const [busy, setBusy] = useState(null); const [p, setP] = useState(''); const [bad, setBad] = useState(false);
  const go = async (e) => { e.preventDefault(); if (busy) return; setBad(false); if (!(await vault.check(p))) { setBad(true); return; } setBusy('Working...'); await new Promise((r) => { setTimeout(r, 30); }); try { const s = app.store; const { lists, all } = openly(s, () => { const all1 = {}; for (const [n, d] of s.data) if (!SKIP.has(n)) { const t = s.t(n); const l = [...d.rows.values()].filter((r) => !r.TrashedAt && toTakeOut(s, t, r)).map((r) => plainRow(s, n, r.Key)); if (l.length) all1[n] = l; } for (const r of all1.Attachments ?? []) if (/^data:/.test(r.FileURL ?? '')) r.FileURL = 'In the Files folder'; return { lists: plainLists(s), all: all1 }; }); const f = await filesOut(s, s.all('Attachments').filter(hasFile), (a) => a.DocumentType ?? 'Other', setBusy); const day = today(); const b = zip([['Read me.txt', readme(day)], ...lists.map(([n, t]) => [n, t]), ['Everything.json', JSON.stringify(all)], ...(f.files.length ? [['Files index.csv', f.index], ...f.files] : [])]); const name = `Seymour ${day}, not encrypted.zip`; if (await saveFile(name, new Blob([b], { type: 'application/zip' }))) { s.save('LibraryExports', { ExportKind: 'Full export', FileName: name, ExportedAt: Date.now(), IsEncrypted: 0, FormatVersion: 'ZIP', SizeBytes: b.length, RecordCount: lists.reduce((x, l) => x + l[2], 0) }); toast(`Saved ${lists.length} lists and ${f.files.length} files.`); } setP(''); redraw(); } catch (x) { console.error(x); toast(x.message); } setBusy(null); };
  return html`<form onSubmit=${go}><p class="bnote">One ZIP with a spreadsheet for each list, and your files in folders. Other programs can open it, and so can anyone who finds it: it is not encrypted, and locked records are in it.</p><div class="opts"><label class="fld"><span>Your Seymour password</span><input type="password" autocomplete="current-password" value=${p} aria-invalid=${bad ? 'true' : undefined} onInput=${(e) => { setP(e.target.value); setBad(false); }} /></label></div>${bad && html`<p class="err" role="alert">That isn't it. Try again.</p>`}<button type="submit" disabled=${!!busy}><${Icon} name="folder-output" size=${17} /><span role="status">${busy ?? 'Save the ZIP'}</span></button></form>`;
}

/* ---------- A folder of your own ---------- */
const DB = 'seymour-folder'; const idb = () => new Promise((yes, no) => { const r = indexedDB.open(DB, 1); r.onupgradeneeded = () => r.result.createObjectStore('h'); r.onsuccess = () => yes(r.result); r.onerror = () => no(r.error); }); const use = async (mode, f) => { const d = await idb(); try { return await new Promise((yes, no) => { const t = d.transaction('h', mode); const q = f(t.objectStore('h')); t.oncomplete = () => yes(q.result); t.onerror = () => no(t.error); }); } finally { d.close(); } };
export const canFolder = () => typeof globalThis.showDirectoryPicker === 'function' && window.top === window;
/** Writes the text into the folder and keeps the last few copies there. Nothing else in the folder is touched. */
export async function writeCopy(dir, name, text, keep = 5) { const f = await dir.getFileHandle(name, { create: true }); const w = await f.createWritable(); await w.write(text); await w.close(); const old = []; for await (const k of dir.keys()) if (/^seymour-\d{4}-\d\d-\d\d\.seymour\.json$/.test(k)) old.push(k); old.sort(); for (const k of old.slice(0, Math.max(0, old.length - keep))) await dir.removeEntry(k); return old.length; }
/** password: what the copy is locked with. Shown only where the browser can write into a folder. */
export function FolderCopy({ password, ready }) {
  const [dir, setDir] = useState(null); const [busy, setBusy] = useState(false); useEffect(() => { if (canFolder()) use('readonly', (o) => o.get('dir')).then((d) => setDir(d ?? null)).catch(() => {}); }, []); if (!canFolder()) return null;
  const go = async (fresh) => { setBusy(true); try { let d = fresh ? null : dir; if (!d) { d = await globalThis.showDirectoryPicker({ mode: 'readwrite', id: 'seymour' }); await use('readwrite', (o) => o.put(d, 'dir')); setDir(d); } if (await d.requestPermission({ mode: 'readwrite' }) !== 'granted') throw new Error('The browser did not get leave to write there.'); const t = await vault.exportFile(password); const name = `seymour-${today()}.seymour.json`; await writeCopy(d, name, t); const s = app.store; const f = s.where('SyncFolders', (x) => x.Name === d.name)[0]; s.group('Saved a copy in a folder', 'Edit', () => { s.save('SyncFolders', { Name: d.name, Provider: f?.Provider ?? 'This computer', LastSyncedAt: Date.now(), UsedBytes: t.length }, { id: f?.ID ?? null }); s.save('LibraryExports', { ExportKind: 'Full export', FileName: name, ExportedAt: Date.now(), FormatVersion: '2', SizeBytes: t.length, KeptAtText: `Folder: ${d.name}` }); }); toast(`Saved in ${d.name}. The last five copies stay there.`); } catch (e) { if (e.name !== 'AbortError') toast(e.message); } setBusy(false); };
  return html`<button type="button" disabled=${!ready || busy} onClick=${() => go(false)}><${Icon} name="folder-output" size=${17} />${busy ? 'Working...' : dir ? `Save into ${dir.name}` : 'Save into a folder'}</button>${dir && html`<button type="button" class="tiny" disabled=${!ready || busy} onClick=${() => go(true)}>Another folder</button>`}`;
}
