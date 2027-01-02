// The only part of the new app that talks to Dropbox, Google Drive or OneDrive. The page itself may reach nobody but Seymour; this file is served with its
// own rule, which allows those three and nothing else (security/csp.js, CLOUD). It sees sealed files and your sign-in, never your library or its key.
import { finishSignIn, forgetSignIn, saveSignIn, signInFor, tokensFor } from '../../sync/cloud/signin.js';
import { accountOf, cloudPlace } from '../../sync/cloud/places.js';

const ID = 'next'; let signIn = null; let folder = null; let asks = 0; const waiting = new Map();
/** The page keeps the sign-in, sealed with the library. A new one is used only once the page says it is kept: Microsoft takes the old one back. */
const keep = (x) => new Promise((ok, no) => { const n = ++asks; waiting.set(n, [ok, no]); postMessage({ keep: x, n }); });
const store = { get: async () => signIn, set: async (_, x) => { signIn = x; await keep(x); }, delete: async () => { signIn = null; await keep(null); } };
const env = { origin: self.location.origin, store: async () => store, locks: null };
const DO = {
  /** Back from the sign-in page: swaps the one-time code. started: what the page kept in this tab before it left. */
  async finish({ search, started }) { const r = await finishSignIn(search, { ...env, session: { getItem: () => started, removeItem() {} } }); const account = await accountOf(r.kind, r.signIn.access_token).catch(() => null); return { ...r.signIn, account }; },
  /** Uses a sign-in. name: the library's folder there. Says who it belongs to. */
  async open({ signIn: x, name }) { signIn = x; folder = cloudPlace(x.kind, tokensFor(ID, env)).library(name); return signInFor(ID, env); },
  list: ({ which }) => folder.list(which), read: ({ path }) => folder.read(path), write: ({ path, bytes, o }) => folder.write(path, bytes, o), remove: ({ path }) => folder.remove(path),
  keep: () => saveSignIn(ID, signIn, env), forget: () => forgetSignIn(ID, env),
};
addEventListener('message', async ({ data: { id, what, x, kept, n, bad } }) => {
  if (kept) { const w = waiting.get(n); waiting.delete(n); if (bad) w?.[1](new Error(bad)); else w?.[0](); return; }
  try { if (!Object.hasOwn(DO, what)) throw new Error('Not something this does.'); const r = await DO[what](x ?? {}); postMessage({ id, r }); } catch (e) { postMessage({ id, e: { name: e.name, message: e.message, status: e.status, code: e.code } }); }
});
