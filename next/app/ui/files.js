// Your own recordings and other files too big to sit in a row. Each is sealed with your library's key (library/library.js, putFile) and named by a random number,
// so what lies on the device shows neither what it is nor what it belongs to. Public things that can be downloaded again (podcast episodes, modules/on-air.js) are not sealed.
import { html, useEffect, useRef, useState, app, toast, Icon } from './base.js';
import { uuid } from '../core/store.js';
import * as vault from './vault.js';
import { mayUse, whyNot } from './capture.js';

/** What the FileURL of a sealed file says, so a person reading the row understands it. */
export const SEALED = 'On this device, encrypted'; export const BIG = 60e6;
export const idOf = (a) => `file-${a.Key}`; const LOCKED = 'locked-';
export const isSealed = (a) => a?.FileURL === SEALED;
const dataOf = (u) => { const m = /^data:([^;,]*)[^,]*;base64,([\s\S]*)$/.exec(u ?? ''); return m ? new Blob([Uint8Array.from(atob(m[2]), (c) => c.charCodeAt(0))], { type: m[1] }) : null; };
/** The bytes behind an Attachments row, wherever they are kept, or null when this device does not have them. */
export async function blobOf(a) { if (!a) return null; if (!isSealed(a)) return dataOf(a.FileURL); const b = await vault.getFile(idOf(a)).catch(() => null); return b && new Blob([b], { type: a.MediaType ?? '' }); }
export const hasFile = (a) => isSealed(a) || /^data:/.test(a?.FileURL ?? '');
/** Seals a file, then adds its Attachments row with whatever else belongs to the same step. more(row) gives rows to save with it: [{ table, id, set }]. Returns the row. */
export async function keepFile(blob, set, { label = 'Keep a file', more = () => [] } = {}) {
  if (!blob?.size) throw new Error('That file is empty.'); if (blob.size > BIG) throw new Error('That file is over 60 MB. Keep a shorter one, or leave it where it is.');
  const s = app.store; const key = uuid(); await vault.putFile(idOf({ Key: key }), new Uint8Array(await blob.arrayBuffer()));
  try { return s.group(label, 'Add', () => { const row = s.save('Attachments', { ...set, FileURL: SEALED, SizeBytes: blob.size, MediaType: blob.type || set.MediaType || null }, { key }); for (const x of more(row)) s.save(x.table, x.set, { id: x.id ?? null }); return row; }); } catch (e) { await vault.dropFile(idOf({ Key: key })).catch(() => {}); throw e; }
}
/** The same for a sound listed in OfflineCopies instead: gives the name to write there. */
export async function sealSound(blob) { if (!blob?.size) throw new Error('That file is empty.'); if (blob.size > BIG) throw new Error('That recording is over 60 MB. Keep a shorter one.'); const name = LOCKED + uuid(); await vault.putFile(name, new Uint8Array(await blob.arrayBuffer())); return name; }
export const isLocked = (name) => String(name ?? '').startsWith(LOCKED);
export async function openSound(name, type = '') { const b = await vault.getFile(name).catch(() => null); return b && new Blob([b], { type }); }
/** Files whose row is gone for good leave the device too. A row in the Trash keeps its file. Runs a while after opening, and never when part of the library could not be read. */
export async function tidyFiles({ wait = 5000 } = {}) {
  const s = app.store; if (!s || app.ui.damaged) return 0; const alone = (id) => { const names = new Set(s.where('OfflineCopies', (o) => !o.TrashedAt || o.TrashedAt > Date.now() - 864e5, { trashed: true }).map((o) => o.FileName)); return isLocked(id) ? !names.has(id) : id.startsWith('file-') && !s.byKey('Attachments', id.slice(5)); };
  const l = (await vault.fileIds()).filter(alone); if (!l.length) return 0; await new Promise((r) => { setTimeout(r, wait); }); let n = 0; if (app.store !== s) return 0; for (const id of l) if (alone(id)) { await vault.dropFile(id); n++; } return n; // Looked at twice: another window may be saving the row right now.
}
/** Goes up when files came from your other device. */
export const came = { n: 0 };
/** A web address for a blob, for as long as the piece that uses it is on screen. One that was missing is looked for again when files came; one that is open stays as it is. */
export function useBlob(get, deps) { const [x, set] = useState({ url: null, done: false }); const n = useRef(0); if (!x.url) n.current = came.n; useEffect(() => { let u = null; let off = false; set({ url: null, done: false }); Promise.resolve(get()).then((b) => { if (off) return; if (b) u = URL.createObjectURL(b); set({ url: u, done: true }); }).catch(() => { if (!off) set({ url: null, done: true }); }); return () => { off = true; if (u) URL.revokeObjectURL(u); }; }, [...deps, n.current]); return x; }
/** Plays a kept recording. */
export function Player({ at }) { const { url, done } = useBlob(() => blobOf(at), [at.Key, at.FileURL]); return url ? html`<audio controls src=${url} aria-label=${at.Name ?? at.FileName} style="width:100%"></audio>` : done ? html`<p class="bnote">This recording is not on this device. If your devices keep in step, it comes by itself. A saved copy of your library has it, too.</p>` : null; }

