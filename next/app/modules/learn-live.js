// Live pieces for study and work tools: a clock that rings, answers copied one at a time, and a picture changed to another kind. Not a module.
import { html, useEffect, useRef, useState, app, toast, saveFile, saveSetting, Icon } from '../ui/base.js';

const small = 'color:var(--muted);font-size:.92rem;margin:.25rem 0'; const row = 'display:flex;flex-wrap:wrap;gap:.5rem;align-items:center;margin:.5rem 0'; const pad = 'padding:.4rem .7rem;white-space:normal';

function ring() { try { const c = new (window.AudioContext ?? window.webkitAudioContext)(); [0, 0.5, 1].forEach((d) => { const o = c.createOscillator(); const g = c.createGain(); o.frequency.value = 660; g.gain.setValueAtTime(0.12, c.currentTime + d); g.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + d + 0.45); o.connect(g).connect(c.destination); o.start(c.currentTime + d); o.stop(c.currentTime + d + 0.45); }); setTimeout(() => c.close(), 2500); return true; } catch { return false; } }
/** Counts down to a time already saved, and rings once when it comes. */
export function StudyBell({ ends, off }) {
  const [now, setNow] = useState(Date.now()); const rang = useRef(Date.now() >= ends); const left = ends - now;
  useEffect(() => { rang.current = Date.now() >= ends; const t = setInterval(() => setNow(Date.now()), 500); return () => clearInterval(t); }, [ends]);
  useEffect(() => { if (left <= 0 && !rang.current) { rang.current = true; ring(); toast(`Time is up. Take ${off} minutes off.`); } });
  const a = Math.abs(left); return html`<div style=${pad}><p role="timer" style="font-size:2.4rem;font-weight:700;margin:.2rem 0;font-variant-numeric:tabular-nums">${left < 0 ? '+' : ''}${Math.floor(a / 6e4)}:${String(Math.floor((a % 6e4) / 1e3)).padStart(2, '0')}</p><div style=${row}><span style=${small}>${left < 0 ? 'Over your time. That is fine.' : 'It rings when time is up, while this page is open.'}</span><button type="button" onClick=${() => { if (!ring()) toast('This browser would not play a sound.'); }}><${Icon} name="bell" size=${17} />Try the sound</button></div></div>`;
}

/** Each answer with its own Copy button, and a check on the ones already used. list: [[label, value]] */
export function CopyEach({ list }) {
  const [done, setDone] = useState(() => new Set()); useEffect(() => setDone(new Set()), [list.map((x) => x.join()).join('|')]);
  const copy = async (label, value) => { try { await navigator.clipboard.writeText(String(value)); setDone((d) => new Set([...d, label])); } catch { toast('Copying is turned off in this browser. Press and hold the words instead.'); } };
  return html`<ul style="list-style:none;margin:0;padding:.3rem .7rem">${list.map(([label, value]) => html`<li key=${label} style="display:flex;gap:.6rem;align-items:center;justify-content:space-between;border-bottom:1px solid var(--rule);padding:.35rem 0;white-space:normal"><span style="min-width:0;overflow-wrap:anywhere"><small style=${small}>${label}</small><br />${value}</span><button type="button" onClick=${() => copy(label, value)} aria-label=${`Copy ${label}`}><${Icon} name=${done.has(label) ? 'check' : 'clipboard-copy'} size=${17} />${done.has(label) ? 'Copied' : 'Copy'}</button></li>`)}</ul>`;
}

