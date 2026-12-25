// What a hostile file, feed, site or shared copy can try, and what a screen, a spreadsheet or the browser's own history must never get.
import { test } from 'node:test'; import assert from 'node:assert/strict'; import { readFileSync, readdirSync } from 'node:fs';
const store = new Map(); const kv = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) };
globalThis.localStorage ??= kv; globalThis.sessionStorage ??= kv; globalThis.location ??= { hash: '', search: '', origin: 'http://127.0.0.1', pathname: '/', href: 'http://127.0.0.1/' }; globalThis.addEventListener ??= () => {}; globalThis.matchMedia ??= () => ({ matches: false, addEventListener() {} }); globalThis.window ??= globalThis; globalThis.document ??= { addEventListener() {}, querySelector: () => null, documentElement: { dataset: {} } };
const at = new URL('../app/', import.meta.url); const code = ['core', 'live', 'modules', 'ui', 'rules', 'content'].flatMap((d) => readdirSync(new URL(d, at)).filter((f) => f.endsWith('.js')).map((f) => [`${d}/${f}`, readFileSync(new URL(`${d}/${f}`, at), 'utf8')])); const quick = (f, ms) => { const t = Date.now(); const x = f(); assert.ok(Date.now() - t < ms, `took ${Date.now() - t} ms`); return x; };

