import { createRoot } from 'react-dom/client';
import { flushSync } from 'react-dom';
import { useState, useRef, useLayoutEffect } from 'react';
import { policy, rows as initial, BODY, report } from './common.js';
function Body() { const r = useRef(); useLayoutEffect(() => { r.current.innerHTML = policy.createHTML(BODY); }, []); return <div id="body" ref={r} />; }
function App() {
  const [rows, setRows] = useState(initial); const [q, setQ] = useState('');
  const shown = rows.filter((r) => r.title.includes(q));
  return <main>
    <input id="q" value={q} onChange={(e) => setQ(e.currentTarget.value)} aria-label="Filter" />
    <button id="all" onClick={() => setRows(rows.map((r) => ({ ...r, read: true })))}>Mark all read</button>
    {q && <p id="note">Filtered</p>}
    <ul id="list">{shown.map((r) => <li key={r.id} className={r.read ? 'read' : 'unread'} style={{ borderLeftColor: r.color }}>
      <span>{r.title}</span><button className="t" onClick={() => setRows(rows.map((x) => (x.id === r.id ? { ...x, read: !x.read } : x)))}>Toggle</button></li>)}</ul>
    <Body />
  </main>;
}
const t0 = performance.now(); const root = createRoot(document.getElementById('app')); flushSync(() => root.render(<App />)); report('react', t0);
