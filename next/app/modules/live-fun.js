// Live pieces for the entertainment tools: things that tick, listen, speak, roll or open a file. A tool puts one in its `picture`.
// Nothing here is saved unless a button says so, and sound from the microphone never leaves the page.
import { whyNot } from '../ui/capture.js';
import { html, useEffect, useRef, useState, app, toast, saveFile } from '../ui/base.js';
import { saveFrom } from '../core/query.js';
import { careful } from './typed.js';

const row = 'display:flex;flex-wrap:wrap;gap:.5rem;align-items:center;margin:.5rem 0';
const big = 'font-family:Fraunces,Georgia,serif;font-size:clamp(2.4rem,8vw,4.2rem);line-height:1.05;font-variant-numeric:tabular-nums;margin:.2rem 0';
const small = 'color:var(--muted);font-size:.92rem;margin:.25rem 0';
const slab = 'width:100%;display:block;text-align:center;border-radius:18px;background:var(--surface)';
const pad = (x) => String(x).padStart(2, '0');
/** Minutes and seconds. The invisible joiner keeps the screen from reading 23:22 as a time of day. */
export const span = (s) => { const n = Math.max(0, Math.floor(s)); return n >= 3600 ? `${Math.floor(n / 3600)}:${pad(Math.floor((n % 3600) / 60))}:${pad(n % 60)}` : `${Math.floor(n / 60)}:${pad(n % 60)}\u2060`; };
/** True while the made-up family is loaded. Example text is only filled in then, so it can't be saved into a real library. */
export const isSample = (s) => !!s.byKey('People', 'p-rowan') && !!s.byKey('People', 'p-newt');
/** Wraps a module's tools. A number box with words in it is left out, said so, and never saved. `file` adds Open the file; `download` adds Save as a file. */
export function steady(mod) {
  for (const t of mod.tools) {
    const run = t.run;
    t.run = (v0, ctx) => {
      const v = { ...v0 }; const off = [];
      for (const f of Array.isArray(t.fields) ? t.fields : []) if ((f.type === 'number' || f.type === 'money') && typeof v[f.key] === 'string') { const n = Number(v[f.key].replace(/[$,\s]/g, '')); if (v[f.key].trim() && Number.isFinite(n)) v[f.key] = n; else { if (v[f.key].trim()) off.push(f.label); v[f.key] = null; } }
      const r = { ...(run(v, ctx) ?? {}) }; if (t.file && !r.picture) r.picture = html`<${OpenFile} tool=${t.key} ...${t.file} />`; if (t.download && r.text && !r.picture) r.picture = html`<${Download} name=${t.download} text=${r.text} />`;
      if (off.length) { r.warn = `${off.join(' and ')}: type a number.${r.warn ? ` ${r.warn}` : ''}`; delete r.save; } return r;
    };
  }
  return careful(mod);
}

let ac = null; const audio = () => { ac ??= new (window.AudioContext ?? window.webkitAudioContext)(); if (ac.state === 'suspended') ac.resume(); return ac; };
function beep(hz, at, len = 0.05, loud = 0.5, shape = 'square') { const a = audio(); const o = a.createOscillator(); const g = a.createGain(); o.type = shape; o.frequency.value = hz; g.gain.setValueAtTime(loud, at); g.gain.exponentialRampToValueAtTime(0.0008, at + len); o.connect(g); g.connect(a.destination); o.start(at); o.stop(at + len + 0.02); }
/** Keeps the screen on while something runs, where the browser allows it. */
function useAwake(on) {
  useEffect(() => {
    if (!on || !navigator.wakeLock) return undefined; let lock = null; let gone = false; const get = () => navigator.wakeLock.request('screen').then((l) => { if (gone) l.release(); else lock = l; }).catch(() => {}); const back = () => { if (document.visibilityState === 'visible') get(); };
    get(); document.addEventListener('visibilitychange', back); return () => { gone = true; document.removeEventListener('visibilitychange', back); lock?.release().catch(() => {}); };
  }, [on]);
}
/** Seconds that keep counting while on, right even when the tab was asleep. */
function useClock() {
  const [run, setRun] = useState(null); const kept = useRef(0); const [, tick] = useState(0); useEffect(() => { if (!run) return undefined; const t = setInterval(() => tick((x) => x + 1), 200); return () => clearInterval(t); }, [run]);
  const now = () => kept.current + (run ? (Date.now() - run) / 1000 : 0); return { secs: now(), on: !!run, go: () => setRun(Date.now()), stop: () => { kept.current = now(); setRun(null); }, reset: () => { kept.current = 0; setRun((r) => (r ? Date.now() : null)); tick((x) => x + 1); } };
}

