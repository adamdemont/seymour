// Things you do rather than read: study cards, quizzes, math facts and spoken practice. One question at a time, one press each.
import { html, useState, useEffect, useRef, app, redraw, toast, Icon } from '../ui/base.js';
import { saveFrom } from '../core/query.js';

const box = { padding: 'clamp(1rem, 4vw, 1.8rem)', display: 'grid', gap: '1rem', minHeight: '15rem', alignContent: 'center', justifyItems: 'center', textAlign: 'center' };
const big = { fontFamily: 'Fraunces, Georgia, serif', fontSize: 'clamp(1.3rem, 1rem + 2.4vw, 2.1rem)', lineHeight: 1.25, overflowWrap: 'anywhere', maxWidth: '34rem' };
const wide = { width: '100%', justifyContent: 'flex-start', textAlign: 'left', minHeight: '52px' };
const saveNow = (tool, save) => { const l = saveFrom(app.store, tool, save.rows ?? [save]); redraw(); return l; };
/** Number and letter keys, unless the person is typing somewhere. */
const useKeys = (f) => { const now = useRef(f); now.current = f; useEffect(() => { const k = (e) => { if (e.ctrlKey || e.metaKey || e.altKey || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target?.tagName ?? '') || document.querySelector('dialog[open], .sheet')) return; if (now.current(e.key)) e.preventDefault(); }; addEventListener('keydown', k); return () => removeEventListener('keydown', k); }, []); };

/** One card. Turn it over, say how it went, and the next one is there. card: { id, front, hint, back, more: [[label, text]], next: { Again: 'tomorrow' } } */
export function CardPlayer({ tool, card, left, done, rate }) {
  const [open, setOpen] = useState(null); const shown = open === card.id; const grades = Object.keys(card.next); const say = { Again: 'Missed it', Hard: 'Hard', Good: 'Knew it', Easy: 'Easy' };
  const pick = (g) => { try { saveNow(tool, rate(g)); setOpen(null); } catch (e) { toast(e.message); } };
  useKeys((k) => { if (!shown && (k === ' ' || k === 'Enter')) { setOpen(card.id); return true; } const g = shown && grades[Number(k) - 1]; if (g) { pick(g); return true; } return false; });
  return html`<div style=${box} aria-live="polite">${done ? html`<small>${done} done today</small>` : null}<div style=${big}>${card.front}</div>${!shown && card.hint && html`<small>Hint: ${card.hint}</small>`}
    ${shown ? html`<div style=${{ ...big, fontWeight: 700, borderTop: '1px solid var(--rule)', paddingTop: '.9rem', width: '100%' }}>${card.back}</div>${card.more.map(([l, t]) => html`<p><small>${l}: </small>${t}</p>`)}<div class="sugb" style=${{ justifyContent: 'center' }}>${grades.map((g, i) => html`<button type="button" class=${g === 'Good' ? 'primary' : ''} style=${{ display: 'grid', minWidth: '6.4rem', minHeight: '56px' }} aria-keyshortcuts=${String(i + 1)} onClick=${() => pick(g)}><strong>${say[g] ?? g}</strong><small style=${{ color: 'inherit' }}>${card.next[g]}</small></button>`)}</div>`
    : html`<button type="button" class="primary" style=${{ minWidth: '12rem', minHeight: '52px' }} onClick=${() => setOpen(card.id)}>Show the answer</button>`}</div>`;
}

