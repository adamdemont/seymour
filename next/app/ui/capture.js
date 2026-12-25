// The camera, and reading what it sees: words in a photo, a store barcode, a car's VIN, or a Seymour label. Everything is read on this device.
// The camera opens only on a press, shows itself while it is on, and is let go the moment it is done, covered or left. A picture that is only read is not kept.
import { html, useEffect, useRef, useState, toast, Icon } from './base.js';
import { scriptURL } from './trusted.js';
import { rightCheck } from '../modules/health-bars.js';

const row = 'display:flex;flex-wrap:wrap;gap:.5rem;align-items:center;margin:.4rem 0';
/** May this page ask for the camera or microphone? The site's rules decide first, where the browser tells; then the browser asks the person. */
export const mayUse = (what) => { try { if (!navigator.mediaDevices?.getUserMedia) return false; const p = document.permissionsPolicy ?? document.featurePolicy; return p?.allowsFeature ? p.allowsFeature(what) : true; } catch { return false; } };
/** Why the camera or microphone did not open, in words that help. */
export const whyNot = (e, what = 'camera') => (e?.name === 'NotFoundError' ? `This device has no ${what}.` : e?.name === 'NotReadableError' ? `Another app is using the ${what}. Close it, then try again.` : `The ${what} is off for this page. Allow it in your browser's site settings, then try again.`);

