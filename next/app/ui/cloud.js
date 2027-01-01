// The page's side of Dropbox, Google Drive and OneDrive. Everything that leaves goes through cloud.worker.js, which alone may reach them.
import workerURL from '../cloud.worker.js?worker&url';
import { scriptURL } from './trusted.js';
import { CLOUDS, startSignIn } from '../../../sync/cloud/signin.js';

export const KINDS = ['dropbox', 'google', 'microsoft']; export const labelOf = (kind) => CLOUDS[kind]?.label ?? 'your cloud';
const MINE = 'seymour-next-return'; const STARTED = 'seymour-signin:'; const session = () => { try { return sessionStorage; } catch { return null; } };
/** The clouds this site is set up for, in the order shown. None when there is no connection. */
export const ready = async () => { try { const c = await (await fetch('/api/config')).json(); return KINDS.filter((k) => c[k]?.ready); } catch { return []; } };
/** Off to the cloud's own sign-in page. It comes back to /connect/done, and app/new-app-return.js sends it on here. why: 'on' or 'join'. */
export async function leaveFor(kind, why) { const config = await (await fetch('/api/config')).json(); const url = await startSignIn(kind, { library: 'next', config }); session().setItem(MINE, JSON.stringify({ state: new URL(url).searchParams.get('state'), why, kind, at: Date.now() })); location.assign(url); }
/** Came back from a sign-in page a moment ago: { why, kind, search }, or null. */
export const returned = () => { try { const r = JSON.parse(session().getItem(MINE)); return r?.search && Date.now() - r.at < 15 * 60000 ? r : null; } catch { return null; } };
export const forgetReturn = () => session()?.removeItem(MINE);

/** One cloud, as the folder library/sync.js expects. keep(signIn) saves a renewed sign-in before it is used. */
export class Cloud {
  constructor(keep = async () => {}) {
    this.keep = keep; this.n = 0; this.waiting = new Map(); this.w = new Worker(scriptURL(workerURL), { type: 'module' });
    this.w.onmessage = async ({ data }) => {
      if ('keep' in data) { let bad = null; try { await this.keep(data.keep); } catch (e) { bad = e.message; } this.w.postMessage({ kept: true, n: data.n, bad }); return; }
      const p = this.waiting.get(data.id); this.waiting.delete(data.id); if (data.e) p?.[1](Object.assign(new Error(data.e.message), data.e)); else p?.[0](data.r);
    };
    this.w.onerror = (e) => { for (const [, no] of this.waiting.values()) no(new Error(e.message || 'The part that reaches your cloud did not start.')); this.waiting.clear(); };
  }
  ask(what, x) { return new Promise((ok, no) => { const id = ++this.n; this.waiting.set(id, [ok, no]); this.w.postMessage({ id, what, x }); }); }
  /** Finishes the sign-in this tab started. The one-time code and what was kept beside it are used up either way. */
  finish(r) { const key = STARTED + new URLSearchParams(r.search).get('state'); const started = session().getItem(key); session().removeItem(key); forgetReturn(); return this.ask('finish', { search: r.search, started }); }
  open(signIn, name) { return this.ask('open', { signIn, name }); }
  list(which) { return this.ask('list', { which }); } read(path) { return this.ask('read', { path }); } write(path, bytes, o) { return this.ask('write', { path, bytes, o }); } remove(path) { return this.ask('remove', { path }); }
  /** Ends Seymour's access at the cloud where it allows that, too. */
  forget() { return this.ask('forget'); }
  close() { this.w.terminate(); const gone = Object.assign(new Error('Closed.'), { name: 'AbortError' }); for (const [, no] of this.waiting.values()) no(gone); this.waiting.clear(); }
}
