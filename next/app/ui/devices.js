// Keeps this device in step with your others, through a folder they all reach or your own Dropbox, Google Drive or OneDrive. Off until you turn it on. What is swapped is sealed on
// this device (library/sync.js), and what must stay here never goes (library/stays.js).
import { Cloud, labelOf, leaveFor, ready as cloudsReady, returned } from './cloud.js';
import { html, useEffect, useState, app, redraw, toast, ask, Fold, Icon, Switch, saveSetting, setting } from './base.js';
import * as vault from './vault.js';
import { isSample } from '../core/starter.js';
import { plainRow } from '../core/backup.js';
import { Together } from '../core/together.js';
import { Stays } from '../../library/stays.js';
import { Sync } from '../../library/sync.js';
import { shareFiles } from '../../library/share-files.js';
import { came, idOf, isSealed } from './files.js';
import { allowFolder, folderSupported, forgetFolder, LocalFolder, NeedsPermission, rememberedFolder, rememberFolder } from '../../../sync/folder.js';
import { niceTime } from '../core/dates.js';

/** What the screens show. */
export const devices = { on: false, busy: false, where: null, kind: null, at: null, say: null, ask: false, out: false, held: [] };
export const canFolder = () => folderSupported() && window.top === window;
const MINE = 'next'; const PLACE = 'sync-place'; const SIGNIN = 'sync-cloud'; const NAME = 'Seymour library'; const LOCK = 'library.json'; const EVERY = 120000; const SOON = 4000;
const text = (x) => new TextEncoder().encode(JSON.stringify(x)); const show = (x) => { Object.assign(devices, x); redraw(); };
let sync = null; let both = null; let folder = null; let handle = null; let timer = null; let running = null; let mine = null;

/** What is at a place: the folder the shared library is in, and its lock file, or null when there is none yet. */
async function look(f) { try { return JSON.parse(new TextDecoder().decode(await f.read(LOCK))); } catch (e) { if (e.status === 404) return null; throw e instanceof SyntaxError ? new Error('The library file there is damaged, or still arriving. Try again in a minute.') : e; } }
/** Lets the person pick a folder. Null when they close the box. A place is { kind, name, f, lock }, and what it takes to open it again. */
export async function pick() { let h; try { h = await globalThis.showDirectoryPicker({ mode: 'readwrite', id: 'seymour-share' }); } catch (e) { if (e.name === 'AbortError') return null; throw e; } const f = new LocalFolder({ handle: h }).library(NAME); return { kind: 'folder', name: h.name, f, lock: await look(f), handle: h }; }
const REFUSED = { declined: 'You said no there, so nothing was connected.', stale: 'That sign-in took too long. Start it again.', 'other-tab': 'That sign-in was started in another window. Start it again here.', 'no-lasting': 'It only gave Seymour access for an hour. Start again, and agree to everything it asks.' };
/** Back from a cloud's sign-in page: the place there. */
export async function arrive(r) {
  const c = new Cloud(); try { const signIn = await c.finish(r); let latest = signIn; c.keep = async (x) => { latest = x; }; await c.open(signIn, NAME); const lock = await look(c); return { kind: r.kind, name: labelOf(r.kind), account: signIn.account?.email ?? null, f: c, lock, get signIn() { return latest; } }; }
  catch (e) { c.close(); throw new Error(e.name === 'SignInRefused' ? REFUSED[e.code] ?? `${labelOf(r.kind)} did not finish the sign-in. Try again.` : e.message); }
}
const leave = (p) => p.f.close?.();
async function keepPlace(p) { const lib = await vault.library(); if (p.handle) await rememberFolder(MINE, p.handle); if (p.signIn) await lib.keep(SIGNIN, p.signIn); await lib.keep(PLACE, { kind: p.kind, name: p.name, account: p.account ?? null }); leave(p); }

/** Starts sharing this library through the place that was picked. */
export async function turnOn(p) {
  const lib = await vault.library(); const lock = await look(p.f); if (lock && lock.lock?.library !== lib.id) { leave(p); throw new Error(`${p.name} already holds another Seymour library. Pick another place, or open that library on a new device.`); }
  if (!lock) await p.f.write(LOCK, text(await lib.lockFile()), { ifAbsent: true }); await keepPlace(p); await begin();
}
/** On a new device: opens the library there with its password or recovery code. False when neither fits. */
export async function joinFrom(p, secret) { if (!p.lock) throw new Error(noneYet(p)); if (!(await vault.join(p.lock, secret))) return false; await keepPlace(p); return true; }
const noneYet = (p) => `There is no shared library in ${p.kind === 'folder' ? `the folder ${p.name}` : p.name} yet. On your other device, open Backup and devices and turn it on first.`;
/** This device stops. What it has stays here, and the folder and the other devices keep theirs. */
export async function turnOff() { const lib = await vault.library(); if (folder?.forget) await folder.forget().catch(() => { /* forgotten here either way */ }); await lib.keep(PLACE, null); for (const n of ['sync', 'sync-touched', 'sync-moving', SIGNIN]) await lib.keep(n, null); await forgetFolder(MINE); end(); show({ on: false, where: null, kind: null, at: null, say: null, ask: false, out: false, held: [] }); }
/** The browser asks again after a restart, and only a press can answer. */
export async function allow() { if (handle && (await allowFolder(handle))) { show({ ask: false, say: null }); await now(); } }

