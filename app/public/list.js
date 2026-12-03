// The page a shared reading list opens at (round 9, item 5; app/reading-lists.js):
// seymourfeeds.com/list#<the cloud's link to the list's file>. It asks Seymour's relay for
// that file (the relay fetches it, keeps nothing and passes no cookies), checks it's a
// reading list, and shows its titles, links, where each is from and any "Why I saved it".
// Built with the DOM, never from markup, so nothing in a list can run.

const $ = (/** @type {string} */ id) => /** @type {HTMLElement} */ (document.getElementById(id));
const web = (/** @type {unknown} */ u) => { try { return typeof u === 'string' && /^https?:$/.test(new URL(u).protocol) ? new URL(u).href : null; } catch { return null; } };
const day = (/** @type {number} */ ms) => new Intl.DateTimeFormat('en-US', { month: 'long', day: 'numeric', year: 'numeric' }).format(new Date(ms));

function problem(/** @type {string} */ words) {
  $('title').textContent = 'This reading list isn’t here';
  $('problem').textContent = words;
  $('problem').hidden = false;
  document.title = 'A reading list · Seymour';
}

async function show() {
  const main = $('list');
  try {
    const link = web(decodeURIComponent(location.hash.slice(1)));
    if (!link) { problem('The link seems cut short. Ask whoever shared it to send it again.'); return; }
    const res = await fetch('/api/fetch', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ url: link, fresh: true }), credentials: 'omit', referrerPolicy: 'no-referrer' });
    if (!res.ok) { problem('It may no longer be shared: whoever shared it can share it again from Seymour.'); return; }
    /** @type {any} */ let data;
    try { data = await res.json(); } catch { data = null; }
    if (!data || data.kind !== 'seymour-list' || !Array.isArray(data.items)) { problem('That link isn’t to a reading list.'); return; }
    const title = String(data.title || 'A reading list').slice(0, 120);
    $('title').textContent = title;
    document.title = `${title} · Seymour`;
    const ol = $('items');
    for (const it of data.items.slice(0, 500)) {
      const url = web(it?.url);
      const title = String(it?.title || url || '').slice(0, 300);
      if (!title) continue;
      const li = document.createElement('li');
      const a = document.createElement(url ? 'a' : 'strong'); // a favorite with no link of its own (an episode, a note) is just its title
      if (url && a instanceof HTMLAnchorElement) { a.href = url; a.target = '_blank'; a.rel = 'noopener noreferrer'; }
      a.textContent = title;
      li.append(a);
      if (it.source) { const s = document.createElement('span'); s.textContent = String(it.source).slice(0, 120); li.append(s); }
      if (it.why) { const w = document.createElement('em'); w.textContent = String(it.why).slice(0, 1000); li.append(w); }
      ol.append(li);
    }
    if (!ol.children.length) problem('There’s nothing on this list yet.');
    if (Number(data.updatedAt) > 0) $('updated').textContent = `Updated ${day(Number(data.updatedAt))}`;
  } catch {
    problem('Seymour couldn’t open it just now. Check your connection, then reload.');
  } finally {
    main.removeAttribute('aria-busy');
  }
}

show();
addEventListener('hashchange', () => location.reload());
