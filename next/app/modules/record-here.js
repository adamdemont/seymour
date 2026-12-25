// Recording inside the tools that need it: a practice, a talk with someone older, your answer to an interview question, and a word in another language. Not a module.
// The microphone opens on a press and is let go when it stops. What is kept is sealed with the library (ui/files.js); saying a word back is never kept.
import { html, useEffect, useRef, useState, app, toast, Icon } from '../ui/base.js';
import { today } from '../core/dates.js';
import { Player, Recorder, hasFile, keepFile, useMic } from '../ui/files.js';

const row = 'display:flex;flex-wrap:wrap;gap:.5rem;align-items:center;margin:.5rem 0'; const pad = 'padding:.4rem .7rem;white-space:normal'; const small = 'color:var(--muted);font-size:.92rem;margin:.25rem 0';
const end = (b) => (/mp4|m4a/.test(b.type) ? 'm4a' : /ogg/.test(b.type) ? 'ogg' : /mpeg/.test(b.type) ? 'mp3' : /wav/.test(b.type) ? 'wav' : 'webm');
/** Seals a recording with the record it belongs to. more(row) gives what else to save in the same step. */
export const keepSound = (blob, secs, name, { table, key, title, more }) => keepFile(blob, { EntityType: table, EntityKey: key, FileName: name ?? `${title}.${end(blob)}`, Name: title, DocumentType: 'Audio', DurationSeconds: secs ?? null, TakenAt: Date.now(), CapturedFrom: name ? 'Upload' : 'Made in Seymour', IsSensitive: 1 }, { label: 'Keep a recording', more });

/** A practice with no sound yet: record it, or open the file from a phone. */
export const PracticeSound = ({ session }) => html`<${Recorder} key=${session.ID} label="Record yourself" keep="Keep it with this practice" onKeep=${async (b, secs, name) => { await keepSound(b, secs, name, { table: 'PracticeSessions', key: session.Key, title: `Practice, ${session.PracticeDate}`, more: (a) => [{ table: 'PracticeSessions', id: session.ID, set: { RecordingAttachmentID: a.ID } }] }); toast('Kept with that practice, encrypted.', { undo: true }); }} />`;

/** The sound of a talk: played when it is here, recorded when it is not. Someone who said no is not recorded. */
export function TalkSound({ talk, title }) {
  const s = app.store; const a = talk.AudioAttachmentID ? s.get('Attachments', talk.AudioAttachmentID) : null; if (hasFile(a)) return html`<div style=${pad}><${Player} key=${a.Key} at=${a} /></div>`; if (talk.ConsentGiven === 'No') return null;
  const keep = async (b, secs, name) => { await keepSound(b, secs, name, { table: 'OralHistories', key: talk.Key, title, more: (x) => [{ table: 'OralHistories', id: talk.ID, set: { AudioAttachmentID: x.ID, ...(secs ? { DurationMinutes: Math.max(1, Math.round(secs / 60)) } : {}), ...(talk.Status === 'Planned' || !talk.Status ? { Status: 'Recorded', InterviewDate: today() } : {}) } }] }); toast('The talk is kept, encrypted.', { undo: true }); };
  return html`<${Recorder} label="Record the talk" keep="Keep the talk" onKeep=${keep} note="Ask them first. Keep this page open while you talk, up to about two and a half hours. It is encrypted with your library." />`;
}

/** Say a word after the voice, then hear both. Nothing is kept. */
export function SayBack({ items, lang }) {
  const [i, setI] = useState(0); const [got, setGot] = useState(null); const el = useRef(null); const voice = typeof speechSynthesis !== 'undefined'; const mic = useMic((b) => setGot(URL.createObjectURL(b))); const x = items[Math.min(i, items.length - 1)]; useEffect(() => () => { if (got) URL.revokeObjectURL(got); }, [got]); useEffect(() => { setI(0); setGot(null); }, [items.map((q) => q.key).join()]);
  const say = (then) => { if (!voice) return; speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(x.front); if (lang) u.lang = lang; u.rate = 0.85; if (then) u.onend = then; speechSynthesis.speak(u); }; const both = () => { const mine = () => { const a = el.current; if (a) { a.currentTime = 0; a.play().catch(() => {}); } }; if (voice) say(mine); else mine(); }; const to = (n) => { setGot(null); setI((i + n + items.length) % items.length); };
  if (!mic.can) return html`<p style=${`${pad};${small}`}>This browser does not let a page listen, so compare by ear: play the word, then say it.</p>`;
  return html`<div style=${pad}><p style="font-size:1.35rem;font-weight:700;margin:.3rem 0" lang=${lang ?? undefined}>${x.front}</p>${x.back && html`<p style=${small}>${x.back}</p>`}<div style=${row}>${voice && html`<button type="button" onClick=${() => say()}><${Icon} name="volume-2" size=${17} />Hear it</button>`}${mic.on ? html`<span class="micon" role="status"><i aria-hidden="true"></i>Microphone is on</span><button type="button" class="primary" onClick=${mic.stop}>Stop</button>` : html`<button type="button" class=${got ? '' : 'primary'} onClick=${() => { setGot(null); globalThis.speechSynthesis?.cancel(); mic.start(); }}><${Icon} name="mic" size=${17} />${got ? 'Say it again' : 'Say it'}</button>`}${got && html`<button type="button" class="primary" onClick=${both}><${Icon} name="play" size=${17} />Hear both</button>`}${items.length > 1 && !mic.on && html`<button type="button" onClick=${() => to(1)}>Next word</button>`}</div>${got && html`<audio ref=${el} controls src=${got} aria-label="You, just now" style="width:100%"></audio>`}<p style=${small}>${i + 1} of ${items.length}. Your voice stays on this page and is not kept.</p></div>`;
}
