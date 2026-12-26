// More live pieces for fun and local tools: play a sound file, read words aloud, log a game in two presses, photos of a collection. Not a module.
// A sound file is only opened, never copied or sent. Photos are made small and kept in the library.
import { html, useEffect, useRef, useState, app, toast, Icon } from '../ui/base.js';
import { saveFrom } from '../core/query.js';
import { today } from '../core/dates.js';
import { span } from './live-fun.js';

const row = 'display:flex;flex-wrap:wrap;gap:.5rem;align-items:center;margin:.5rem 0';
const small = 'color:var(--muted);font-size:.92rem;margin:.25rem 0';
const hide = 'position:absolute;width:1px;height:1px;opacity:0';

/** Plays a sound file from this device, with speed, skips, a sleep timer and marks to jump to. keep(seconds) gives rows that save your place. */
export function SoundPlayer({ label = 'Open a sound file', marks = [], speed = 1, from = 0, back = 15, ahead = 30, keep = null }) {
  const [f, setF] = useState(null); const [rate, setRate] = useState(speed); const [end, setEnd] = useState(null); const [left, setLeft] = useState(null); const el = useRef(null); const url = useRef(null);
  useEffect(() => () => { if (url.current) URL.revokeObjectURL(url.current); }, []);
  useEffect(() => { if (el.current) { el.current.playbackRate = rate; el.current.preservesPitch = true; } }, [rate, f]);
  useEffect(() => { if (!end) { setLeft(null); return undefined; } const tick = () => { const s = (end - Date.now()) / 1000; const a = el.current; if (s <= 0) { a?.pause(); if (a) a.volume = 1; setEnd(null); } else { if (a) a.volume = Math.min(1, Math.max(0.05, s / 20)); setLeft(Math.ceil(s)); } }; tick(); const t = setInterval(tick, 1000); return () => clearInterval(t); }, [end]);
  const open = (x) => { if (!x) return; if (url.current) URL.revokeObjectURL(url.current); url.current = URL.createObjectURL(x); setF({ name: x.name, url: url.current }); };
  const jump = (s) => { const a = el.current; if (a) a.currentTime = Math.max(0, Math.min(a.duration || 1e9, s)); };
  return html`<div class="live-sound" style="padding:.4rem .7rem;white-space:normal"><div style=${row}><label class="btn">${f ? 'Open another' : label}<input type="file" accept="audio/*,video/mp4,.m4a,.mp3,.ogg,.wav" onChange=${(e) => { open(e.target.files?.[0]); e.target.value = ''; }} style=${hide} /></label><span style=${small}>${f ? f.name : 'It plays here and stays on this device.'}</span></div>
    ${f && html`<audio ref=${el} controls src=${f.url} style="width:100%" onLoadedMetadata=${() => { if (el.current) { el.current.playbackRate = rate; if (from > 0 && from < el.current.duration) el.current.currentTime = from; } }} onError=${() => toast('This device can’t play that file. MP3 and M4A work almost everywhere.')}></audio>
    <div style=${row}><button onClick=${() => jump(el.current.currentTime - back)}>Back ${back} seconds</button><button onClick=${() => jump(el.current.currentTime + ahead)}>Ahead ${ahead} seconds</button>${keep && html`<button class="primary" onClick=${() => { try { saveFrom(app.store, { name: 'Save my place' }, keep(Math.floor(el.current.currentTime))); toast(`Saved your place at ${span(el.current.currentTime)}.`, { undo: true }); app.redraw(); } catch (e) { toast(e.message); } }}>Save my place</button>`}</div>
    <div class="pills" role="group" aria-label="Speed">${[...new Set([0.75, 1, 1.25, 1.5, 2, speed])].sort((a, b) => a - b).map((x) => html`<button aria-pressed=${rate === x} onClick=${() => setRate(x)}>${x}x</button>`)}</div>
    <div style=${row}><span style=${small}>${left ? `Stops in ${span(left)}` : 'Stop by itself after'}</span>${left ? html`<button onClick=${() => { setEnd(null); if (el.current) el.current.volume = 1; }}>Keep playing</button>` : [10, 20, 40].map((m) => html`<button onClick=${() => setEnd(Date.now() + m * 6e4)}>${m} minutes</button>`)}</div>
    ${marks.length > 0 && html`<p style=${small}>Jump to</p><div style=${row}>${marks.slice(0, 12).map((m) => html`<button onClick=${() => { jump(m.at); el.current.play().catch(() => {}); }}>${span(m.at)} ${m.label}</button>`)}</div>`}`}</div>`;
}

/** Reads words aloud with the voice this device already has. */
export function ReadAloud({ text, label = 'Read it aloud' }) {
  const [on, setOn] = useState(false); const can = typeof speechSynthesis !== 'undefined'; const stop = () => { speechSynthesis.cancel(); setOn(false); }; useEffect(() => () => { if (can) speechSynthesis.cancel(); }, [text]);
  if (!text) return null; if (!can) return html`<p style=${small}>This browser has no voice to read with.</p>`;
  const go = () => { speechSynthesis.cancel(); const l = text.match(/[^.!?\n]+[.!?]*/g)?.map((x) => x.trim()).filter(Boolean) ?? []; if (!l.length) return; l.forEach((x, i) => { const u = new SpeechSynthesisUtterance(x); u.rate = 0.95; if (i === l.length - 1) { u.onend = () => setOn(false); } u.onerror = (e) => { setOn(false); if (!/cancel|interrupt/.test(e.error ?? '')) toast('This device has no voice to read with. The words are on the page.'); }; speechSynthesis.speak(u); }); setOn(true); };
  return html`<div style=${`${row};padding:0 .7rem`}><button class="primary" onClick=${on ? stop : go}>${on ? 'Stop reading' : label}</button></div>`;
}