/** Called once the library is open. Does nothing unless sharing was turned on here. */
export async function begin() {
  if (isSample()) return; const back = returned(); if (back?.why === 'on') { try { const had = await (await vault.library()).kept(PLACE); if (had) await reconnect(back); else { await turnOn(await arrive(back)); toast(ON); } return; } catch (e) { toast(e.message); } }
  const lib = await vault.library(); const place = await lib.kept(PLACE); if (!place) return; vault.share(true); show({ on: true, where: place.name, kind: place.kind });
  // One window does the swapping; the others only write down what they changed.
  if (mine) return; const leave = new AbortController(); mine = leave; const hold = async () => { await ready(lib); await new Promise((r) => { leave.signal.addEventListener('abort', r); }); };
  const fail = (e) => { if (e.name === 'AbortError') return; console.error(e); show({ busy: false, say: e.message }); }; (navigator.locks ? navigator.locks.request('seymour-devices', { signal: leave.signal }, hold) : hold()).catch(fail);
}
async function ready(lib) {
  const store = app.store; const place = await lib.kept(PLACE); if (!place) return;
  if (place.kind === 'folder') { handle = await rememberedFolder(MINE); if (!handle) { show({ say: 'The browser forgot which folder it was. Stop here, then pick it again.', ask: false }); return; } folder = new LocalFolder({ handle }).library(NAME); }
  else { const signIn = await lib.kept(SIGNIN); if (!signIn?.refresh_token) { show({ out: true, say: null }); return; } folder = new Cloud((x) => lib.keep(SIGNIN, x)); await folder.open(signIn, NAME); }
  const fresh = await app.comesWith(); if (app.store !== store) return; const shipped = new Map(); for (const [n, d] of fresh.data) for (const k of d.keys.keys()) shipped.set(`${n}|${k}`, plainRow(fresh, n, k));
  const kept = await lib.kept('sync'); sync = new Sync({ folder, library: lib.id, key: lib.key, tables: store.tables, kept, keep: (x) => lib.keep('sync', x), built: (id) => shipped.get(id) ?? null }); both = new Together({ store, sync, stays: new Stays(store.tables), shipped });
  document.addEventListener('visibilitychange', wake); addEventListener('online', wake); store.listeners.add(soon); await now();
}
const wake = () => { if (!document.hidden) later(500); }; const later = (ms) => { clearTimeout(timer); timer = setTimeout(now, ms); }; const soon = () => { if (!running) later(SOON); };
function end() { clearTimeout(timer); vault.share(false); mine?.abort(); mine = null; folder?.close?.(); sync = both = folder = handle = null; document.removeEventListener('visibilitychange', wake); removeEventListener('online', wake); app.store?.listeners.delete(soon); }
export const close = end;

