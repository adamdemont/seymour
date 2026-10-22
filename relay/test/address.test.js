// Which addresses the relay refuses: every private, local or odd form we know of.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkAddress, RefusedAddress } from '../src/address.js';

const refused = [
  'http://localhost/', 'http://LOCALHOST./', 'http://foo.localhost/', 'http://printer.local/', 'http://nas.lan/', 'http://router.home/',
  'http://intranet/', 'http://server.internal/', 'http://x.home.arpa/', 'http://abcdef.onion/',
  'http://127.0.0.1/', 'http://127.1/', 'http://2130706433/', 'http://0x7f000001/', 'http://0x7f.1/', 'http://0177.0.0.1/', 'http://017700000001/',
  'http://0.0.0.0/', 'http://10.1.2.3/', 'http://172.16.0.1/', 'http://172.31.255.255/', 'http://192.168.1.1/', 'http://169.254.169.254/latest/meta-data/',
  'http://100.64.0.1/', 'http://100.127.255.255/', 'http://192.0.0.1/', 'http://198.18.0.1/', 'http://224.0.0.1/', 'http://255.255.255.255/',
  'http://[::1]/', 'http://[::]/', 'http://[::ffff:127.0.0.1]/', 'http://[::ffff:7f00:1]/', 'http://[::ffff:10.0.0.1]/', 'http://[fc00::1]/', 'http://[fd12:3456::1]/',
  'http://[fe80::1]/', 'http://[ff02::1]/', 'http://[64:ff9b::7f00:1]/', 'http://[2002:7f00:1::]/', 'http://[2001:db8::1]/',
  'ftp://example.com/', 'file:///etc/passwd', 'javascript:alert(1)', 'data:text/html,hi', 'gopher://example.com/',
  'http://user:pass@example.com/', 'http://example.com:22/', 'http://example.com:6379/', 'https://example.com:3000/',
  'not a url', '', `https://example.com/${'a'.repeat(2100)}`,
];
const allowed = [
  'https://example.com/feed.xml', 'http://example.com/', 'https://blog.example.co.uk/rss?x=1', 'https://example.com:443/', 'http://example.com:8080/feed',
  'https://8.8.8.8/', 'https://1.1.1.1/dns-query', 'https://172.15.0.1/', 'https://172.32.0.1/', 'https://100.63.0.1/', 'https://[2606:4700:4700::1111]/',
  'https://xn--bcher-kva.example/', 'https://localhost.example.com/', 'https://www.reddit.com/r/selfhosted/.rss',
];

test('private, local and odd addresses are refused', () => {
  for (const u of refused) assert.throws(() => checkAddress(u), RefusedAddress, `should refuse ${u.slice(0, 60)}`);
});

test('ordinary public addresses are allowed', () => {
  for (const u of allowed) assert.doesNotThrow(() => checkAddress(u), `should allow ${u}`);
});