const KINDS = { 'JPEG, for email and forms': ['image/jpeg', 'jpg'], 'PNG, for drawings and screenshots': ['image/png', 'png'], 'WebP, for web pages': ['image/webp', 'webp'] };
/** A picture opened from this device, changed on this device, and saved back to it. */
export function PictureTurn() {
  const [f, setF] = useState(null); const [kind, setKind] = useState(Object.keys(KINDS)[0]); const [wide, setWide] = useState(0); const [busy, setBusy] = useState(false);
  const make = async () => {
    setBusy(true); try {
      const p = await createImageBitmap(f); const k = wide ? Math.min(1, wide / Math.max(p.width, p.height)) : 1; const c = Object.assign(document.createElement('canvas'), { width: Math.max(1, Math.round(p.width * k)), height: Math.max(1, Math.round(p.height * k)) }); const x = c.getContext('2d'); const [type, end] = KINDS[kind]; if (type === 'image/jpeg') { x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); } x.drawImage(p, 0, 0, c.width, c.height);
      const b = await new Promise((ok) => { c.toBlob(ok, type, 0.88); }); if (!b || b.type !== type) throw new Error('kind'); const name = `${f.name.replace(/\.[^.]+$/, '') || 'picture'}.${end}`; saveFile(name, b); toast(`Saved ${name}, ${c.width} by ${c.height}, ${b.size > 1e6 ? `${(b.size / 1e6).toFixed(1)} MB` : `${Math.max(1, Math.round(b.size / 1e3))} KB`}.`);
    } catch (e) { toast(e.message === 'kind' ? 'This browser cannot make that kind. Pick JPEG or PNG.' : 'This browser cannot open that picture. iPhone HEIC photos open in Safari.'); } setBusy(false);
  };
  return html`<div style=${pad}><b>A picture</b><p style=${small}>Change its kind or make it smaller. The place and camera details hidden in a photo are left out of the new file.</p><div style=${row}><label class="btn">${f ? 'Open another' : 'Open a picture'}<input type="file" accept="image/*" onChange=${(e) => { const x = e.target.files?.[0]; e.target.value = ''; if (x) setF(x); }} style="position:absolute;width:1px;height:1px;opacity:0" /></label>${f && html`<span>${f.name}</span>`}</div>
    ${f && html`<div style=${row}><label>Into <select value=${kind} onChange=${(e) => setKind(e.target.value)}>${Object.keys(KINDS).map((k) => html`<option key=${k}>${k}</option>`)}</select></label><label>Longest side <select value=${wide} onChange=${(e) => setWide(Number(e.target.value))}><option value="0">Keep the size</option>${[2400, 1600, 1080, 600].map((n) => html`<option key=${n} value=${n}>${n} pixels</option>`)}</select></label><button type="button" class="primary" disabled=${busy} onClick=${make}>${busy ? 'Working' : 'Save the new picture'}</button></div>`}</div>`;
}

/** Puts one learner's text size, spacing, line guide, page color and motion on every page of this device, and reads a line aloud at their speed. */
export function UseHere({ set, line }) {
  const size = !set.TextSizePercent ? null : set.TextSizePercent >= 128 ? '21' : set.TextSizePercent >= 110 ? '18' : '16'; const theme = { Cream: 'paper', Blue: 'sky', Green: 'greenhouse', Dark: 'night' }[set.PageTint] ?? null;
  const wide = [0, 4, 8, 12].findLast((n) => (set.LetterSpacingPercent ?? 0) >= n) ?? 0; const tall = [150, 170, 200].findLast((n) => (set.LineSpacingPercent ?? 150) >= n) ?? 150;
  const use = () => { saveSetting('letter-spacing', String(wide), 'Space between letters'); saveSetting('line-spacing', String(tall), 'Space between lines'); saveSetting('line-guide', set.HasLineGuide ? 'on' : 'off', 'Line guide'); if (size) saveSetting('text-size', size, 'Text size'); if (theme) saveSetting('theme', theme, 'Theme'); if (set.HasReducedMotion) saveSetting('motion', 'off', 'Motion'); app.restyle?.(); toast('Every page uses it now. Text size and colors changes it back.'); };
  const read = () => { if (typeof speechSynthesis === 'undefined') { toast('This browser has no voice to read with.'); return; } speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(line); u.rate = Math.max(0.5, Math.min(1.5, (set.ReadAloudSpeedPercent ?? 100) / 100)); speechSynthesis.speak(u); };
  return html`<div style=${pad}><p style=${{ margin: '.3rem 0', padding: '.6rem .8rem', borderRadius: '10px', fontSize: `${set.TextSizePercent ?? 100}%`, lineHeight: (set.LineSpacingPercent ?? 150) / 100, letterSpacing: `${(set.LetterSpacingPercent ?? 0) / 100}em`, background: { Cream: '#f6eedc', Blue: '#e4ecf4', Green: '#e4ecdc', Gray: '#e8e8e8', Dark: '#20242a' }[set.PageTint] ?? 'var(--sunk)', color: set.PageTint === 'Dark' ? '#eceae6' : set.PageTint && set.PageTint !== 'None' ? '#1c1a19' : 'inherit' }}>${line}</p><div style=${row}><button type="button" onClick=${read}><${Icon} name="volume-2" size=${17} />Read it to me</button><button type="button" class="primary" onClick=${use}>Use this look on every page</button></div></div>`;
}