/** Two presses: the game, then who won. The people from the last time you played it come along. */
export function QuickPlay({ games }) {
  const s = app.store; const [id, setId] = useState(null); const g = games.find((x) => x.id === id); const [done, setDone] = useState(null);
  const save = (who) => { const win = who && g.people.find((p) => p.key === who); const rows = [{ table: 'GamePlays', set: { WorkID: g.id, PlayedDate: today(), Result: win ? 'Winner' : who === 'together' ? 'Won together' : 'Just played' } }, ...g.people.map((p, i) => ({ table: 'GamePlayPlayers', set: { GamePlayID: '@0', PersonID: p.id, PlayerName: p.id ? null : p.name, TurnOrder: i + 1, IsWinner: who === 'together' || p === win ? 1 : 0 } }))]; try { saveFrom(s, { name: 'Log a play' }, rows); setDone(`${g.name}, today${win ? `. ${win.name} won` : who === 'together' ? '. You won together' : ''}.`); toast(`Saved ${g.name} to the play log.`, { undo: true }); setId(null); app.redraw(); } catch (e) { toast(e.message); } };
  const tile = 'min-height:3.4rem;flex:1 1 9rem;justify-content:center;text-align:center';
  return html`<div class="live-quick" aria-live="polite" style="padding:.4rem .7rem;white-space:normal">${done && !g && html`<p style="font-weight:700;margin:.3rem 0">Saved: ${done}</p>`}${g ? html`<p style="font-weight:700;margin:.3rem 0">${g.name}: who won?</p><div style=${row}>${g.people.map((p) => html`<button key=${p.key} style=${tile} onClick=${() => save(p.key)}>${p.name}</button>`)}${g.together && html`<button style=${tile} onClick=${() => save('together')}>We won together</button>`}<button style=${tile} onClick=${() => save(null)}>Nobody, just played</button></div><div style=${row}><button onClick=${() => setId(null)}>Back to the games</button></div>` : html`<div style=${row}>${games.map((x) => html`<button key=${x.id} style=${tile} onClick=${() => setId(x.id)}>${x.name}</button>`)}</div>`}</div>`;
}

export async function shrink(file, most = 640) {
  const url = URL.createObjectURL(file); try { const im = await new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error('That file is not a photo this device can open.')); i.src = url; }); const k = Math.min(1, most / Math.max(im.width, im.height)); const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(im.width * k)); c.height = Math.max(1, Math.round(im.height * k)); const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(im, 0, 0, c.width, c.height); return c.toDataURL('image/jpeg', 0.75); } finally { URL.revokeObjectURL(url); }
}
export const photoOf = (s, table, key) => s.where('Attachments', (a) => a.EntityType === table && a.EntityKey === key && /^data:image\//.test(a.FileURL ?? '')).at(-1) ?? null;
/** Each piece with its photo beside its name and value. Adding a photo makes a small copy and keeps it with the piece. */
export function PhotoWall({ table, items }) {
  const s = app.store; const add = async (x, f) => { if (!f) return; try { const data = await shrink(f); saveFrom(s, { name: 'Add a photo' }, [{ table: 'Attachments', set: { EntityType: table, EntityKey: x.key, FileName: `${x.name}.jpg`, Name: `Photo of ${x.name}`, MediaType: 'image/jpeg', DocumentType: 'Photo', FileURL: data, SizeBytes: Math.round(data.length * 0.75) } }]); toast(`Photo kept with ${x.name}.`, { undo: true }); app.redraw(); } catch (e) { toast(e.message); } };
  return html`<ul style="list-style:none;margin:0;padding:.7rem;display:grid;gap:.8rem;grid-template-columns:repeat(auto-fill,minmax(9.5rem,1fr));white-space:normal">${items.map((x) => { const p = photoOf(s, table, x.key); return html`<li key=${x.key} style="border:1px solid var(--rule);border-radius:14px;overflow:hidden;background:var(--surface);display:flex;flex-direction:column">${p ? html`<img src=${p.FileURL} alt=${`Photo of ${x.name}`} style="width:100%;aspect-ratio:1;object-fit:cover;display:block" />` : html`<div style="aspect-ratio:2;display:grid;place-items:center;background:var(--sunk);color:var(--muted)"><${Icon} name="camera" size=${26} /></div>`}<div style="padding:.6rem;display:grid;gap:.25rem;flex:1;align-content:start"><b>${x.name}</b><span style=${small}>${x.value}</span>${x.url && html`<a href=${x.url} target="_blank" rel="noopener noreferrer">Recent sold prices</a>`}<label class="btn" style="margin-top:.3rem;justify-content:center">${p ? 'New photo' : 'Add a photo'}<input type="file" accept="image/*" aria-label=${`Photo of ${x.name}`} onChange=${(e) => { add(x, e.target.files?.[0]); e.target.value = ''; }} style=${hide} /></label></div></li>`; })}</ul>`;
}