test('the camera and microphone open only from the pieces that let them go again', () => {
  const own = new Map(code.filter(([, t]) => /\.getUserMedia\(/.test(t))); const known = ['modules/home-with.js', 'modules/live-fun.js', 'ui/capture.js', 'ui/files.js']; for (const f of own.keys()) assert.ok(known.includes(f), `${f} opens the camera or microphone: check that it asks on a press and lets go, then name it here`);
  for (const [f, t] of own) { assert.match(t, /getTracks\(\)[\s\S]{0,40}\.stop\(\)/, f); assert.match(t, /if \(gone\.current[^)]*\) (?:\{|return)/, `${f}: a page left while the browser is still asking lets go too`); }
});
test('nothing from outside is set as HTML, and only the relay is asked', () => {
  for (const [f, t] of code) { assert.doesNotMatch(t, /\.(?:innerHTML|outerHTML)\s*=[^=]|insertAdjacentHTML|document\.write\(|dangerouslySetInnerHTML/, f); assert.doesNotMatch(t, /fetch\((?:url|[a-z.]*URL|['"`]https?:)/, f); }
});
test('a link never runs code', async () => {
  const { safeAddress } = await import('../app/ui/safe-links.js'); const { h } = await import('../app/vendor/preact.js');
  for (const u of ['javascript:alert(1)', ' JaVaScRiPt:alert(1)', 'java\nscript:alert(1)', '\u0001javascript:alert(1)', 'data:text/html,<b>', 'vbscript:x', 'file:///etc/passwd', 'intent://x']) { assert.equal(safeAddress(u), false, u); assert.equal(h('a', { href: u }).props.href, undefined, u); }
  for (const u of ['https://example.com/a:b', 'http://example.com', '#r-Notes-1', 'data/starter.json', '/next/', 'mailto:a@example.com', 'tel:988', 'sms:555', 'blob:http://127.0.0.1/x', '?q=a:b']) assert.equal(h('a', { href: u }).props.href, u, u);
  assert.equal(h('img', { src: 'data:image/png;base64,AA' }).props.src, 'data:image/png;base64,AA'); assert.equal(h('iframe', { src: 'javascript:1' }).props.src, undefined);
});
test('a spreadsheet never runs what someone else wrote', async () => {
  const { cell } = await import('../app/core/docfile.js');
  for (const x of ['=1+1', '+1+1', '@SUM(A1)', "-1+1|cmd'!A0", '-1-HYPERLINK("x")', '\t=1', ' =1', '\r=1', '＝1', '- a line']) assert.match(cell(x), /^"?'/, JSON.stringify(x));
  for (const [x, y] of [['-12.50', '-12.50'], [-3, '-3'], ['-1,200', '"-1,200"'], ['Milk', 'Milk'], [true, 'Yes'], [null, ''], ['a "b", c', '"a ""b"", c"']]) assert.equal(cell(x), y);
  const { toCsv } = await import('../app/modules/entertainment.js'); assert.equal(toCsv([['=x', 'a']]), "'=x,a");
});
test('a hostile page or feed is read in a moment', async () => {
  const { plain } = await import('../app/live/keep.js'); const { readXml, feedLinks } = await import('../app/live/feeds.js'); const n = 100000;
  for (const x of ['<', '<script ', '<style>', '\r', ' \u00a0', '&#', '<br ']) quick(() => plain(x.repeat(n)), 900);
  for (const x of ['<', '</a>', '<a>', '<a', '<a x="', '&', '<!']) { quick(() => readXml(x.repeat(n)), 900); quick(() => readXml(`${x.repeat(n)}>`), 900); } quick(() => readXml(`${'<a>'.repeat(n / 2)}${'</b>'.repeat(n / 2)}`), 900); quick(() => readXml(`<a ${'b'.repeat(n)}>`), 900);
  quick(() => feedLinks('<link '.repeat(n), 'https://example.com'), 900); quick(() => feedLinks(`<link ${'b'.repeat(n)}>`, 'https://example.com'), 900);
  assert.equal(plain('a<script>x</script>b <b>c</b><SCRIPT src="q">y</Script >z</SCRIPT>d<style>s</style> &lt;e'), 'a b c d <e'); assert.equal(plain('one<br>two<p>three</p>four 3 < 4'), 'one\ntwothree\nfour 3 < 4');
  const x = readXml('<r><i a="1" b=\'2\'>one</i><i>two</x></i>3 < 4<j/></r>').k[0]; assert.deepEqual(x.k.map((k) => [k.n, k.t, k.a]), [['i', 'one', { a: '1', b: '2' }], ['i', 'two', {}], ['j', '', {}]]); assert.equal(x.t, '3 < 4');
});
test('only rows shaped like ours come out of a copy', async () => {
  const { cleanCopy } = await import('../app/core/backup.js'); const bad = JSON.parse('{"Notes|a":{"Key":"other","ID":1e308,"Title":{"x":1},"__proto__":{"y":1},"Body":"ok","CreatedAt":"soon","IsPinned":true},"Notes|b":null,"Notes|c":[1],"nobar":{"Key":"x"},"__proto__":{"Key":"p"},"No tes|d":{},"|e":{}}');
  const o = cleanCopy(bad); assert.deepEqual(o, { 'Notes|a': { Key: 'a', Body: 'ok', CreatedAt: null, IsPinned: true } }); assert.equal({}.y, undefined); for (const x of [null, 7, 'x', []]) assert.deepEqual(cleanCopy(x), {});
  assert.deepEqual(cleanCopy({ 'Notes|a': { Key: 'a', ID: 4, PersonID: '@k', N: 1.5, X: null, CreatedAt: 1 } }), { 'Notes|a': { Key: 'a', ID: 4, PersonID: '@k', N: 1.5, X: null, CreatedAt: 1 } });
});
test('a password people pick first is not let in, and a few words in a row are', async () => {
  const { strength } = await import('../app/ui/vault.js');
  for (const p of ['iloveyou1', 'Summer2026', 'Summer2026Summer2026', 'P@ssw0rd1234', 'password1234!!', 'abcdefghijklmnop', '123456789012', '1q2w3e4r5t1q2w3e4r5t', 'sunshine2026!', 'monkey123monkey', 'aaaaaaaaaaaaaaaa', 'qwertyuiop123', 'Tr0ub4dor&3']) assert.ok(strength(p)[0] < 2, p);
  for (const p of ['a dimension of sound', 'a dimension of mind', 'the witching hour', 'willoughby stop 13', 'correct horse battery staple', 'x7#Kq9!mZp2w']) assert.ok(strength(p)[0] >= 2, p);
});
test('a column with an odd name does not stop an import', async () => {
  const { lineUp } = await import('../app/core/importer.js'); const t = { columns: [{ name: 'Name' }] }; const s = { t: () => t };
  assert.deepEqual(lineUp(s, 'Tasks', ['constructor', '__proto__', 'toString', 'Name'], (x, n) => n), { 3: 'Name' }); assert.deepEqual(Object.keys(lineUp(s, 'Transactions', ['__proto__', 'constructor'], (x, n) => n)), []);
});
test('a small zip that opens into a huge file is stopped', async () => {
  const { unzip } = await import('../app/modules/health-files.js'); const { zip } = await import('../app/core/docfile.js'); const { deflateRawSync } = await import('node:zlib');
  const body = deflateRawSync(Buffer.alloc(2e6)); const name = Buffer.from('a.txt'); const head = Buffer.alloc(30); head.writeUInt32LE(0x04034b50, 0); head.writeUInt16LE(8, 8); head.writeUInt16LE(name.length, 26); const dir = Buffer.alloc(46); dir.writeUInt32LE(0x02014b50, 0); dir.writeUInt16LE(8, 10); dir.writeUInt32LE(body.length, 20); dir.writeUInt32LE(9, 24); dir.writeUInt16LE(name.length, 28); const end = Buffer.alloc(22); end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(1, 10); end.writeUInt32LE(51, 12); end.writeUInt32LE(35 + body.length, 16);
  const [f] = await unzip(new Blob([head, name, body, dir, name, end])); await assert.rejects(async () => new Response(await f.open(1e6)).arrayBuffer(), /too big/); assert.equal((await new Response(await f.open()).arrayBuffer()).byteLength, 2e6); assert.ok(zip);
});
test('an answer is not left in the browser cache, and an endless one is stopped', async () => {
  const { net } = await import('../app/live/net.js'); const s = { one: () => ({ ID: 1, IsOn: 1, Name: 'A site' }), all: () => [], save() {}, drop() {}, changed() {} }; let seen;
  assert.equal(await net(s, { fetcher: async (p, i) => { seen = i; return new Response('héllo'); } }).text('x', 'x', 'https://example.com'), 'héllo'); assert.equal(seen.cache, 'no-store'); assert.equal(seen.credentials, 'omit');
  let sent = 0; const endless = new ReadableStream({ pull(c) { sent += 4e6; c.enqueue(new Uint8Array(4e6)); } }); await assert.rejects(net(s, { fetcher: async () => new Response(endless) }).text('x', 'x', 'https://example.com'), /cut off/); assert.ok(sent < 5e7);
});
