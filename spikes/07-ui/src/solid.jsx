import { render } from 'solid-js/web';
import { createSignal, For, Show, onMount } from 'solid-js';
import { policy, rows as initial, BODY, report } from './common.js';
function App() {
  const [rows, setRows] = createSignal(initial); const [q, setQ] = createSignal('');
  let body; onMount(() => { body.innerHTML = policy.createHTML(BODY); });
  return <main>
    <input id="q" value={q()} onInput={(e) => setQ(e.currentTarget.value)} aria-label="Filter" />
    <button id="all" onClick={() => setRows(rows().map((r) => ({ ...r, read: true })))}>Mark all read</button>
    <Show when={q()}><p id="note">Filtered</p></Show>
    <ul id="list"><For each={rows().filter((r) => r.title.includes(q()))}>{(r) => <li class={r.read ? 'read' : 'unread'} style={{ 'border-left-color': r.color }}>
      <span>{r.title}</span><button class="t" onClick={() => setRows(rows().map((x) => (x.id === r.id ? { ...x, read: !x.read } : x)))}>Toggle</button></li>}</For></ul>
    <div id="body" ref={body} />
  </main>;
}
const t0 = performance.now(); render(() => <App />, document.getElementById('app')); report('solid', t0);