/** A short quiz. qs: [{ text, choices?, ans, ok(given) }]. finish(given) gives what to save. */
export function QuizPlayer({ tool, qs, finish, again = 'Another round', numeric = false }) {
  const [run, setRun] = useState({ qs, given: [], seen: null, typed: '' }); const { given, seen } = run; const at = given.length; const total = run.qs.length; const over = at === total && !seen; const q = run.qs[seen ? at - 1 : at]; const input = useRef(null);
  const answer = (x) => { const g = String(x ?? '').trim(); if (!g || seen || over) return; const l = [...given, g]; setRun({ ...run, given: l, seen: g, typed: '' }); if (l.length === total) try { saveNow(tool, finish(run.qs, l)); } catch (e) { toast(e.message); } };
  const next = () => setRun({ ...run, seen: null }); useEffect(() => { if (at && !seen) input.current?.focus(); }, [at, seen]);
  useKeys((k) => { if (seen && (k === 'Enter' || k === ' ')) { next(); return true; } const c = !seen && !over && q.choices?.[/^[1-4]$/.test(k) ? Number(k) - 1 : 'abcd'.indexOf(k.toLowerCase())]; if (c && k.length === 1) { answer(c); return true; } return false; });
  const right = run.qs.filter((x, i) => i < at && x.ok(given[i])).length;
  if (over) return html`<div style=${box} aria-live="polite"><div style=${big}>${right === total ? 'Every one right' : `${right} of ${total} right`}</div>${run.qs.map((x, i) => (x.ok(given[i]) ? null : html`<p style=${{ textAlign: 'left', width: '100%' }}><strong>${x.text}</strong><br /><span class="none">You said: ${given[i]}</span><br />Right answer: <strong>${x.ans}</strong>${x.why && html`<br />${x.why}`}</p>`))}<p><small>Saved. What you missed comes back first.</small></p><button type="button" class="primary" onClick=${() => setRun({ qs, given: [], seen: null, typed: '' })}>${again}</button></div>`;
  const good = seen && q.ok(seen);
  return html`<div style=${box}><small>Question ${seen ? at : at + 1} of ${total}</small><div style=${big}>${q.text}</div>
    ${q.choices ? html`<div style=${{ display: 'grid', gap: '.5rem', width: '100%', maxWidth: '36rem' }}>${q.choices.map((c, i) => { const is = seen && c === q.ans; const off = seen && c === seen && !is; return html`<button type="button" style=${{ ...wide, ...(is ? { background: 'var(--good-bg)', borderColor: 'var(--good)', color: 'var(--good)' } : off ? { background: 'var(--bad-bg)', borderColor: 'var(--bad)', color: 'var(--bad)' } : {}) }} aria-disabled=${!!seen} onClick=${() => answer(c)}><b style=${{ minWidth: '1.4rem' }}>${'ABCD'[i]}</b><span>${c}</span>${is && html`<${Icon} name="check" size=${18} />`}</button>`; })}</div>`
    : !seen && html`<form class="inl" style=${{ width: '100%', maxWidth: '24rem' }} onSubmit=${(e) => { e.preventDefault(); answer(run.typed); }}><input ref=${input} aria-label="Your answer" autocomplete="off" inputmode=${numeric ? 'numeric' : undefined} value=${run.typed} onInput=${(e) => setRun({ ...run, typed: e.target.value })} /><button class="primary">Check</button></form>`}
    <div aria-live="polite" style=${{ minHeight: '3.2rem' }}>${seen && html`<p><strong class=${good ? 'good' : 'late'}>${good ? 'Right' : q.choices ? 'Not this time' : `Not this time. It is ${q.ans}.`}</strong></p>${q.why && html`<p>${q.why}</p>`}<button type="button" class="primary" onClick=${next}>${at === total ? 'See how you did' : 'Next'}</button>`}</div></div>`;
}

/** Say it out loud with a clock running, then one press to rate it. rate(seconds, score) gives what to save. */
export function TalkTimer({ tool, question, rate, next }) {
  const [from, setFrom] = useState(null); const [secs, setSecs] = useState(null); const [, tick] = useState(0);
  useEffect(() => { if (!from) return undefined; const t = setInterval(() => tick((n) => n + 1), 500); return () => clearInterval(t); }, [from]);
  const sec = from ? Math.round((Date.now() - from) / 1000) : secs ?? 0; const clock = `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`; const word = sec < 30 ? 'Keep going' : sec <= 120 ? 'Good length' : 'Wrap it up';
  const save = (n) => { try { saveNow(tool, rate(secs, n)); setSecs(null); next(); } catch (e) { toast(e.message); } };
  return html`<div style=${box}><div style=${big}>${question}</div>${from || secs !== null ? html`<div style=${{ ...big, fontVariantNumeric: 'tabular-nums' }}>${clock}</div>` : html`<p>Answer out loud, as if they were across the table. One to two minutes is right.</p>`}
    ${from ? html`<small>${word}</small><button type="button" class="primary" style=${{ minWidth: '12rem', minHeight: '52px' }} onClick=${() => { setSecs(sec); setFrom(null); }}>I am done</button>` : secs === null ? html`<button type="button" class="primary" style=${{ minWidth: '12rem', minHeight: '52px' }} onClick=${() => setFrom(Date.now())}>Start talking</button>`
    : html`<p>How did it go? Pick one to save it.</p><div class="sugb" style=${{ justifyContent: 'center' }}>${[[1, 'Start over'], [2, 'Shaky'], [3, 'Fine'], [4, 'Good'], [5, 'Ready']].map(([n, l]) => html`<button type="button" onClick=${() => save(n)}>${l}</button>`)}<button type="button" class="tiny" onClick=${() => { setSecs(null); setFrom(Date.now()); }}>Try again</button></div>`}</div>`;
}