/** A metronome that ticks. The first beat of each bar is higher. */
export function Metronome({ bpm = 80, beats = 4 }) {
  const [t, setT] = useState(bpm); const [on, setOn] = useState(false); const [at, setAt] = useState(-1); const speed = useRef(t); speed.current = t; const taps = useRef([]); useEffect(() => { setT(bpm); }, [bpm]); useAwake(on);
  useEffect(() => {
    if (!on) { setAt(-1); return undefined; } const a = audio(); let next = a.currentTime + 0.08; let n = 0; const marks = [];
    const loop = setInterval(() => { while (next < a.currentTime + 0.15) { const one = n % beats === 0; beep(one ? 1500 : 1000, next, 0.04, one ? 0.6 : 0.35); marks.push([next, n % beats]); n++; next += 60 / speed.current; } while (marks.length && marks[0][0] <= a.currentTime) setAt(marks.shift()[1]); }, 25); return () => clearInterval(loop);
  }, [on, beats]);
  const put = (x) => setT(Math.max(30, Math.min(260, Math.round(x)))); const tap = () => { const now = performance.now(); taps.current = [...taps.current.filter((x) => now - x < 2500), now].slice(-6); if (taps.current.length > 2) put(60000 / ((now - taps.current[0]) / (taps.current.length - 1))); };
  const step = (n, say) => html`<button onClick=${() => put(t + n)} aria-label=${say}>${n > 0 ? '+' : '-'} ${Math.abs(n)}</button>`;
  return html`<div class="live-metronome"><p style=${big}>${t} <span style="font-size:1rem;font-family:inherit">beats a minute</span></p><div style=${row} aria-hidden="true">${Array.from({ length: beats }, (_, i) => html`<span style=${`width:1.3rem;height:1.3rem;border-radius:50%;border:2px solid var(--c);background:${at === i ? 'var(--c)' : 'transparent'}`}></span>`)}</div>
    <div style=${row}><button class="primary" onClick=${() => { audio(); setOn(!on); }}>${on ? 'Stop' : 'Start ticking'}</button>${step(-5, '5 slower')}${step(-1, '1 slower')}${step(1, '1 faster')}${step(5, '5 faster')}<button onClick=${tap}>Tap the beat</button></div></div>`;
}

