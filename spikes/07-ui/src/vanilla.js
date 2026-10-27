import { policy, rows as initial, BODY, report } from './common.js';
let rows = initial; let q = '';
const h = (tag, props = {}, ...kids) => { const el = document.createElement(tag); for (const [k, v] of Object.entries(props)) { if (k.startsWith('on')) el.addEventListener(k.slice(2), v); else if (k === 'style') Object.assign(el.style, v); else el[k] = v; } el.append(...kids); return el; };
const list = h('ul', { id: 'list' }); const note = h('p', { id: 'note', textContent: 'Filtered', hidden: true });
function draw() { list.replaceChildren(...rows.filter((r) => r.title.includes(q)).map((r) => h('li', { className: r.read ? 'read' : 'unread', style: { borderLeftColor: r.color } }, h('span', { textContent: r.title }), h('button', { className: 't', textContent: 'Toggle', onclick: () => { rows = rows.map((x) => (x.id === r.id ? { ...x, read: !x.read } : x)); draw(); } })))); note.hidden = !q; }
const t0 = performance.now();
const body = h('div', { id: 'body' }); body.innerHTML = policy.createHTML(BODY);
document.getElementById('app').append(h('main', {}, h('input', { id: 'q', oninput: (e) => { q = e.target.value; draw(); } }), h('button', { id: 'all', textContent: 'Mark all read', onclick: () => { rows = rows.map((r) => ({ ...r, read: true })); draw(); } }), note, list, body));
draw(); report('vanilla', t0);
