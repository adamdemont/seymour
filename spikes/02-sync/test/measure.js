// How big and how slow is sync for a realistic library? Builds a 50,000-post library
// with the same made-up posts as spike 1 and measures log files, snapshots, encryption,
// and how long a new device takes to start.
//
//   node spikes/02-sync/test/measure.js [posts=50000]

import { openDb, MemoryCloud, random } from './harness.js';
import { Replica } from '../engine/replica.js';
import { Syncer } from '../engine/syncer.js';
import { createEncryption, encodeStream, decodeStream, decodeFile, ARGON2_DEFAULTS } from '../engine/codec.js';

const total = Number(process.argv[2] || 50000);
const MB = (b) => `${(b / 1e6).toFixed(1)} MB`;
const s = (ms) => (ms >= 1000 ? `${(ms / 1000).toFixed(1)} s` : `${Math.round(ms)} ms`);
const timed = async (fn) => { const t0 = performance.now(); const value = await fn(); return { value, ms: performance.now() - t0 }; };

// Spike 1's post generator, so sizes match what the phones were tested with.
function makeGenerator(rand) {
  const syllables = ['ka', 'lo', 'mi', 'ter', 'van', 'su', 'ra', 'pel', 'no', 'dis', 'qua', 'ber', 'ton', 'li', 'ex', 'mar', 'go', 'fen', 'ru', 'sa', 'tic', 'pro', 'den', 'al', 'ves', 'cor', 'um', 'zi', 'hal', 'ost'];
  const words = new Set();
  while (words.size < 4000) {
    let w = '';
    for (let i = 0, n = 1 + rand.int(3); i < n; i += 1) w += rand.pick(syllables);
    words.add(w);
  }
  const vocab = [...words];
  const sentence = (n) => Array.from({ length: n }, () => { const r = rand(); return vocab[Math.floor(r * r * vocab.length)]; });
  return (i, feeds) => {
    const title = sentence(6 + rand.int(6));
    const body = sentence(80 + rand.int(140));
    title[0] = title[0][0].toUpperCase() + title[0].slice(1);
    const f = feeds[i % feeds.length];
    return {
      key: `${f}-${rand.id(16)}`,
      values: {
        feed: f, title: title.join(' '), author: `Author ${1 + rand.int(400)}`, link: `https://example.com/${f}/${i}`,
        published_at: Date.UTC(2026, 9, 21) - Math.floor(((total - i) / total) * 3 * 365 * 86400000),
        content: `<p>${body.join(' ')}</p>`, is_read: 0, is_favorite: 0,
      },
    };
  };
}

const rand = random(20261021);
const gen = makeGenerator(rand);
const feeds = Array.from({ length: 400 }, (_, i) => `f${i}`);
const rows = [];

console.log(`Seymour sync measurements, ${total.toLocaleString()} posts from ${feeds.length} feeds\n`);

// Device A builds the library through the sync engine, as if it had fetched every post.
const a = new Replica(await openDb(), { deviceId: 'aaaaaaaaaaaa' });
const cloud = new MemoryCloud({ rand });
const syncA = new Syncer({ replica: a, cloud: cloud.view(), libraryId: 'measure' });
const build = await timed(() => a.batch(({ put }) => {
  for (const f of feeds) put('feeds', f, { url: `https://example.com/${f}/feed.xml`, title: `Feed ${f}`, feed_type: 'blog', category: null, position: f });
  for (let i = 0; i < total; i += 1) { const p = gen(i, feeds); put('posts', p.key, p.values); }
}));
rows.push(['Record 50,000 new posts as sync changes', s(build.ms)]);

const push = await timed(() => syncA.push());
rows.push(['Upload them as log files (compress, write)', `${s(push.ms)}, ${syncA.stats.logsWritten} files, ${MB(syncA.stats.bytesWritten)}`]);
const rawPosts = a.all('SELECT sum(length(content) + length(title) + length(link) + length(author)) AS n FROM posts')[0].n;
rows.push(['Post text, uncompressed', MB(rawPosts)]);

