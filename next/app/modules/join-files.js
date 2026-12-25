// The box that puts a cover letter, photos and PDF files into one PDF to send. Not a module.
import { html, useState, app, toast, Icon } from '../ui/base.js';
import { give, pdfFile } from './paper.js';
import { CantJoin, join, picturePage } from './pdf-join.js';

const TOP = 60e6;
/** A photo as a JPEG no wider than a sheet needs, on a white ground. */
async function pageOf(blob) { const p = await createImageBitmap(blob); const k = Math.min(1, 2200 / Math.max(p.width, p.height)); const c = Object.assign(document.createElement('canvas'), { width: Math.round(p.width * k), height: Math.round(p.height * k) }); const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(p, 0, 0, c.width, c.height); const b = await new Promise((r) => { c.toBlob(r, 'image/jpeg', 0.85); }); return picturePage(new Uint8Array(await b.arrayBuffer()), c.width, c.height); }
/** A file kept inside Seymour, back as a file. The page's own rules do not let it fetch one. */
const held = (u) => { const [, type, b64, t] = /^data:([^;,]*)[^,]*?(;base64)?,([\s\S]*)$/.exec(u) ?? []; return new Blob([b64 ? Uint8Array.from(atob(t), (c) => c.charCodeAt(0)) : decodeURIComponent(t ?? '')], { type }); };
const isPdf = (b) => b.type === 'application/pdf' || /\.pdf$/i.test(b.name ?? '');
/** kept: files already in Seymour, as [{ name, url }]; cover: the words of the first page. */
export function JoinFiles({ cover, name, kept = [] }) {
  const [l, setL] = useState([]); const [busy, setBusy] = useState(false); const [bad, setBad] = useState(''); const all = [...kept.map((k) => ({ ...k, kept: true })), ...l];
  const add = (e) => { const f = [...e.target.files]; e.target.value = ''; setBad(''); setL((o) => [...o, ...f.map((x) => ({ name: x.name, blob: x }))].slice(0, 40)); };
  const make = async () => { setBusy(true); setBad(''); let at = 'The cover letter'; try { const out = [pdfFile(cover, name)]; let size = 0; for (const f of all) { at = f.name; const b = f.blob ?? held(f.url); size += b.size; if (size > TOP) throw new CantJoin('makes this too big. Make two smaller files.'); if (!isPdf(f.blob ?? b) && !/^image\//.test(b.type)) throw new CantJoin('is not a photo or a PDF. Save it as a PDF first.'); out.push(isPdf(f.blob ?? b) ? new Uint8Array(await b.arrayBuffer()) : await pageOf(b)); } at = 'The finished file'; const r = await join(out); if (await give(`${name.replace(/[^\p{L}\p{N}]+/gu, ' ').trim().slice(0, 60)}.pdf`, r.bytes, 'application/pdf')) toast(`One PDF, ${r.pages} pages.`); } catch (e) { if (!(e instanceof CantJoin)) console.error(e); setBad(`${at} ${e instanceof CantJoin ? e.message : 'could not be read. Take a photo of it instead.'}`); } setBusy(false); };
  return html`<div style="padding:.9rem;display:grid;gap:.6rem"><div class="sugb" style="flex-wrap:wrap"><label class="btn"><${Icon} name="file-input" size=${17} />Add photos or PDFs<input type="file" multiple accept="image/*,application/pdf" onChange=${add} style="position:absolute;opacity:0;width:1px;height:1px" /></label><button type="button" class="primary" disabled=${busy} onClick=${make}><${Icon} name="download" size=${16} />${busy ? 'Joining...' : `Make one PDF${all.length ? ` with ${all.length} ${all.length === 1 ? 'paper' : 'papers'}` : ''}`}</button></div>
    <p class="bnote">The cover letter comes first, then these in order. It all happens on this device.</p>${bad && html`<p class="warn" role="alert"><${Icon} name="triangle-alert" size=${18} /><span>${bad}</span></p>`}${all.length > 0 && html`<ol class="rows">${all.map((f, i) => html`<li class="row"><span class="rmain"><span class="rt">${f.name}</span></span>${!f.kept && html`<button type="button" class="tiny" aria-label=${`Take out ${f.name}`} onClick=${() => setL((o) => o.filter((_, j) => j !== i - kept.length))}>Take out</button>`}</li>`)}</ol>`}</div>`;
}
/** The files behind papers on file, where Seymour holds the file itself. */
export const heldFiles = (hits) => hits.filter((h) => h?.table === 'Attachments').map((h) => app.store?.get('Attachments', h.id)).filter((a) => /^data:(image\/|application\/pdf)/.test(a?.FileURL ?? '')).map((a) => ({ name: a.Name || a.FileName, url: a.FileURL }));