/* ---------- Recording ---------- */
/** May this page use the microphone itself? Where it may not, the phone's own recorder or a file does the job. */
export const canRecord = () => !!globalThis.MediaRecorder && mayUse('microphone');
const mmss = (n) => `${Math.floor(n / 60)}:${String(n % 60).padStart(2, '0')}`; const hide = 'position:absolute;width:1px;height:1px;opacity:0'; const row = 'display:flex;flex-wrap:wrap;gap:.5rem;align-items:center;margin:.5rem 0';
/** The microphone for one recording: { can, on, secs, start, stop }. It opens on a press, is let go as soon as it stops, and never outlives the piece that asked. */
export function useMic(onDone) {
  const [on, setOn] = useState(false); const [secs, setSecs] = useState(0); const rec = useRef(null); const gone = useRef(false); const done = useRef(onDone); done.current = onDone; const stop = () => { try { if (rec.current?.state !== 'inactive') rec.current?.stop(); } catch { /* not recording */ } };
  useEffect(() => { gone.current = false; return () => { gone.current = true; stop(); }; }, []); useEffect(() => { if (!on) return undefined; const from = Date.now(); const t = setInterval(() => setSecs(Math.round((Date.now() - from) / 1000)), 500); return () => clearInterval(t); }, [on]);
  const start = async () => {
    let st; try { st = await navigator.mediaDevices.getUserMedia({ audio: true }); } catch (e) { toast(whyNot(e, 'microphone')); return false; } const off = () => { for (const t of st.getTracks()) t.stop(); }; if (gone.current) { off(); return false; }
    try { const m = new MediaRecorder(st, { audioBitsPerSecond: 48000 }); const parts = []; let n = 0; const from = Date.now(); m.ondataavailable = (e) => { if (e.data.size) parts.push(e.data); n += e.data.size; if (n > BIG * 0.95) stop(); }; m.onstop = () => { off(); if (gone.current) return; setOn(false); if (parts.length) done.current(new Blob(parts, { type: (m.mimeType || 'audio/webm').split(';')[0] }), Math.round((Date.now() - from) / 1000)); }; m.start(5000); rec.current = m; setSecs(0); setOn(true); return true; } catch { off(); toast('This browser would not record. Open a file from your own recorder.'); return false; }
  };
  return { can: canRecord(), on, secs, start, stop };
}
/** One recording: made here when the page may listen, with the phone's recorder otherwise, or an open file. onKeep(blob, seconds, name) saves it. */
export function Recorder({ label = 'Record', keep = 'Keep it', onKeep, note = null }) {
  const [got, setGot] = useState(null); const [busy, setBusy] = useState(false); const el = useRef(null); useEffect(() => () => { if (got) URL.revokeObjectURL(got.url); }, [got]);
  const take = (b, n = null, name = null) => setGot({ blob: b, url: URL.createObjectURL(b), secs: n, name }); const { on, secs, start, stop } = useMic(take);
  const save = async () => { setBusy(true); const d = Number.isFinite(el.current?.duration) ? Math.round(el.current.duration) : got.secs; try { await onKeep(got.blob, d, got.name); setGot(null); app.redraw(); } catch (e) { toast(e.message); } setBusy(false); };
  const pick = (words, cap) => html`<label class="btn">${words}<input type="file" accept="audio/*,.m4a,.mp3,.ogg,.wav" capture=${cap ? 'user' : undefined} style=${hide} onChange=${(e) => { const f = e.target.files?.[0]; e.target.value = ''; if (f) take(f, null, f.name); }} /></label>`; const own = canRecord();
  return html`<div style="padding:.4rem .7rem;white-space:normal">${got ? html`<audio ref=${el} controls src=${got.url} aria-label="What you just recorded" style="width:100%"></audio><div style=${row}><button type="button" class="primary" disabled=${busy} onClick=${save}>${busy ? 'Keeping it...' : keep}</button><button type="button" onClick=${() => setGot(null)}>Start over</button></div>` : on ? html`<div style=${row}><span class="micon" role="status"><i aria-hidden="true"></i>Microphone is on</span><span role="timer" aria-label="Recording for">${mmss(secs)}</span><button type="button" class="primary" onClick=${stop}>Stop</button></div>` : html`<div style=${row}>${own ? html`<button type="button" onClick=${start}><${Icon} name="mic" size=${17} />${label}</button>` : pick(label, true)}${pick('Open a recording', false)}</div>`}<p class="bnote">${own ? '' : 'On a phone, Record opens its own recorder. On a computer, record with any app and open the file. '}${note ?? 'It is encrypted with your library.'}</p></div>`;
}