/** Tools whose box of words can be filled from a photo of the paper. */
export const READS = { 'G01/manual': 'model', 'A01/stub-check': 'text', 'A03/scan': 'text', 'A04/reader': 'text', 'A04/scam': 'text', 'B01/scholarship-check': 'text', 'B02/listen': 'text', 'B02/note-cards': 'text', 'C03/quote': 'paper', 'C05/setlist': 'songs', 'C11/diary': 'program-text', 'D08/receipt': 'text', 'D09/explain': 'text', 'E07/line': 'text', 'E07/word': 'text', 'F02/check-a-dish': 'text', 'F02/read-a-recipe': 'text', 'F04/check-a-label': 'text', 'F05/explain-result': 'text', 'G03/receipt': 'text', 'G04/listing': 'paste', 'H01/compare': 'text', 'H01/read-it': 'text', 'I01/confirm': 'text', 'I03/read-flyer': 'text', 'I04/left': 'words', 'I04/type-it': 'words', 'K04/paper': 'text', 'K05/add': 'text', 'K06/black-out': 'text', 'L04/scam': 'text' };
/** Tools that want one thing out of the words: the model number on a label. */
export const modelIn = (t) => { const x = String(t ?? '').toUpperCase(); const near = /\bM(?:ODEL|OD|\/N)\b\.?\s*(?:NUMBER|NO|NUM|#)?\s*[.:#]*\s*([A-Z0-9][A-Z0-9\-/.]{3,23})/g; for (const m of x.matchAll(near)) { const v = m[1].replace(/[.\-/]+$/, ''); if (/\d/.test(v)) return v; } return null; };
export const PICKS = { 'G01/manual': [modelIn, 'No model number was clear in that photo. Look for the word Model on the label, and type what follows it.'] };
/** Tools with a box for the number under a barcode or on a car. */
export const SCANS = { 'C03/scan': ['list', 'store'], 'C05/pressing': ['q', 'store'], 'D08/scan': ['code', 'store'], 'F02/barcode': ['code', 'store'], 'F04/check-a-label': ['code', 'store'], 'F04/open-or-finish': ['code', 'store'], 'G03/receipt': ['upc', 'store'], 'G06/vin': ['vin', 'vin'] };
/** Fields of a form that a scan can fill. */
export const SCANFIELD = { VIN: 'vin', Barcode: 'store', UPC: 'store', ISBN13: 'store' };

/* ---------- The camera on the page ---------- */
/** Opens on its own press. onFrame(canvas) is asked a few times a second and ends it by giving true; onShot(blob) gets the picture someone takes. ghost: an older picture shown faintly on top. */
export function Camera({ label = 'Use the camera', icon = 'camera', hint = null, onFrame = null, onShot = null, ghost = null, facing = 'environment', most = 1600, cls = '' }) {
  const [on, setOn] = useState(false); const [busy, setBusy] = useState(false); const [faint, setFaint] = useState(45); const st = useRef(null); const v = useRef(null); const gone = useRef(false);
  const stop = () => { for (const t of st.current?.getTracks() ?? []) t.stop(); st.current = null; if (!gone.current) setOn(false); };
  useEffect(() => { gone.current = false; const away = () => { if (document.hidden) stop(); }; document.addEventListener('visibilitychange', away); return () => { gone.current = true; document.removeEventListener('visibilitychange', away); stop(); }; }, []);
  const start = async () => { setBusy(true); try { const s = await navigator.mediaDevices.getUserMedia({ audio: false, video: { facingMode: { ideal: facing }, width: { ideal: 1920 }, height: { ideal: 1080 } } }); if (gone.current) { for (const t of s.getTracks()) t.stop(); return; } st.current = s; setOn(true); } catch (e) { toast(whyNot(e)); } finally { if (!gone.current) setBusy(false); } };
  const grab = (size = most) => { const x = v.current; if (!x?.videoWidth) return null; const k = Math.min(1, size / Math.max(x.videoWidth, x.videoHeight)); const c = document.createElement('canvas'); c.width = Math.round(x.videoWidth * k); c.height = Math.round(x.videoHeight * k); c.getContext('2d', { willReadFrequently: true }).drawImage(x, 0, 0, c.width, c.height); return c; };
  useEffect(() => { if (!on || !v.current) return undefined; v.current.srcObject = st.current; v.current.play().catch(() => {}); if (!onFrame) return undefined; let off = false; let t = null; const look = async () => { if (off) return; const c = grab(1280); if (c) { try { if (await onFrame(c) && !off) { stop(); return; } } catch { /* the next look may do better */ } } if (!off) t = setTimeout(look, 250); }; t = setTimeout(look, 300); return () => { off = true; clearTimeout(t); }; }, [on]);
  const shoot = async () => { const c = grab(); if (!c) return; const b = await new Promise((ok) => { c.toBlob(ok, 'image/jpeg', 0.9); }); stop(); if (b) onShot(b); };
  if (!on) return html`<button type="button" class=${cls} disabled=${busy} onClick=${start}><${Icon} name=${icon} size=${17} />${busy ? 'Opening the camera...' : label}</button>`;
  return html`<div class="cam" role="group" aria-label="Camera"><div class="camv"><video ref=${v} muted playsinline autoplay aria-label="What the camera sees"></video>${ghost && html`<img src=${ghost} alt="" style=${{ opacity: faint / 100 }} />`}<span class="camon" role="status"><i aria-hidden="true"></i>Camera is on</span></div>${hint && html`<p class="bnote">${hint}</p>`}${ghost && html`<label class="camf"><span>How strongly the old picture shows</span><input type="range" min="0" max="90" value=${faint} onInput=${(e) => setFaint(Number(e.target.value))} /></label>`}<div style=${row}>${onShot && html`<button type="button" class="primary" onClick=${shoot}>Take the picture</button>`}<button type="button" onClick=${stop}>Turn the camera off</button></div></div>`;
}

/* ---------- Barcodes, VINs and labels ---------- */
let zx = null;
const zxing = () => (zx ??= Promise.all([import('zxing-wasm/reader'), import('zxing-wasm/reader/zxing_reader.wasm?url')]).then(([z, w]) => { z.prepareZXingModule({ overrides: { locateFile: (p, at) => (p.endsWith('.wasm') ? w.default : at + p) } }); return z; }).catch((e) => { zx = null; throw e; }));
const WANT = { store: [['ean_13', 'ean_8', 'upc_a', 'upc_e'], ['EANUPC']], vin: [['code_39', 'code_128', 'data_matrix', 'qr_code'], ['Code39', 'Code128', 'DataMatrix', 'QRCode']], label: [['qr_code'], ['QRCode']] };
/** What a read code means for this kind of box, or null when it is something else. A VIN never has I, O or Q; its 9th place is a check digit. */
export function meaning(kind, raw) {
  const t = String(raw ?? '').trim(); if (kind === 'label') return t || null; if (kind === 'vin') { const m = t.toUpperCase().match(/[A-HJ-NPR-Z0-9]{17}/g)?.find(vinFits); return m ?? null; }
  const d = t.replace(/\D/g, ''); return rightCheck(d) ? d.replace(/^0(?=\d{12}$)/, '') : null;
}
const VIN = { A: 1, B: 2, C: 3, D: 4, E: 5, F: 6, G: 7, H: 8, J: 1, K: 2, L: 3, M: 4, N: 5, P: 7, R: 9, S: 2, T: 3, U: 4, V: 5, W: 6, X: 7, Y: 8, Z: 9 }; const PLACE = [8, 7, 6, 5, 4, 3, 2, 10, 0, 9, 8, 7, 6, 5, 4, 3, 2];
export const vinFits = (v) => { if (!/^[A-HJ-NPR-Z0-9]{17}$/.test(v)) return false; const n = [...v].reduce((a, c, i) => a + (VIN[c] ?? Number(c)) * PLACE[i], 0) % 11; return v[8] === (n === 10 ? 'X' : String(n)); };
let native = null; const ownReader = async (kind) => { const D = globalThis.BarcodeDetector; if (!D) return null; native ??= await D.getSupportedFormats().catch(() => []); const f = WANT[kind][0].filter((x) => native.includes(x)); return f.length ? new D({ formats: f }) : null; };
/** Reads one code from a picture (a canvas or a file). The browser's own reader goes first; zxing (MIT, in Seymour's own files) reads where there is none. */
export async function readCode(pic, kind = 'store') {
  try { const d = await ownReader(kind); if (d) { const im = pic instanceof Blob ? await createImageBitmap(pic) : pic; const got = (await d.detect(im)).map((x) => meaning(kind, x.rawValue)).find(Boolean); if (got) return got; } } catch { /* the reader below tries too */ }
  const z = await zxing(); const src = pic instanceof Blob ? pic : pic.getContext('2d').getImageData(0, 0, pic.width, pic.height); return (await z.readBarcodes(src, { formats: WANT[kind][1], tryHarder: true, maxNumberOfSymbols: 4 })).filter((x) => x.isValid).map((x) => meaning(kind, x.text)).find(Boolean) ?? null;
}
const SAY = { store: ['Scan the barcode', 'Hold the barcode flat in the middle, in good light.', 'No barcode could be read. Fill the picture with it, flat and in good light, or type the numbers.'], vin: ['Scan the VIN', 'Point at the bar code on the sticker inside the driver\'s door.', 'No VIN could be read. Try the sticker inside the driver\'s door, or type the 17 letters and numbers.'], label: ['Scan a label', 'Point at the square code on the label.', 'No label could be read. Fill the picture with the square code, or pick it from the list.'] };
/** Points the camera at a code, or reads one from a photo. onCode(text) gets it. many: stay on for the next one, and say each. */
export function ScanCode({ kind = 'store', onCode, label = null, many = false }) {
  const [say, hint, none] = SAY[kind]; const last = useRef({}); const [n, setN] = useState(0);
  const see = async (c) => { const x = await readCode(c, kind); if (!x) return false; if (many) { if (last.current.x === x && Date.now() - last.current.at < 4000) { last.current.at = Date.now(); return false; } last.current = { x, at: Date.now() }; setN((k) => k + 1); } navigator.vibrate?.(80); onCode(x); return !many; };
  const file = async (e) => { const f = e.target.files?.[0]; e.target.value = ''; if (!f) return; try { const x = await readCode(f, kind); if (x) onCode(x); else toast(none); } catch { toast('That picture could not be read here. Type it instead.'); } };
  return html`<div class="scanb">${mayUse('camera') && html`<${Camera} label=${label ?? say} icon="scan-barcode" hint=${many ? `${hint} It stays on for the next one.${n ? ` ${n} read so far.` : ''}` : hint} onFrame=${see} />`}<label class="btn"><${Icon} name="camera" size=${17} />From a photo<input type="file" accept="image/*" aria-label=${`From a photo: ${kind === 'vin' ? 'a VIN' : kind === 'label' ? 'a label' : 'a barcode'}`} onChange=${file} class="fhide" /></label></div>`;
}

/* ---------- Words in a photo ---------- */
let started = null;
const reader = () => (started ??= (async () => {
  const T = (await import('tesseract.js/dist/tesseract.esm.min.js')).default; const home = new URL('ocr', document.baseURI).href; const Plain = globalThis.Worker; globalThis.Worker = function Worker(u, o) { return new Plain(scriptURL(u), o); }; // Tesseract makes its worker from a plain address; the browser's rule wants one from Seymour's own list.
  try { return await T.createWorker('eng', 1, { workerPath: `${home}/start.js`, corePath: `${home}/`, langPath: home, workerBlobURL: false }); } finally { globalThis.Worker = Plain; }
})().catch((e) => { started = null; throw e; }));
/** A photo as gray dots, the way up it was taken, big enough for small print and no bigger. */
async function flat(blob) { const im = await createImageBitmap(blob).catch(() => { throw new Error('That file is not a photo this device can open.'); }); const big = Math.max(im.width, im.height); const k = big > 2400 ? 2400 / big : big < 1000 ? 2 : 1; const c = document.createElement('canvas'); c.width = Math.round(im.width * k); c.height = Math.round(im.height * k); const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.filter = 'grayscale(1)'; x.drawImage(im, 0, 0, c.width, c.height); im.close(); return new Promise((ok) => { c.toBlob(ok, 'image/png'); }); }
/** Lines as a person would copy them: no blank runs, no lines that are only marks. */
export const tidyWords = (t) => String(t ?? '').replace(/\r/g, '').split('\n').map((l) => l.replace(/[ \t]+/g, ' ').trim()).filter((l) => !l || /[\p{L}\p{N}]/u.test(l)).join('\n').replace(/\n{3,}/g, '\n\n').trim();
/** The words in one or more photos, in order. Tesseract (Apache 2.0) reads them in a worker on this device; its files come from Seymour's own site once, about 7 MB. */
export async function wordsIn(files, step = () => {}) {
  const out = []; let photos = []; for (const f of files) { if (f.type !== 'application/pdf') { photos.push(f); continue; } const bytes = new Uint8Array(await f.arrayBuffer()); let t; let l = []; try { const m = await import('../modules/pdf-words.js'); t = tidyWords(await m.wordsInPdf(bytes)); if (!t) l = await m.picturesInPdf(bytes); } catch (e) { throw new Error(e?.constructor?.name === 'CantJoin' || /password/.test(e.message) ? `That PDF ${e.message}` : 'That PDF could not be read. Open it, copy the words, and paste them here.'); } if (t) out.push(t.slice(0, 400000)); else if (l.length) photos = [...photos, ...l]; else throw new Error('That PDF holds pictures of pages in a kind Seymour cannot read. Take a photo of the page instead.'); }
  for (const [i, p] of [...photos].entries()) { step(i + 1); const pic = await flat(p); let w; try { w = await reader(); } catch { throw new Error('The photo reader could not be loaded. Connect once, then it works without a connection.'); } out.push(tidyWords((await w.recognize(pic)).data?.text)); } return out.filter(Boolean).join('\n\n'); }
/** A button under a box for words: photos in, words out. The photos are not kept. */
export function PhotoWords({ onText, label = 'Read it from a photo or PDF' }) {
  const [busy, setBusy] = useState(null); const [note, setNote] = useState(null); const gone = useRef(false); useEffect(() => () => { gone.current = true; }, []);
  const take = async (l) => { if (!l.length) return; setNote(null); setBusy('Reading the photo...'); try { const t = await wordsIn(l.slice(0, 10), (n) => { if (!gone.current) setBusy(l.length > 1 ? `Reading photo ${n} of ${Math.min(10, l.length)}...` : 'Reading the photo...'); }); if (gone.current) return; if (t) { onText(t); setNote('Check the words against the paper. A photo can be misread, numbers above all.'); } else setNote('No words could be read. Take it straight on, close, in good light.'); } catch (e) { if (!gone.current) setNote(e.message); } if (!gone.current) setBusy(null); };
  return html`<div class="scanb"><label class=${`btn ${busy ? 'busy' : ''}`}><${Icon} name="camera" size=${17} />${busy ?? label}<input type="file" accept="image/*,application/pdf,.pdf" multiple disabled=${!!busy} aria-label=${label} class="fhide" onChange=${(e) => { const l = [...(e.target.files ?? [])]; e.target.value = ''; take(l); }} /></label>${mayUse('camera') && !busy && matchMedia('(pointer: fine)').matches && html`<${Camera} label="Use the camera" icon="video" hint="Hold the paper straight and close." onShot=${(b) => take([b])} />`}${note && html`<small role="status">${note}</small>`}</div>`;
}