/** One round now. Two at once are one. */
export function now() { clearTimeout(timer); return (running ??= round().finally(() => { running = null; if (sync) later(document.hidden ? EVERY * 5 : EVERY); })); }
/** The big files, after the changes. Says what is worth knowing, or nothing. */
async function files(s, store) {
  const on = () => s === sync && app.store === store && vault.isOpen(); const wanted = store.where('Attachments', isSealed, { trashed: true }).map((a) => a.Key); const have = new Set((await vault.fileIds()).filter((x) => x.startsWith('file-')).map((x) => x.slice(5)));
  const r = await shareFiles({ sync: s, wanted, have, on, read: (k) => vault.getFile(idOf({ Key: k })), keep: (k, b) => vault.putFile(idOf({ Key: k }), b) }); if (r.got) { came.n++; redraw(); }
  const n = (x) => (x === 1 ? 'One recording or paper' : `${x} recordings or papers`); const bad = r.problems.filter((p) => p.why === 'damaged').length;
  return r.problems.some((p) => p.why === 'room') ? 'The records are in step. This device has no room for all the recordings and papers.' : bad ? `${n(bad)} could not be read from the folder. Seymour tries again by itself.` : r.waiting ? `${n(r.waiting)} ${r.waiting === 1 ? 'is' : 'are'} still on the way from your other device.` : null;
}
async function round() {
  const s = sync; const b = both; const store = app.store; if (!s || !store || !vault.isOpen()) return; show({ busy: true });
  try {
    const lib = await vault.library(); if (!(await lib.kept(PLACE))) { end(); show({ on: false, busy: false, where: null, at: null, say: null, held: [] }); return; } // stopped in another window
    let seen = vault.justNow(); let list = b.out(new Set([...(await vault.touched()), ...seen])); await s.add(list); await vault.told();
    const lock = JSON.parse(new TextDecoder().decode(await folder.read(LOCK))); if (await lib.follows(lock)) toast('Your password or recovery code was changed on your other device. Use the new one here, too.'); else { const ours = await lib.lockFile(); if ((ours.lock.changedAt ?? 0) > (lock.lock.changedAt ?? 0)) await folder.write(LOCK, text(ours)); }
    const r = await s.round(); const wrote = await vault.touched(); if (app.store !== store || s !== sync) return; seen = vault.justNow();
    // From here to putIn() nothing waits, so nothing can be typed in between.
    list = b.out(new Set([...wrote, ...seen])); const got = b.in(); const twice = b.remember(r.lost); if (twice.length) toast(`${twice.length === 1 ? `"${twice[0].title}" was` : `${twice.length} records were`} changed on two devices. The newer change counts, and the other is on its page, under History.`); await vault.putIn(Object.keys(got)); await s.add(list); await vault.told(); if (list.length) await s.send();
    const f = await files(s, store);
    const newer = r.problems.some((p) => p.why === 'newer'); show({ busy: false, at: Date.now(), ask: false, held: r.problems, say: newer ? 'One of your devices has a newer Seymour. Update this one to see its changes.' : r.problems.find((p) => p.why === 'clock')?.say ?? (r.problems.length ? 'A file from one of your devices could not be read yet. Seymour tries again by itself.' : f) });
  } catch (e) {
    if (e.name === 'AbortError' || s !== sync) return; if (e.name === 'SignedOut') { show({ busy: false, out: true, say: null }); return; } if (e instanceof NeedsPermission || e.name === 'NeedsPermission') { show({ busy: false, ask: true, say: null }); return; } console.warn('Keeping in step:', e); show({ busy: false, say: e.status === 404 ? 'The shared library is no longer there. Nothing here was touched.' : e.status === 507 ? `${storage()} is out of room.` : navigator.onLine === false ? 'No connection. Changes wait here and go later.' : `It did not work this time, and tries again by itself: ${e.message}` });
  }
}

const storage = () => (devices.kind === 'folder' ? 'The folder' : devices.where);
const ON = 'It is on. On your other device, choose Open from my other device.';
/** Signed in again after the cloud ended the sign-in. The library must be the same one. */
async function reconnect(back) { const lib = await vault.library(); const p = await arrive(back); if (p.lock && p.lock.lock?.library !== lib.id) { leave(p); throw new Error(`That ${p.name} holds another Seymour library. Sign in with the account you used before.`); } if (!p.lock) await p.f.write(LOCK, text(await lib.lockFile()), { ifAbsent: true }); await keepPlace(p); end(); devices.out = false; await begin(); toast('Connected again.'); }

