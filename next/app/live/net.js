// Every outside question the app asks goes through here, so the switches in Privacy and the list of what was asked are always true.
// Seymour's own relay asks for you: the other site sees Seymour, never this device.
import { clock } from '../core/dates.js';

/** Something the person can read: why there is no answer. kind: off, offline, busy, none, failed. */
export class NoAnswer extends Error { constructor(kind, message) { super(message); this.name = 'NoAnswer'; this.kind = kind; } }
export const serviceOf = (s, key) => s.one('OutsideServices', { ServiceKey: key });
export const online = () => globalThis.navigator?.onLine !== false;
const LOG = 200; const MOST = 30e6;
/** The words of an answer. A site can't fill the memory: past MOST the reading stops. */
async function wordsOf(r) { if (!r.body?.getReader) return r.text(); const rd = r.body.getReader(); const d = new TextDecoder(); const l = []; let n = 0; for (;;) { const { done, value } = await rd.read(); if (done) break; n += value.byteLength; if (n > MOST) { rd.cancel().catch(() => {}); throw new RangeError('Too big.'); } l.push(d.decode(value, { stream: true })); } l.push(d.decode()); return l.join(''); }

/** Writes that are not the person's: no undo step, no history, and the screens are told once at the end. */
export function quietly(s, f) {
  const was = [s.recording, s.quiet]; s.recording = false; s.quiet = true;
  try { return f(); } finally { [s.recording, s.quiet] = was; s.changed(null); }
}
function note(s, service, words, result, bytes = null) {
  quietly(s, () => {
    const old = s.all('OutsideRequests'); for (const r of old.sort((a, b) => a.AskedAt - b.AskedAt).slice(0, Math.max(0, old.length - LOG + 1))) s.drop('OutsideRequests', r.ID);
    const at = clock.now(); s.save('OutsideRequests', { OutsideServiceID: service.ID, AskedAt: at, RequestText: words.slice(0, 190), Result: result, BytesReceived: bytes }); if (result === 'Answered') s.save('OutsideServices', { LastUsedAt: at }, { id: service.ID });
  });
}
const WHY = { 429: ['busy', 'Too many questions at once. Try again in a minute.'], 404: ['none', 'It has nothing for that.'], 502: ['failed', 'The site did not answer. Try again later.'], 503: ['off', 'Seymour has this one turned off for now.'] };

/**
 * Answers are never left in the browser's own cache: that copy would not be encrypted.
 * net(store) gives the ways to ask. Every question names its service (a ServiceKey in OutsideServices) and says in words what it asked.
 *   net.json(service, words, url)   JSON from any public address
 *   net.text(service, words, url)   the text of it
 *   net.picture(service, words, url)  a picture, as a Blob
 *   net.keyed(service, words, who, path)  data that needs Seymour's key; who is a name in relay/src/keyed.js
 *   net.relay(service, words, path) one of the relay's own services, such as /api/svc/places/find?q=...
 */
export function net(s, { fetcher = (...a) => globalThis.fetch(...a), timeout = 25000 } = {}) {
  async function ask(key, words, path, as) {
    const service = serviceOf(s, key); if (!service) throw new Error(`No outside service called ${key}.`);
    if (!service.IsOn) { note(s, service, words, 'Blocked by you'); throw new NoAnswer('off', `${service.Name} is turned off in Privacy.`); }
    if (!online()) throw new NoAnswer('offline', 'No connection right now. What is saved here still works.');
    let r; try { r = await fetcher(path, { headers: { accept: '*/*' }, credentials: 'omit', cache: 'no-store', signal: AbortSignal.timeout(key === 'loc' ? timeout + 30000 : timeout) }); } catch { note(s, service, words, 'Failed'); throw new NoAnswer(online() ? 'failed' : 'offline', online() ? `${service.Name} did not answer.` : 'The connection dropped.'); }
    const status = Number(r.headers.get('x-seymour-status')) || r.status;
    if (!r.ok) { let said = null; try { said = (await r.json()).error; } catch { /* not ours */ } note(s, service, words, status === 404 ? 'Answered' : 'Failed'); if (said === 'no_key' || said === 'not_ready' || said === 'not_configured' || said === 'not_set_up' || said === 'key_refused') throw new NoAnswer('key', `${service.Name} needs a key that Seymour does not have yet.`); const [kind, why] = (status === 503 && r.headers.get('x-seymour-status') ? WHY[502] : null) ?? WHY[status] ?? ['failed', `${service.Name} did not answer (${status}).`]; throw new NoAnswer(kind, why); }
    if (as === 'blob') { let b; try { b = await r.blob(); } catch { note(s, service, words, 'Failed'); throw new NoAnswer('failed', 'The picture was cut off.'); } note(s, service, words, 'Answered', b.size); return b; }
    let text; try { text = await wordsOf(r); } catch { note(s, service, words, 'Failed'); throw new NoAnswer('failed', 'The answer was cut off.'); }
    let out = text; if (as === 'json') try { out = JSON.parse(text); } catch { note(s, service, words, 'Failed'); throw new NoAnswer('failed', `${service.Name} sent something Seymour could not read.`); }
    note(s, service, words, 'Answered', text.length); return out;
  }
  const out = (url, as) => `/api/fetch?${as === 'json' ? 'as=json&' : ''}url=${encodeURIComponent(url)}`;
  return { json: (key, words, url) => ask(key, words, out(url, 'json'), 'json'), text: (key, words, url) => ask(key, words, out(url), 'text'), picture: (key, words, url) => ask(key, words, out(url), 'blob'), relay: (key, words, path) => ask(key, words, path, 'json'), keyed: (key, words, who, path) => ask(key, words, `/api/svc/keyed/${who}?path=${encodeURIComponent(path)}`, 'json') };
}