// A day of normal use: 500 new posts, 400 marked read, a few favorites.
const day = new Replica(await openDb(), { deviceId: 'dddddddddddd' });
const daySync = new Syncer({ replica: day, cloud: new MemoryCloud({ rand }).view(), libraryId: 'measure' });
day.batch(({ put }) => { for (let i = 0; i < 500; i += 1) { const p = gen(i, feeds); put('posts', p.key, p.values); } });
const dayKeys = day.all('SELECT key FROM posts').map((r) => r.key);
for (let i = 0; i < 400; i += 1) day.set('posts', dayKeys[i], { is_read: 1 });
for (let i = 0; i < 10; i += 1) day.set('posts', dayKeys[i], { is_favorite: 1 });
await daySync.push();
rows.push(['A day of reading: 500 new posts, 400 read, 10 favorites', `${MB(daySync.stats.bytesWritten)} in ${daySync.stats.logsWritten} file(s)`]);
day.close();

// Marking 20,000 posts read at once.
const keys = a.all('SELECT key FROM posts LIMIT 20000').map((r) => r.key);
const markAll = await timed(() => a.batch(({ set }) => { for (const k of keys) set('posts', k, { is_read: 1 }); }));
const before = syncA.stats.bytesWritten;
await syncA.push();
rows.push(['Mark 20,000 posts read: record, then upload', `${s(markAll.ms)}; ${MB(syncA.stats.bytesWritten - before)}`]);

// Snapshot for a new device.
const snap = await timed(() => syncA.writeSnapshot());
rows.push(['Write a snapshot of the whole library', `${s(snap.ms)}, ${MB(snap.value.bytes)}`]);

// Encrypted snapshot.
const enc = await timed(() => createEncryption('correct horse battery staple', 'measure', ARGON2_DEFAULTS));
rows.push(['Unlock with a passphrase (Argon2id, 64 MiB)', s(enc.ms)]);
const stream = async (key) => { const pieces = []; for await (const p of encodeStream({ kind: 'snapshot', library: 'measure', device: 'aaaaaaaaaaaa' }, a.snapshotRecords(), key)) pieces.push(p); return pieces; };
const size = (pieces) => pieces.reduce((n, p) => n + p.length, 0);
const plain = await timed(() => stream(null));
const locked = await timed(() => stream(enc.value.key));
rows.push(['Snapshot: compress only / compress and encrypt', `${s(plain.ms)} / ${s(locked.ms)}; ${MB(size(plain.value))} / ${MB(size(locked.value))}`]);
const opened = await timed(async () => { const { records } = await decodeStream(locked.value); let n = 0; for await (const r of records(enc.value.key)) n += r ? 1 : 0; return n; });
rows.push(['Snapshot: decrypt and decompress', `${s(opened.ms)} (${opened.value.toLocaleString()} records)`]);

// A new device starts from that snapshot.
const b = new Replica(await openDb(), { deviceId: 'bbbbbbbbbbbb' });
const syncB = new Syncer({ replica: b, cloud: cloud.view(), libraryId: 'measure' });
const boot = await timed(() => syncB.bootstrap());
rows.push(['New device: download, open and load the snapshot', s(boot.ms)]);
const match = JSON.stringify(b.dump()) === JSON.stringify(a.dump());
rows.push(['New device matches the original', match ? 'Yes' : 'NO']);

// Applying another device's log of 5,000 new posts.
const c = new Replica(await openDb(), { deviceId: 'cccccccccccc' });
const logFile = [...cloud.files.keys()].find((p) => p.startsWith('logs/'));
const { body } = await decodeFile(cloud.files.get(logFile).bytes, null);
const applyLog = await timed(() => c.applyRemote('aaaaaaaaaaaa', 5000, body));
rows.push([`Apply one log file of ${body.length.toLocaleString()} new posts on another device`, s(applyLog.ms)]);

// Replaying every change instead of using a snapshot.
const d = new Replica(await openDb(), { deviceId: 'eeeeeeeeeeee' });
const syncD = new Syncer({ replica: d, cloud: cloud.view(), libraryId: 'measure' });
for (const p of [...cloud.files.keys()].filter((x) => x.startsWith('snapshots/'))) cloud.files.delete(p);
const replay = await timed(() => syncD.pull());
rows.push(['New device without a snapshot: replay every log file', s(replay.ms)]);

const width = Math.max(...rows.map((r) => r[0].length));
for (const [k, v] of rows) console.log(`${k.padEnd(width)}  ${v}`);
console.log(`\nSync bookkeeping in the database: ${a.all('SELECT count(*) AS n FROM sync_clock')[0].n.toLocaleString()} stamp rows`);