/** Finds the pitch in a slice of sound by lining it up with itself. */
export function pitchOf(buf, rate) {
  let size = 0; for (const x of buf) size += x * x; if (Math.sqrt(size / buf.length) < 0.008) return null; const half = Math.floor(buf.length / 2); const lo = Math.floor(rate / 1100); const hi = Math.min(Math.floor(rate / 55), half - 2); const d = new Float32Array(hi + 2); let run = 0; let best = -1;
  for (let lag = 1; lag <= hi + 1; lag++) { let s = 0; for (let i = 0; i < half; i++) { const q = buf[i] - buf[i + lag]; s += q * q; } run += s; d[lag] = run ? (s * lag) / run : 1; }
  for (let lag = lo; lag <= hi; lag++) if (d[lag] < 0.15) { while (lag + 1 <= hi && d[lag + 1] < d[lag]) lag++; best = lag; break; }
  if (best < 1) return null; const [a, b, c] = [d[best - 1], d[best], d[best + 1]]; const bend = a + c - 2 * b; return rate / (best + (bend ? (a - c) / (2 * bend) : 0));
}
/** Plays each open string, and listens to yours if you let it. */
export function Tuner({ strings }) {
  const [on, setOn] = useState(false); const [hear, setHear] = useState(null); const [err, setErr] = useState(null); const stop = useRef(null); const gone = useRef(false); useEffect(() => { gone.current = false; const away = () => { if (document.hidden && stop.current) { stop.current(); stop.current = null; setOn(false); setHear(null); } }; document.addEventListener('visibilitychange', away); return () => { gone.current = true; document.removeEventListener('visibilitychange', away); stop.current?.(); }; }, []);
  const listen = async () => {
    if (on) { stop.current?.(); stop.current = null; setOn(false); setHear(null); return; } setErr(null);
    try {
      const st = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } }); stop.current = () => st.getTracks().forEach((x) => x.stop()); if (gone.current || document.hidden) { stop.current(); stop.current = null; return; } const a = audio(); const src = a.createMediaStreamSource(st); const an = a.createAnalyser(); an.fftSize = 4096; src.connect(an); const buf = new Float32Array(an.fftSize); let last = 0;
      const t = setInterval(() => { an.getFloatTimeDomainData(buf); const hz = pitchOf(buf, a.sampleRate); if (hz) { last = Date.now(); setHear(hz); } else if (Date.now() - last > 1500) setHear(null); }, 90); stop.current = () => { clearInterval(t); st.getTracks().forEach((x) => x.stop()); src.disconnect(); }; setOn(true);
    } catch (e) { stop.current?.(); stop.current = null; setErr(`${whyNot(e, 'microphone')} Or play each string above and match it by ear.`); }
  };
  const near = hear ? [...strings].sort((a, b) => Math.abs(Math.log2(hear / a.hz)) - Math.abs(Math.log2(hear / b.hz)))[0] : null; const off = near ? Math.round(1200 * Math.log2(hear / near.hz)) : 0; const ok = Math.abs(off) <= 5;
  return html`<div class="live-tuner" style="padding:.5rem .8rem;white-space:normal"><p style=${small}>Press a string to hear its note.</p><div style=${row}>${strings.map((x, i) => html`<button onClick=${() => beep(x.hz, audio().currentTime, 2.4, 0.5, 'triangle')} aria-label=${`Play string ${strings.length - i}, ${x.label}`}>${x.label}</button>`)}<button class="primary" onClick=${listen}>${on ? 'Stop listening' : 'Listen to my string'}</button></div>
    ${on && html`<span class="micon"><i aria-hidden="true"></i>Microphone is on</span><div role="status"><p style=${big}>${near ? near.label : 'Play one string'}</p><div style="position:relative;height:14px;max-width:340px;border-radius:9px;background:var(--sunk)" aria-hidden="true"><span style="position:absolute;left:50%;top:-4px;height:22px;width:2px;background:var(--muted)"></span>${near && html`<span style=${`position:absolute;top:0;height:14px;width:14px;border-radius:50%;margin-left:-7px;left:${Math.max(0, Math.min(100, 50 + off))}%;background:${ok ? 'var(--good)' : 'var(--bad)'}`}></span>`}</div><p style=${small}>${!near ? 'Listening. The sound stays on this device and is never kept.' : ok ? 'In tune.' : off < 0 ? `Too low by ${-off} cents. Tighten a little.` : `Too high by ${off} cents. Loosen, then come back up.`}</p></div>`}${err && html`<p class="warn">${err}</p>`}</div>`;
}