const STAYS = 'Some things never leave a device: protection orders, crime victim, custody safety and immigration records, with their files. Your cycle, pregnancy, recovery and ballot notes stay, too, unless you let them go along.';
/** The places to choose from: a folder where the browser can use one, and the clouds this site is set up for. */
function Places({ busy, folder: byFolder, cloud }) {
  const [l, setL] = useState(null); useEffect(() => { cloudsReady().then(setL); }, []);
  return html`<div class="sugb">${(l ?? []).map((k) => html`<button type="button" key=${k} disabled=${busy} onClick=${() => cloud(k)}>${labelOf(k)}</button>`)}${canFolder() && html`<button type="button" disabled=${busy} onClick=${byFolder}><${Icon} name="folder-output" size=${17} />A folder</button>`}</div>${l && !l.length && html`<p class="bnote">${canFolder() ? 'Dropbox, Google Drive and OneDrive need a connection.' : 'This needs a connection the first time.'}</p>`}`;
}
/** The private lists. Each stays here until you say otherwise, on each device for itself. */
const PRIVATE = [['sync-cycle', 'Cycle and birth control'], ['sync-pregnancy', 'Pregnancy'], ['sync-recovery', 'Recovery, slips and cravings'], ['sync-ballot-notes', 'Who and what you plan to vote for']];
const PrivateLists = () => html`<div class="plists"><${Fold} k="backup/private" name="Private lists" hint="They stay here unless you say so" body=${() => html`<p class="bnote">Turn one on here and on each other device that should have it. Turn it off, and it leaves the others and stays here.</p><ul class="rows">${PRIVATE.map(([k, name]) => html`<li class="row setrow"><span class="rmain"><span class="rt">${name}</span></span><${Switch} label=${`${name} may go to my other devices`} on=${setting(k) === 'true'} onChange=${(on) => saveSetting(k, on, name)} /></li>`)}</ul>`} /></div>`;
/** On the Backup page: what it does, what it is doing, and the way to stop. */
export function DevicesBlock() {
  const [busy, setBusy] = useState(false); const run = async (f) => { setBusy(true); try { await f(); } catch (e) { toast(e.message); } setBusy(false); }; const d = devices;
  const start = () => run(async () => { const p = await pick(); if (!p) return; await turnOn(p); toast(ON); });
  if (isSample()) return null; if (!d.on) return html`<section class="block"><h2>Keep your devices in step</h2><p>Use the same library on your phone and your computers. They swap changes through storage that is yours. Everything is encrypted before it leaves this device, so the storage holds only what it can't read.</p><p>Where should they meet?</p><${Places} busy=${busy} folder=${start} cloud=${(k) => run(() => leaveFor(k, 'on'))} /><p class="bnote">A cloud asks you to sign in, and Seymour gets only its own folder there. Photos, recordings and papers go along. ${STAYS}</p></section>`;
  const line = d.out ? `${d.where} ended Seymour's sign-in. Sign in again to go on. Nothing here is lost.` : d.ask ? 'The browser wants to ask you again before Seymour may use the folder.' : d.say ?? (d.busy && !d.at ? 'Working...' : d.at ? `In step at ${niceTime(d.at)}.` : 'Getting ready...');
  return html`<section class="block"><h2>Your devices keep in step</h2><p role="status">${line}</p><p class="bnote">Through ${d.kind === 'folder' ? `the folder ${d.where}` : d.where}. This is not a backup: what you delete on one device goes on all of them, so save a copy now and then. Photos, recordings and papers go along. ${STAYS}</p><div class="sugb">${d.out ? html`<button class="primary" disabled=${busy} onClick=${() => run(() => leaveFor(d.kind, 'on'))}>Sign in again</button>` : d.ask ? html`<button class="primary" onClick=${() => run(allow)}>Let Seymour use the folder</button>` : html`<button disabled=${d.busy || busy} onClick=${() => run(now)}>${d.busy ? 'Working...' : 'Check now'}</button>`}<button onClick=${() => ask('Stop on this device?', 'Everything here stays here, and your other devices keep theirs. They stop seeing each other\'s changes.', 'Stop', () => run(turnOff))}>Stop on this device</button></div><${PrivateLists} /></section>`;
}
/** On the front door of a new device. */
export function JoinForm({ done, back }) {
  const [p, setP] = useState(null); const [pw, setPw] = useState(''); const [busy, setBusy] = useState(false); const [err, setErr] = useState('');
  const take = async (f) => { setErr(''); setBusy(true); try { const x = await f(); if (x && !x.lock) { leave(x); setErr(noneYet(x)); } else if (x) setP(x); } catch (e) { setErr(e.message); } setBusy(false); };
  useEffect(() => { const r = returned(); if (r?.why === 'join') take(() => arrive(r)); }, []);
  const open = async (e) => { e.preventDefault(); if (!pw || busy) return; setBusy(true); setErr(''); try { if (await joinFrom(p, pw)) { done(); return; } setErr("That isn't the password or the recovery code of that library."); } catch (x) { setErr(x.message); } setBusy(false); };
  return html`<form onSubmit=${open}>${p ? html`<p>Found your library in ${p.kind === 'folder' ? `the folder ${p.name}` : p.name}. Use the same password as on your other device.</p><label class="fld"><span>Password or recovery code</span><input id="pw" type="password" autocomplete="current-password" value=${pw} onInput=${(e) => { setPw(e.target.value); setErr(''); }} /></label>` : busy ? html`<p role="status">Looking for your library...</p>` : html`<p>On your other device, open Backup and devices and turn on Keep your devices in step. Then choose the same place here.</p>`}${err && html`<p class="err" role="alert">${err}</p>`}${p ? html`<button type="submit" class="primary" disabled=${busy || !pw}>${busy ? 'Opening...' : 'Open'}</button>` : html`<${Places} busy=${busy} folder=${() => take(pick)} cloud=${(k) => take(() => leaveFor(k, 'join'))} />`}<button type="button" class="tiny" onClick=${back}>Go back</button></form>`;
}
