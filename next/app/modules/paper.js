// Clean pages from plain text: a look on the screen, a true Word file and a PDF to save, print or send. Used for résumés, letters, records and lists.
import { html, copy, saveFile, toast, Icon, Blur, veiled } from '../ui/base.js';
import { plainText } from '../core/registry.js';
import { docx, pdf, canPdf } from '../core/docfile.js';

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const isHead = (s) => s.length > 2 && s.length < 60 && s === s.toUpperCase() && /[A-Z]{3}/.test(s) && !/[|@]/.test(s);
/** Reads our own plain text into parts: name, headings, lines, bullets. */
export function parts(text) {
  const out = []; const l = String(text ?? '').split('\n');
  l.forEach((raw, i) => { const s = raw.trim(); if (!s) { out.push({ k: 'gap' }); return; } if (/^[-•] /.test(s)) { out.push({ k: 'li', s: s.slice(2) }); return; } if (isHead(s)) { out.push({ k: out.some((p) => p.k !== 'gap') ? 'h2' : 'h1', s }); return; } out.push({ k: 'p', s, first: !l[i - 1]?.trim() || isHead(l[i - 1].trim()) }); });
  return out;
}
const CSS = 'body{font:11pt/1.4 Calibri,Arial,sans-serif;color:#000;max-width:7.2in;margin:0.6in auto}h1{font-size:20pt;margin:0 0 2pt}h2{font-size:11.5pt;border-bottom:1px solid #666;margin:12pt 0 4pt;letter-spacing:.04em}p{margin:0 0 2pt}ul{margin:2pt 0 4pt 18pt;padding:0}li{margin:0 0 2pt}.g{height:6pt}@page{margin:.6in}';
/** The whole page as a file any browser or word processor opens. */
export function pageFile(text, title = 'Page') {
  let body = ''; let open = false; const l = parts(text); const heads = l.some((p) => p.k === 'h2');
  l.forEach((p, i) => { if (p.k === 'li' && !open) { body += '<ul>'; open = true; } if (p.k !== 'li' && open) { body += '</ul>'; open = false; } if (p.k === 'gap') body += '<div class="g"></div>'; else if (p.k === 'li') body += `<li>${esc(p.s)}</li>`; else if (p.k === 'p') body += `<p>${heads && p.first && l[i + 1]?.k !== 'gap' && l[i + 1] ? `<strong>${esc(p.s)}</strong>` : esc(p.s)}</p>`; else body += `<${p.k}>${esc(p.s)}</${p.k}>`; });
  return `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"><title>${esc(title)}</title><style>${CSS}</style></head><body>${body}${open ? '</ul>' : ''}</body></html>`;
}
/** Gives the person a file. Inside Claude the page asks first; anywhere else the browser saves it. */
export async function give(name, data, type = 'text/plain') {
  if (window.claude?.use) return saveFile(name, data);
  try { const u = URL.createObjectURL(new Blob([data], { type })); const a = document.createElement('a'); a.href = u; a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 9000); toast(`Saved ${name}.`); return true; } catch { if (typeof data === 'string') return copy(data); toast('This browser would not save the file. Copy the words instead.'); return false; }
}
const file = (name, ext) => `${String(name).replace(/[^\p{L}\p{N}]+/gu, ' ').trim().slice(0, 60)}.${ext}`;
const WORD = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
/** The parts with the first line of each entry in bold, as the page on screen shows it. */
export function fileParts(text) { const l = parts(text); const heads = l.some((p) => p.k === 'h2'); while (l.at(-1)?.k === 'gap') l.pop(); return l.map((p, i) => (p.k === 'p' ? { ...p, bold: heads && !!p.first && !!l[i + 1] && l[i + 1].k !== 'gap' } : p)); }
export const wordFile = (text, title) => docx(fileParts(text), title);
export const pdfFile = (text, title) => pdf(fileParts(text), title);
const canSend = () => !window.claude?.use && !!navigator.canShare && navigator.maxTouchPoints > 0;
/** Hands a finished file to the phone's own Share sheet: email, a message, a job site's app. A PDF where the phone takes one. */
async function send(name, text) {
  const make = (ext, bytes, type) => new File([bytes], file(name, ext), { type }); const l = [canPdf(fileParts(text)) && make('pdf', pdfFile(text, name), 'application/pdf'), make('docx', wordFile(text, name), WORD)].filter(Boolean); const f = l.find((x) => navigator.canShare({ files: [x] }));
  if (!f) { toast('This phone will not take the file from here. Save it, then attach it.'); return; } try { await navigator.share({ files: [f], title: name }); } catch (e) { if (e.name !== 'AbortError') toast('It was not sent. Save the file, then attach it.'); }
}
/** The file buttons alone, for a row that has its own. */
export const FileButtons = ({ name, text }) => html`${canSend() && html`<button type="button" class="primary" onClick=${() => send(name, text)}><${Icon} name="share-2" size=${16} />Send the file</button>`}<button type="button" onClick=${() => give(file(name, 'docx'), wordFile(text, name), WORD)}><${Icon} name="file-text" size=${16} />Save for Word</button>${canPdf(fileParts(text)) ? html`<button type="button" onClick=${() => give(file(name, 'pdf'), pdfFile(text, name), 'application/pdf')}><${Icon} name="download" size=${16} />Save a PDF</button>` : html`<button type="button" onClick=${() => give(file(name, 'html'), pageFile(text, name), 'text/html')}><${Icon} name="printer" size=${16} />Save a page to print</button>`}`;
const Buttons = ({ name, text, more }) => html`<div class="sugb"><${FileButtons} name=${name} text=${text} />${more}</div>`;
/** Under a result that already shows its text: the two file buttons. */
export const pageButtons = (name, text) => html`<${Buttons} name=${name} text=${text} />`;
/** The finished page as it will look on paper, with copy and file buttons. */
export function pageView(name, text, code = null) {
  const l = parts(text); const heads = l.some((p) => p.k === 'h2');
  return html`<div style=${{ padding: '.9rem' }}><${Buttons} name=${name} text=${text} more=${html`<button type="button" onClick=${() => copy(text)}><${Icon} name="copy" size=${16} />Copy the words</button>`} />
    <div style=${{ background: '#fff', color: '#111', border: '1px solid var(--rule)', borderRadius: '4px', padding: 'clamp(1rem, 4vw, 2.2rem)', marginTop: '.8rem', maxWidth: '46rem', lineHeight: 1.42, overflowWrap: 'anywhere' }}><${Blur} on=${veiled(text, code)}>${l.map((p, i) => (p.k === 'gap' ? html`<div style=${{ height: '.5rem' }} />` : p.k === 'h1' ? html`<div style=${{ fontSize: '1.55rem', fontWeight: 700 }}>${p.s}</div>` : p.k === 'h2' ? html`<div style=${{ fontWeight: 700, letterSpacing: '.04em', borderBottom: '1px solid #777', margin: '.5rem 0 .3rem' }}>${p.s}</div>` : p.k === 'li' ? html`<div style=${{ display: 'flex', gap: '.5rem', paddingLeft: '.5rem' }}><span aria-hidden="true">•</span><span>${p.s}</span></div>` : html`<div style=${{ fontWeight: heads && p.first && l[i + 1] && l[i + 1].k !== 'gap' ? 700 : 400 }}>${p.s}</div>`))}<//></div></div>`;
}
/** One button that saves a contact file, a calendar file or a spreadsheet. */
export const fileButton = (label, name, data, type) => html`<div class="sugb"><button type="button" onClick=${() => give(name, data, type)}><${Icon} name="download" size=${16} />${label}</button></div>`;
export const csv = (cols, rows) => [cols, ...rows].map((r) => r.map((x) => { const s = String(x ?? ''); const t = /^[=+@]|^-(?![\d.])/.test(s) ? `'${s}` : s; return /[",\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t; }).join(',')).join('\r\n');
/** Shows these tools' finished words as a page with copy, Word and print buttons. names: { toolKey: 'File name' }. A tool can name its own file with fileName. */
export function asPages(mod, names) {
  for (const t of mod.tools) { const n = names[t.key]; if (!n) continue; const run = t.run; t.run = (v, c) => { const { text, fileName, ...r } = run.call(t, v, c) ?? {}; return !text ? r : r.picture ? { ...r, text } : { ...r, pictureName: 'Page', picture: pageView(fileName ?? n, plainText(text), mod.code) }; }; }
  return mod;
}