/** Dice, a coin and turn order. Nothing rolls until someone presses. */
export function Roller({ n, sides, plus, names }) {
  const [r, setR] = useState(null); const pick = (m) => { const b = new Uint32Array(1); const top = Math.floor(4294967296 / m) * m; do crypto.getRandomValues(b); while (b[0] >= top); return b[0] % m; };
  const say = (a, b) => setR((o) => ({ a, b, log: o ? [`${o.a} (${o.b})`, ...o.log].slice(0, 5) : [] }));
  const roll = () => { const l = Array.from({ length: n }, () => 1 + pick(sides)); say(String(l.reduce((x, y) => x + y, 0) + plus), `${n}d${sides}${plus ? ` ${plus > 0 ? '+' : '-'} ${Math.abs(plus)}` : ''}: ${l.join(', ')}`); };
  const order = () => { const l = [...names]; for (let i = l.length - 1; i > 0; i--) { const j = pick(i + 1); [l[i], l[j]] = [l[j], l[i]]; } say(`${l[0]} goes first`, `then ${l.slice(1).join(', ')}`); };
  return html`<div class="live-roller"><div role="status"><p style=${big}>${r?.a ?? 'Ready'}</p><p style=${small}>${r?.b ?? 'Press a button.'}</p></div><div style=${row}><button class="primary" onClick=${roll}>Roll ${n}d${sides}</button><button onClick=${() => say(pick(2) ? 'Heads' : 'Tails', 'a coin')}>Flip a coin</button>${names.length > 1 && html`<button onClick=${order}>Who goes first?</button>`}</div>${r?.log.length > 0 && html`<p style=${small}>Before that: ${r.log.join('; ')}</p>`}</div>`;
}

/** One big button for the table: whose turn, how long, and how long each person has taken. */
export function TurnTimer({ names, limit = 0 }) {
  const [i, setI] = useState(0); const c = useClock(); const [spent, setSpent] = useState({}); const rang = useRef(false); useAwake(c.on); const k = names.join('|'); const again = () => { c.stop(); c.reset(); setI(0); setSpent({}); rang.current = false; }; useEffect(again, [k]);
  const left = limit ? limit - c.secs : c.secs; const late = limit > 0 && left < 0; useEffect(() => { if (late && c.on && !rang.current) { rang.current = true; const t = audio().currentTime; beep(660, t, 0.3, 0.5, 'sine'); beep(520, t + 0.35, 0.5, 0.5, 'sine'); } }, [late, c.on]);
  if (!names.length) return null; const next = () => { audio(); if (!c.on) { c.go(); return; } const took = c.secs; setSpent((o) => ({ ...o, [names[i]]: (o[names[i]] ?? 0) + took })); rang.current = false; c.reset(); setI((i + 1) % names.length); };
  return html`<div class="live-turn"><button onClick=${next} style=${`${slab};min-height:9rem;border:3px solid ${late ? 'var(--bad)' : 'var(--c)'}`}><span style="display:block;font-size:1.3rem;font-weight:700">${names[i]}</span><span style=${`display:block;${big}`}>${late ? `${span(-left)} over` : span(left)}</span><span style=${small}>${c.on ? `Press when done. Next is ${names[(i + 1) % names.length]}.` : 'Press to start the turn'}</span></button>
    <div style=${row}>${c.on && html`<button onClick=${c.stop}>Pause</button>`}<button onClick=${again}>Start over</button></div>${Object.keys(spent).length > 0 && html`<p style=${small}>So far: ${names.map((x) => `${x} ${span(spent[x] ?? 0)}`).join(', ')}</p>`}</div>`;
}

