// A journal app's own ZIP file with its photos, and an entry you say instead of type. Not a module.
import { app, html, useState, toast, redraw, link, go } from '../ui/base.js';
import { saveFrom } from '../core/query.js';
import { Recorder, keepFile } from '../ui/files.js';
import { unzip } from './health-files.js';
import { shrink } from './live-more.js';
import { today } from '../core/dates.js';

const MOST = 60;
/** Which picture in the ZIP goes with an entry: journal apps name the files by the photo's own mark. */
export const pictureOf = (names, id) => { const w = String(id ?? '').toLowerCase(); return w.length > 5 ? names.find((n) => n.toLowerCase().split('/').at(-1).replace(/\.\w+$/, '') === w) ?? null : null; };
/** The entries files in a ZIP: JSON first, or else Markdown and text notes. */
export async function readFiles(file) {
  if (!/\.zip$/i.test(file.name) && file.type !== 'application/zip') return { texts: [await file.text()], files: [] };
  const files = (await unzip(file)).filter((f) => !/^__MACOSX|\/\._/.test(f.name)); const js = files.filter((f) => /\.json$/i.test(f.name)); const use = js.length ? js : files.filter((f) => /\.(md|txt)$/i.test(f.name)).slice(0, 3000); const texts = []; for (const f of use) texts.push(await new Response(await f.open()).text()); return { texts, files };
}
/** plan(text) gives { l, fresh, rows } for one file's words, ready for saveFrom. */
export function JournalFile({ plan }) {
  const [busy, setBusy] = useState(false); const [say, setSay] = useState('');
  const pick = async (e) => {
    const f = e.target.files?.[0]; e.target.value = ''; if (!f) return; setBusy(true); setSay('Reading it...'); let added = 0; let same = 0; let pics = 0; let missed = 0;
    try {
      const { texts, files } = await readFiles(f); const names = files.filter((x) => /\.(jpe?g|png|heic|webp|gif)$/i.test(x.name)).map((x) => x.name); if (!texts.length) throw new Error('No entries in that file. Pick the ZIP the journal app gave you.');
      const s = app.store; const todo = []; for (const t of texts) { const p = plan(t); if (!p) continue; same += p.l.length - p.fresh.length; if (!p.fresh.length) continue; const saved = s.wide ? s.wide(() => saveFrom(s, { name: 'Bring in a journal' }, p.rows)) : saveFrom(s, { name: 'Bring in a journal' }, p.rows); const mine = saved.filter((x) => x.table === 'JournalEntries'); added += mine.length; mine.forEach((x, i) => { for (const id of p.fresh[i].pics ?? []) { const n = pictureOf(names, id); if (n) todo.push({ e: x.row, n }); else missed++; } }); }
      for (const [i, x] of todo.entries()) { setSay(`Photo ${i + 1} of ${todo.length}...`); try { const b = await new Response(await files.find((y) => y.name === x.n).open()).blob(); const u = await shrink(new File([b], x.n.split('/').at(-1), { type: /png$/i.test(x.n) ? 'image/png' : 'image/jpeg' }), i < 400 ? 1400 : 900); s.save('Attachments', { FileName: x.n.split('/').at(-1), Name: x.e.Name || `Photo, ${x.e.EntryDate}`, DocumentType: 'Photo', MediaType: 'image/jpeg', FileURL: u, SizeBytes: Math.round(u.length * 0.75), EntityType: 'JournalEntries', EntityKey: x.e.Key, CapturedFrom: 'Upload' }); pics++; } catch { missed++; } if (i % MOST === MOST - 1) await new Promise((r) => { setTimeout(r, 0); }); }
      setSay(added ? `${added} ${added === 1 ? 'entry' : 'entries'} brought in${pics ? `, with ${pics} ${pics === 1 ? 'photo' : 'photos'}` : ''}.${same ? ` ${same} skipped: already here, or with no date.` : ''}${missed ? ` ${missed} ${missed === 1 ? 'photo' : 'photos'} could not be opened.` : ''}` : same ? 'Nothing new. Every entry is here already.' : 'No dated entries in that file.'); redraw();
    } catch (x) { setSay(x.message); } setBusy(false);
  };
  return html`<div class="zipf"><label class="btn">${busy ? 'Working...' : 'Open the app\'s ZIP file'}<input type="file" class="fhide" disabled=${busy} accept=".zip,.json,.md,.txt" onChange=${pick} /></label><p class="bnote" role="status">${say || 'Its photos come along. The file is read on this device and goes nowhere else.'}</p></div>`;
}
/** Say an entry out loud. The sound is sealed, and the words can be added now or later. */
export function SayIt({ journal, day, words }) {
  const keep = async (blob, secs, name) => {
    const s = app.store; const d = day || today(); const t = String(words ?? '').trim(); let e = null; const at = Date.now(); const a = await keepFile(blob, { FileName: name ?? `Entry ${d}.${/mp4|m4a/.test(blob.type) ? 'm4a' : /ogg/.test(blob.type) ? 'ogg' : 'webm'}`, Name: `Recording, ${d}`, DocumentType: s.t('Attachments').byName.get('DocumentType').options.includes('Audio') ? 'Audio' : 'Other', DurationSeconds: secs ?? null, TakenAt: at, CapturedFrom: 'Made in Seymour', FiledStatus: 'Filed', IsSensitive: 1 }, { label: 'Say it instead' });
    try { s.group('Say it instead', 'Add', () => { const j = journal ?? s.save('Journals', { Name: 'My days', JournalType: 'Daily' }).ID; e = s.save('JournalEntries', { JournalID: j, EntryDate: d, Name: t ? null : 'A recording', Content: t || null, WordCount: t ? t.split(/\s+/).length : 0, StartedFrom: s.t('JournalEntries').byName.get('StartedFrom').options.includes('Voice') ? 'Voice' : 'Blank' }); s.save('Attachments', { EntityType: 'JournalEntries', EntityKey: e.Key }, { id: a.ID }); }); } catch (x) { s.trash('Attachments', a.ID); throw x; }
    toast('It is in your journal.', { undo: true, action: { label: 'Open', run: () => go(link.row('JournalEntries', e)) } });
  };
  return html`<${Recorder} label="Record" keep="Keep it" onKeep=${keep} />`;
}
