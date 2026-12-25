// The weather tools that move: the radar, and the full-screen page for a tablet on the wall. A tool puts one in its `picture`.
import { app, html, useEffect, useRef, useState } from '../ui/base.js';
import { clock } from '../core/dates.js';
import { isSample } from '../core/starter.js';

const row = 'display:flex;flex-wrap:wrap;gap:.5rem;align-items:center;margin:.5rem 0'; const small = 'color:var(--muted);font-size:.92rem;margin:.25rem 0';
const time = (at) => new Date(at).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });

/** The nearest radar's last half hour or so, asked for by hand: it is a big picture. */
export function Radar({ place }) {
  const [r, setR] = useState(null); const [busy, setBusy] = useState(false); useEffect(() => () => { if (r?.url) URL.revokeObjectURL(r.url); }, [r]);
  const load = async () => {
    setBusy(true); try { const at = `${Math.round(place.Latitude * 100) / 100},${Math.round(place.Longitude * 100) / 100}`; const ask = app.live.ask; const p = (await ask.json('nws', `The radar nearest ${place.Name}`, `https://api.weather.gov/points/${at}`)).properties; const st = String(p?.radarStation ?? ''); if (!/^[A-Z0-9]{4}$/.test(st)) throw new Error('No radar covers that spot.'); const b = await ask.picture('nws', `The radar picture near ${place.Name}`, `https://radar.weather.gov/ridge/standard/${st}_loop.gif`); if (!/^image\//.test(b.type)) throw new Error('The radar did not send a picture. Try again in a few minutes.'); setR({ url: URL.createObjectURL(b), st, at: clock.now() }); } catch (e) { setR({ why: e.message }); } setBusy(false);
  };
  const off = isSample();
  return html`<div class="live-radar"><div style=${row}><button type="button" class="primary" disabled=${busy || off} onClick=${load}>${busy ? 'Getting the radar...' : r?.url ? 'Get the newest' : 'Show the radar'}</button><span style=${small}>${off ? 'Looking things up is off in the sample family.' : 'Asks the National Weather Service for a moving picture, about 1 to 3 megabytes.'}</span></div>
    <div aria-live="polite">${r?.why && html`<p class="warn">${r.why}</p>`}${r?.url && html`<figure style="margin:0"><img src=${r.url} alt=${`Moving radar map from station ${r.st}. Green is light rain, yellow and orange are heavier, red is very heavy.`} style="display:block;width:100%;max-width:600px;height:auto;border-radius:12px" /><figcaption style=${small}>Radar ${r.st}, asked for at ${time(r.at)}. Green is light, yellow and orange heavier, red very heavy. Snow looks lighter than it is. National Weather Service.</figcaption></figure>`}</div></div>`;
}

/** The big facts over the whole screen. The screen stays on, the numbers keep themselves fresh, and it dims from 10 at night to 6. */
export function WallScreen({ read }) {
  const [open, setOpen] = useState(false); const [, tick] = useState(0); const [awake, setAwake] = useState(null); const [bright, setBright] = useState(false); const el = useRef(null); const shut = () => { setOpen(false); setBright(false); if (document.fullscreenElement) document.exitFullscreen().catch(() => {}); };
  useEffect(() => {
    if (!open) return undefined; const back = document.activeElement; el.current?.focus(); el.current?.requestFullscreen?.().catch(() => {}); let lock = null; let gone = false; const hold = () => { if (!navigator.wakeLock) { setAwake(false); return; } navigator.wakeLock.request('screen').then((l) => { if (gone) l.release(); else { lock = l; setAwake(true); } }).catch(() => setAwake(false)); }; const seen = () => { if (document.visibilityState === 'visible') hold(); }; const left = () => { if (!document.fullscreenElement) setOpen(false); };
    hold(); document.addEventListener('visibilitychange', seen); document.addEventListener('fullscreenchange', left); const t = setInterval(() => tick((n) => n + 1), 3e4); return () => { gone = true; clearInterval(t); document.removeEventListener('visibilitychange', seen); document.removeEventListener('fullscreenchange', left); lock?.release().catch(() => {}); back?.focus?.(); };
  }, [open]);
  useEffect(() => { if (!bright) return undefined; const t = setTimeout(() => setBright(false), 2e4); return () => clearTimeout(t); }, [bright]);
  const r = open ? read() : null; const h = new Date(clock.now()).getHours(); const night = (h >= 22 || h < 6) && !bright;
  return html`<div><div style=${row}><button type="button" class="primary" onClick=${() => setOpen(true)}>Fill the screen</button><span style=${small}>The screen stays on, and it dims from 10 at night to 6 in the morning.</span></div>${open && html`<div ref=${el} class="wall-screen" role="dialog" aria-modal="true" aria-label="Weather for the wall" tabindex="-1" onClick=${() => setBright(true)} onKeyDown=${(e) => { if (e.key === 'Escape') shut(); else if (e.key !== 'Tab') setBright(true); }} style="position:fixed;inset:0;z-index:999;background:#0b1220;color:#f4f1e8;overflow:auto;display:flex;flex-direction:column;padding:clamp(1rem,4vw,3.5rem);box-sizing:border-box"><div style=${`flex:1;transition:opacity 1s;opacity:${night ? 0.3 : 1}`}>
    <p style="font-size:clamp(1.4rem,4vw,2.6rem);margin:0">${time(clock.now())}</p>${r.warn && html`<p style="font-size:clamp(1.2rem,3.4vw,2.2rem);background:#b3261e;color:#fff;padding:.4em .7em;border-radius:14px;display:inline-block;margin:.5em 0">${r.warn}</p>`}<p style="font-family:Fraunces,Georgia,serif;font-size:clamp(3rem,13vw,9rem);line-height:1.05;margin:.1em 0">${r.headline}</p>
    <dl style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,16rem),1fr));gap:1rem 2.5rem;margin:1.5rem 0">${(r.lines ?? []).map((l) => html`<div><dt style="opacity:.75;font-size:clamp(1rem,2vw,1.4rem)">${l.label}</dt><dd style="margin:0;font-size:clamp(1.3rem,3.2vw,2.3rem)">${l.value}</dd></div>`)}</dl></div>
    <div style="display:flex;gap:1rem;align-items:center;flex-wrap:wrap"><button type="button" style="background:#f4f1e8;color:#0b1220" onClick=${(e) => { e.stopPropagation(); shut(); }}>Close</button><span style="opacity:.75">${awake === false ? 'This browser lets the screen go dark. Change that in the tablet\'s own display settings.' : night ? 'Dimmed for the night. Touch to brighten it.' : ''}</span></div></div>`}</div>`;
}