/** The big button for counting rows. step(way) gives the rows to save. */
export function BigCounter({ count, of, name, alarm, step }) {
  const [awake, setAwake] = useState(false); useAwake(awake); const press = (way) => { try { saveFrom(app.store, { name: `Count: ${name}` }, step(way)); navigator.vibrate?.(15); app.redraw(); } catch (e) { toast(e.message); } };
  return html`<div class="live-count"><button onClick=${() => press('up')} style=${`${slab};min-height:11rem;border:3px solid ${alarm ? 'var(--bad)' : 'var(--c)'}`} aria-label=${`${name} ${count}. Count one more`}><span style=${`display:block;${big}`}>${count}</span>${alarm && html`<b style="display:block">${alarm}</b>`}<span style=${small}>${of ? `of ${of}. ` : ''}Press anywhere here to count one more</span></button><div style=${row}><button onClick=${() => press('back')}>Take one back</button><button onClick=${() => press('zero')}>Start over at 0</button>${'wakeLock' in navigator && html`<button aria-pressed=${awake} onClick=${() => setAwake(!awake)}>Keep the screen on</button>`}</div></div>`;
}

/** A stage clock: green, then yellow at the light, then red. Shows the bit you should be on. */
export function StageClock({ items, target, light }) {
  const c = useClock(); const box = useRef(null); useAwake(c.on); const all = items.reduce((a, x) => a + x.secs, 0); const end = target || all || 300; const warnAt = light || Math.max(0, end - 60); let at = 0; let cur = null; let next = null; for (const x of items) { if (c.secs >= at && c.secs < at + x.secs) cur = x; else if (c.secs < at && !next) next = x; at += x.secs; }
  const live = c.secs > 0 || c.on; const tone = c.secs >= end ? ['#a11d22', '#fff', 'Time. Say good night.'] : c.secs >= warnAt ? ['#e8b417', '#1c1a19', 'The light is on. Go to your closer.'] : ['#1d6235', '#fff', ''];
  return html`<div class="live-stage" ref=${box} style="background:var(--surface)"><div role="timer" style=${`border-radius:18px;padding:1.2rem;text-align:center;background:${live ? tone[0] : 'var(--sunk)'};color:${live ? tone[1] : 'var(--ink)'}`}><p style=${big}>${span(c.secs)} <span style="font-size:1.1rem">of ${span(end)}</span></p><p style="margin:.2rem 0;font-weight:700;font-size:1.2rem">${(live && tone[2]) || (c.on ? cur?.label ?? 'Past the end of the set' : c.secs ? 'Stopped' : 'Say it out loud, all the way through')}</p>${!tone[2] && c.on && next && html`<p style="margin:0">Next: ${next.label}</p>`}</div>
    <div style=${row}><button class="primary" onClick=${c.on ? c.stop : c.go}>${c.on ? 'Stop' : c.secs ? 'Go on' : 'Start the clock'}</button><button onClick=${() => { c.stop(); c.reset(); }}>Back to 0</button>${typeof document !== 'undefined' && document.fullscreenEnabled && html`<button onClick=${() => (document.fullscreenElement ? document.exitFullscreen() : box.current.requestFullscreen().catch(() => {}))}>Fill the screen</button>`}</div>${c.secs > 0 && !c.on && html`<p style=${small}>You ran ${span(c.secs)}, ${c.secs > end ? `${span(c.secs - end)} over` : `${span(end - c.secs)} under`}.</p>`}</div>`;
}

