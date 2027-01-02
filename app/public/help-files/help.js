// The search box on the help pages. On /help/ it answers as you type, on this device; on the others it opens /help/ with the question.
import { find, index } from './find.js';

const box = /** @type {HTMLInputElement} */ (document.getElementById('q')); const answers = /** @type {HTMLElement} */ (document.getElementById('answers')); // only on /help/
 const browse = /** @type {HTMLElement} */ (document.getElementById('browse'));
/** @type {Promise<ReturnType<typeof index>> | null} */ let rows = null;
const load = () => (rows ??= fetch('/help/topics.json').then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status))))).then(index).catch((e) => { rows = null; throw e; }));
/** @param {string} tag @param {(Node | string)[]} inside @param {Record<string, string>} [set] */
const el = (tag, inside, set = {}) => { const e = document.createElement(tag); for (const [k, v] of Object.entries(set)) e.setAttribute(k, v); e.append(...inside); return e; };
const more = (/** @type {string} */ w) => (w.length < 300 ? w : `${w.slice(0, w.lastIndexOf(' '))}...`);
const other = () => el('p', ['Not it? Try other words, look in ', el('a', ['Questions and problems'], { href: '/help/questions' }), ', or ', el('a', ['ask through Send feedback'], { href: '/feedback' }), '.']);

async function show() {
  const q = box.value.trim(); const words = q.length > 1;
  if (words) {
    /** @type {Node[]} */ let say;
    try {
      const got = find(await load(), q); if (box.value.trim() !== q) return;
      say = got.length ? [el('h2', [got.length === 1 ? 'One answer' : `${got.length} answers`]), el('ol', got.map((a) => el('li', [el('h3', [el('a', [a.head], { href: a.href })]), ...(a.page === a.head ? [] : [el('small', [a.page])]), ...(a.words ? [el('p', [more(a.words)])] : [])]))), other()]
        : [el('h2', ['Nothing in Help matches that']), other()];
    } catch { say = [el('h2', ['The search needs a connection']), el('p', ['Check yours and try again, or clear the box to see every page.'])]; }
    answers.replaceChildren(...say);
  }
  answers.hidden = !words; browse.hidden = words;
}
const keep = () => { const q = box.value.trim(); history.replaceState(null, '', q ? `/help/?q=${encodeURIComponent(q)}` : '/help/'); };
box.form?.addEventListener('submit', (e) => { e.preventDefault(); clearTimeout(timer); if (answers) { keep(); void show(); } else if (box.value.trim()) location.href = `/help/?q=${encodeURIComponent(box.value.trim())}`; });
let timer = 0;
if (answers) {
  box.addEventListener('input', () => { clearTimeout(timer); timer = window.setTimeout(() => { keep(); void show(); }, 200); }); box.addEventListener('focus', () => { load().catch(() => {}); }, { once: true });
  for (const a of /** @type {NodeListOf<HTMLAnchorElement>} */ (document.querySelectorAll('.tries a'))) a.addEventListener('click', (e) => { if (e.metaKey || e.ctrlKey || e.shiftKey) return; e.preventDefault(); box.value = new URL(a.href).searchParams.get('q') ?? ''; keep(); void show(); });
  const asked = new URLSearchParams(location.search).get('q'); if (asked) { box.value = asked.slice(0, 200); void show(); }
}
