// Which addresses the relay will fetch.
//
// The relay fetches feeds and pages for the app, so it must never be turned against
// private networks or Cloudflare itself (server-side request forgery). Only plain web
// addresses on public hosts and the usual web ports are allowed. Every redirect is
// checked again. Cloudflare also refuses to connect to private addresses, even through
// a public name that points at one; this is the relay's own layer on top of that.
//
// The URL parser has already turned odd ways of writing an IP address (2130706433,
// 0x7f.1, 0177.0.0.1) into normal dotted form, so checking that form covers them.

export const MAX_URL_LENGTH = 2048;
const PORTS = new Set(['', '80', '443', '8080', '8443']);

export class RefusedAddress extends Error {
  constructor(reason) { super(reason); this.name = 'RefusedAddress'; }
}

function ipv4(host) {
  const m = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(host);
  if (!m) return null;
  const parts = m.slice(1).map(Number);
  return parts.every((p) => p <= 255) ? parts : null;
}

// Ranges that aren't the public internet (RFC 6890 and friends).
function privateV4([a, b, c]) {
  return a === 0 || a === 10 || a === 127 || a >= 224 // this network, private, loopback, multicast and reserved
    || (a === 100 && b >= 64 && b <= 127) // shared address space (carrier-grade NAT)
    || (a === 169 && b === 254) // link-local, including cloud metadata addresses
    || (a === 172 && b >= 16 && b <= 31)
    || (a === 192 && b === 168)
    || (a === 192 && b === 0 && (c === 0 || c === 2)) // protocol assignments, documentation
    || (a === 198 && (b === 18 || b === 19)) // benchmarking
    || (a === 198 && b === 51 && c === 100) || (a === 203 && b === 0 && c === 113); // documentation
}

function expandV6(host) {
  let h = host.replace(/^\[|\]$/g, '').toLowerCase();
  if (h.includes('%')) return null; // zone ids are never public
  // An embedded IPv4 address at the end (::ffff:1.2.3.4) becomes two groups.
  const tail = /(\d+\.\d+\.\d+\.\d+)$/.exec(h);
  if (tail) {
    const v4 = ipv4(tail[1]);
    if (!v4) return null;
    h = h.slice(0, -tail[1].length) + `${((v4[0] << 8) | v4[1]).toString(16)}:${((v4[2] << 8) | v4[3]).toString(16)}`;
  }
  const [head, rest] = h.split('::');
  if (h.split('::').length > 2) return null;
  const left = head ? head.split(':') : [];
  const right = rest !== undefined && rest !== '' ? rest.split(':') : [];
  const missing = 8 - left.length - right.length;
  if (rest === undefined ? left.length !== 8 : missing < 1) return null;
  const groups = [...left, ...Array(rest === undefined ? 0 : missing).fill('0'), ...right].map((g) => parseInt(g, 16));
  return groups.length === 8 && groups.every((g) => g >= 0 && g <= 0xffff) ? groups : null;
}

function privateV6(g) {
  if (g.every((x) => x === 0)) return true; // ::
  if (g.slice(0, 7).every((x) => x === 0) && g[7] === 1) return true; // ::1
  if (g.slice(0, 5).every((x) => x === 0) && (g[5] === 0xffff || g[5] === 0)) {
    // IPv4-mapped or -compatible: judge the IPv4 address inside
    return privateV4([g[6] >> 8, g[6] & 255, g[7] >> 8]);
  }
  if (g.slice(0, 4).every((x) => x === 0) && g[4] === 0xffff && g[5] === 0) return privateV4([g[6] >> 8, g[6] & 255, g[7] >> 8]); // IPv4-translated (::ffff:0:a.b.c.d)
  if (g[0] === 0x64 && g[1] === 0xff9b && g[2] === 1) return true; // NAT64 for one network's own use
  if (g[0] === 0x64 && g[1] === 0xff9b) return privateV4([g[6] >> 8, g[6] & 255, g[7] >> 8]); // NAT64
  return (g[0] & 0xfe00) === 0xfc00 // unique local
    || (g[0] & 0xffc0) === 0xfe80 // link-local
    || (g[0] & 0xffc0) === 0xfec0 // site-local, retired
    || (g[0] === 0x100 && g[1] === 0 && g[2] === 0) // discard-only
    || (g[0] === 0x3fff && g[1] < 0x1000) || g[0] === 0x5f00 // documentation, segment routing
    || (g[0] & 0xff00) === 0xff00 // multicast
    || (g[0] === 0x2001 && g[1] === 0x0db8) // documentation
    || (g[0] === 0x2001 && g[1] < 0x200) // protocol assignments (Teredo and others)
    || g[0] === 0x2002; // 6to4, which can wrap private IPv4
}

const LOCAL_NAMES = /(^|\.)(localhost|local|localdomain|internal|intranet|lan|home|corp|home\.arpa|in-addr\.arpa|ip6\.arpa|onion)$/i;

// Addresses that may carry a secret: a private calendar, a paid podcast's personal feed,
// a feed with a key in it. The relay never lets Cloudflare's shared cache keep a copy of
// these, even briefly. A path part that looks like a key is the same rule the device's
// logs use to mask one (docs/logs.md, "Privacy"); query parameters are judged by name.
const SECRET_WORD = /token|secret|signature|passw|apikey|api_key|private|credential/i;
const SECRET_NAME = new Set(['auth', 'key', 'sig', 'sid', 'pass', 'session', 'jwt', 'otp', 'hash']);
export function looksPrivate(url) {
  for (const part of url.pathname.split('/')) {
    if (/^private/i.test(part)) return true;
    if (part.length >= 16 && /\d/.test(part) && /[a-z]/i.test(part)) return true;
  }
  for (const name of url.searchParams.keys()) {
    if (SECRET_WORD.test(name) || name.toLowerCase().split(/[^a-z0-9]+/).some((w) => SECRET_NAME.has(w))) return true;
  }
  return false;
}

// Returns the parsed URL if the relay may fetch it; throws RefusedAddress otherwise.
export function checkAddress(raw) {
  if (typeof raw !== 'string' || !raw) throw new RefusedAddress('No address given.');
  if (raw.length > MAX_URL_LENGTH) throw new RefusedAddress('The address is too long.');
  let url;
  try { url = new URL(raw); } catch { throw new RefusedAddress("That isn't a web address."); }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') throw new RefusedAddress('Only http and https addresses can be fetched.');
  if (url.username || url.password) throw new RefusedAddress("Addresses with a user name or password can't be fetched.");
  if (!PORTS.has(url.port)) throw new RefusedAddress(`Port ${url.port} isn't allowed.`);
  const host = url.hostname.toLowerCase().replace(/\.$/, '');
  if (!host) throw new RefusedAddress('The address has no host.');
  const v4 = ipv4(host);
  if (v4) {
    if (privateV4(v4)) throw new RefusedAddress('That address is on a private or reserved network.');
    return url;
  }
  if (host.startsWith('[') || host.includes(':')) {
    const v6 = expandV6(host);
    if (!v6 || privateV6(v6)) throw new RefusedAddress('That address is on a private or reserved network.');
    return url;
  }
  if (!host.includes('.')) throw new RefusedAddress('That name only works inside a private network.');
  if (LOCAL_NAMES.test(host)) throw new RefusedAddress('That name only works inside a private network.');
  if (/^\d+$/.test(host.split('.').pop())) throw new RefusedAddress("That isn't a valid address."); // e.g. 1.2.3 or 1.2.3.4.5
  return url;
}