/** Reads every part but yours aloud, and leaves you time to say your line. Uses the voices already on this device. */
export function CueReader({ lines, who }) {
  const [at, setAt] = useState(null); const [slow, setSlow] = useState(1); const live = useRef(false); const timer = useRef(null); const pace = useRef(1); pace.current = slow; const voice = useRef(null); const can = typeof window !== 'undefined' && 'speechSynthesis' in window;
  const halt = () => { live.current = false; clearTimeout(timer.current); voice.current?.pause(); voice.current = null; if (can) speechSynthesis.cancel(); setAt(null); }; useEffect(() => halt, []);
  const step = (i) => {
    if (!live.current) return; if (i >= lines.length) { halt(); return; } setAt(i); const l = lines[i]; clearTimeout(timer.current); voice.current?.pause(); voice.current = null;
    if (l.mine) { timer.current = setTimeout(() => step(i + 1), 1000 * pace.current * (1.2 + l.text.split(/\s+/).length / 2.2)); return; } if (l.stage) { timer.current = setTimeout(() => step(i + 1), 1200); return; }
    const say = () => { const u = new SpeechSynthesisUtterance(l.text); const v = speechSynthesis.getVoices().find((x) => x.localService && /^en/i.test(x.lang)); if (v) u.voice = v; u.rate = 0.95; let done = false; const on = () => { if (done) return; done = true; step(i + 1); }; u.onend = on; u.onerror = on; timer.current = setTimeout(on, 2500 + l.text.length * 110); speechSynthesis.speak(u); }; if (!l.sound) { say(); return; }
    // A castmate's own recording of this line, when there is one on this device.
    l.sound().then((src) => { if (!live.current || !src) { if (live.current) say(); return; } const a = new Audio(src); voice.current = a; const next = () => { URL.revokeObjectURL(src); if (voice.current === a) { voice.current = null; step(i + 1); } }; a.onended = next; a.onerror = next; a.play().catch(next); });
  };
  if (!lines.length) return null; const cur = at === null ? null : lines[at]; const n = lines.filter((l) => l.mine).length;
  return html`<div class="live-cues"><div role="status" style="border:1px solid var(--rule);border-radius:14px;padding:1rem;min-height:6rem">${!cur ? html`<p style="margin:0;font-weight:700">Hear the other parts read aloud</p><p style=${small}>Seymour reads every line but ${who ? `${who}’s` : 'yours'}, then waits while you say it. ${n} of these ${lines.length} lines ${n === 1 ? 'is' : 'are'} yours.</p>` : html`<p style=${small}>${at + 1} of ${lines.length}${cur.by ? `, ${cur.by}` : ''}</p><p style=${`font-size:1.35rem;margin:.2rem 0;font-weight:${cur.mine ? 700 : 400}`}>${cur.mine ? 'Your line. Say it now.' : cur.text}</p>`}</div>
    <div style=${row}><button class="primary" disabled=${!can} onClick=${() => { if (at !== null) halt(); else { live.current = true; step(0); } }}>${at !== null ? 'Stop' : 'Run the scene'}</button>${cur?.mine && html`<button onClick=${() => step(at + 1)}>Said it</button>`}<button aria-pressed=${slow > 1} onClick=${() => setSlow(slow > 1 ? 1 : 1.8)}>Give me longer</button></div>${!can && html`<p class="warn">This browser has no reading voice.</p>`}</div>`;
}

/** Calls a show from the booth: what to stand by for, and one big GO. */
export function CueCaller({ cues }) {
  const [i, setI] = useState(0); const c = useClock(); const [log, setLog] = useState([]); useAwake(c.on); const cur = cues[i]; if (!cues.length) return null; const label = (x) => `${x.kind} ${x.no}`;
  const goNow = () => { const t = c.secs; if (!c.on) c.go(); setLog((l) => [{ n: cur.no, t }, ...l]); setI(i + 1); };
  return html`<div class="live-caller">${cur ? html`<div style="border:1px solid var(--rule);border-radius:14px;padding:1rem"><p style=${small}>Stand by${cur.page ? `, page ${cur.page}` : ''}</p><p style="font-size:1.7rem;margin:.1rem 0;font-weight:700">${label(cur)}</p><p style="margin:.2rem 0">On the line: <b>${cur.line || 'no line saved'}</b></p><p style="margin:.2rem 0">${cur.what}</p></div><button class="primary" onClick=${goNow} style="width:100%;min-height:6.5rem;font-size:2.4rem;margin:.6rem 0" aria-label=${`Go, ${label(cur)}`}>GO</button><p style=${small}>${cues[i + 1] ? `After that: ${label(cues[i + 1])}${cues[i + 1].page ? `, page ${cues[i + 1].page}` : ''}` : 'That is the last one.'}</p>` : html`<p style=${big}>Clear</p><p style=${small}>Every cue has been called.</p>`}
    <div style=${row}>${i > 0 && html`<button onClick=${() => { setI(i - 1); setLog((l) => l.slice(1)); }}>Back one</button><button onClick=${() => { setI(0); setLog([]); c.stop(); c.reset(); }}>From the top</button>`}</div>${log.length > 0 && html`<p style=${small}>Called: ${log.slice(0, 6).map((x) => `${x.n} at ${span(x.t)}`).join(', ')}</p>`}</div>`;
}

/** Pick a color out of a photo. match(hex) gives [name, how close] pairs. */
export function ColorFromPhoto({ match }) {
  const cv = useRef(null); const [hex, setHex] = useState(null); const [has, setHas] = useState(false);
  const load = async (e) => { const f = e.target.files?.[0]; if (!f) return; try { const b = await createImageBitmap(f); const k = Math.min(1, 640 / Math.max(b.width, b.height)); const c = cv.current; c.width = Math.max(1, Math.round(b.width * k)); c.height = Math.max(1, Math.round(b.height * k)); c.getContext('2d', { willReadFrequently: true }).drawImage(b, 0, 0, c.width, c.height); setHas(true); setHex(null); } catch { toast('That picture would not open. Try a JPG or PNG.'); } };
  const pick = (e) => { const c = cv.current; const r = c.getBoundingClientRect(); const x = Math.floor(((e.clientX - r.left) / r.width) * c.width); const y = Math.floor(((e.clientY - r.top) / r.height) * c.height); const d = c.getContext('2d').getImageData(Math.max(0, x - 2), Math.max(0, y - 2), 5, 5).data; const m = [0, 0, 0]; let n = 0; for (let i = 0; i < d.length; i += 4) if (d[i + 3]) { n++; for (let k = 0; k < 3; k++) m[k] += d[i + k]; } if (n) setHex(`#${m.map((q) => Math.round(q / n).toString(16).padStart(2, '0')).join('').toUpperCase()}`); };
  const hits = hex ? match(hex).slice(0, 3) : [];
  return html`<div class="live-color"><label class="btn">Pick a color from a photo<input type="file" accept="image/*" onChange=${load} style="position:absolute;width:1px;height:1px;opacity:0" /></label><canvas ref=${cv} onClick=${pick} style=${`display:${has ? 'block' : 'none'};max-width:100%;margin:.6rem 0;border-radius:10px;cursor:crosshair`} aria-label="Your photo. Press a spot to read its color."></canvas>${has && html`<p style=${small}>Press the spot you want to match. The photo stays on this device and is not kept.</p>`}${hex && html`<p style="display:flex;gap:.6rem;align-items:center"><span style=${`display:inline-block;width:2.4rem;height:2.4rem;border-radius:8px;border:1px solid var(--rule);background:${hex}`}></span><b>${hex}</b></p>${hits.length > 0 && html`<ul>${hits.map(([a, b]) => html`<li>${a}: ${b}</li>`)}</ul>`}`}</div>`;
}

/** Opens a file from this device into a tool's paste box, by button or by dropping it. */
export function OpenFile({ tool, field, accept = '.csv,.tsv,.txt,.json,.xml' }) {
  const [over, setOver] = useState(false); const [name, setName] = useState(null);
  const read = async (f) => { if (!f) return; if (f.size > 30e6) { toast('That file is over 30 MB. Split it first.'); return; } const el = document.getElementById(`t-${tool}-${field}`); if (!el) return; el.value = await f.text(); el.dispatchEvent(new Event('input', { bubbles: true })); setName(f.name); };
  return html`<div class="live-file" onDragOver=${(e) => { e.preventDefault(); setOver(true); }} onDragLeave=${() => setOver(false)} onDrop=${(e) => { e.preventDefault(); setOver(false); read(e.dataTransfer.files?.[0]); }} style=${`border:2px dashed ${over ? 'var(--c)' : 'var(--rule)'};border-radius:14px;padding:.8rem;${row}`}><label class="btn">Open the file<input type="file" accept=${accept} onChange=${(e) => { read(e.target.files?.[0]); e.target.value = ''; }} style="position:absolute;width:1px;height:1px;opacity:0" /></label><span style=${small}>${name ? `${name} is open. Look it over before you save.` : 'Or drop it here. It is read on this device and goes nowhere else.'}</span></div>`;
}
export const Download = ({ name, text }) => html`<div style=${row}><button onClick=${() => saveFile(name, text)}>Save as a file</button></div>`;

/** Dots around home: how far and which way. Items: { name, miles, deg, on }. The same facts are always in the table below it. */
export function dotMap(items, { center = 'Home' } = {}) {
  const l = items.filter((x) => Number.isFinite(x.miles) && Number.isFinite(x.deg)).slice(0, 14); if (!l.length) return null; const far = Math.max(1, ...l.map((x) => x.miles)); const step = [1, 2, 5, 10, 20, 25, 50, 100, 200, 500, 1000, 2000].find((s) => far / s <= 4) ?? 5000; const top = Math.ceil(far / step) * step; const R = 150; const C = 190; const X = C + 60; const W = 500;
  const spots = l.map((x) => { const a = ((x.deg - 90) * Math.PI) / 180; const d = (x.miles / top) * R; return { ...x, x: X + Math.cos(a) * d, y: C + Math.sin(a) * d }; }).sort((a, b) => a.y - b.y); const last = {}; for (const p of spots) { p.side = p.x >= X ? 'r' : 'l'; p.ty = Math.max(p.y + 4, (last[p.side] ?? -99) + 15); last[p.side] = p.ty; }
  return html`<svg role="img" aria-label=${`Map of ${l.length} places around ${center}, by distance and direction. The table says the same.`} width=${W} height=${C * 2} viewBox=${`0 0 ${W} ${C * 2}`} style="display:block;max-width:100%;height:auto">${Array.from({ length: Math.round(top / step) }, (_, i) => { const r = ((i + 1) * step * R) / top; return html`<circle cx=${X} cy=${C} r=${r} fill="none" stroke="var(--rule)" /><text x=${X + 3} y=${C - r - 3} font-size="10" fill="var(--muted)">${(i + 1) * step} mi</text>`; })}<text x=${X} y="12" text-anchor="middle" font-size="12" font-weight="700" fill="var(--muted)">N</text><rect x=${X - 5} y=${C - 5} width="10" height="10" fill="var(--ink)" />
    ${spots.map((p) => html`<circle cx=${p.x} cy=${p.y} r="6" fill=${p.on === false ? 'var(--surface)' : 'var(--c)'} stroke="var(--c)" stroke-width="2" /><text x=${p.side === 'r' ? p.x + 10 : p.x - 10} y=${p.ty} text-anchor=${p.side === 'r' ? 'start' : 'end'} font-size="12" fill="var(--ink)">${p.name.length > 22 ? `${p.name.slice(0, 20).trim()}...` : p.name}</text>`)}</svg>`;
}
/** Miles and compass degrees between two points with Latitude and Longitude. */
export function wayTo(a, b) { const r = Math.PI / 180; const [la, lb, oa, ob] = [a?.Latitude, b?.Latitude, a?.Longitude, b?.Longitude].map(Number); if (!la || !lb || !oa || !ob) return null; const h = Math.sin(((lb - la) * r) / 2) ** 2 + Math.cos(la * r) * Math.cos(lb * r) * Math.sin(((ob - oa) * r) / 2) ** 2; return { miles: 7917.5 * Math.asin(Math.sqrt(h)), deg: (Math.atan2(Math.sin((ob - oa) * r) * Math.cos(lb * r), Math.cos(la * r) * Math.sin(lb * r) - Math.sin(la * r) * Math.cos(lb * r) * Math.cos((ob - oa) * r)) / r + 360) % 360 }; }
