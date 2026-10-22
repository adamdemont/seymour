// Real feeds of all six types, for checking the relay in one batch.
export const SAMPLES = [
  { type: 'blog', name: 'The Cloudflare Blog', url: 'https://blog.cloudflare.com/rss/' },
  { type: 'blog', name: 'The Verge', url: 'https://www.theverge.com/rss/index.xml' },
  { type: 'blog', name: 'xkcd', url: 'https://xkcd.com/atom.xml' },
  { type: 'blog', name: 'Ars Technica', url: 'https://feeds.arstechnica.com/arstechnica/index' },
  { type: 'blog', name: 'Daring Fireball', url: 'https://daringfireball.net/feeds/main' },
  { type: 'podcast', name: 'Planet Money (NPR)', url: 'https://feeds.npr.org/510289/podcast.xml' },
  { type: 'podcast', name: 'The Vergecast', url: 'https://feeds.megaphone.fm/vergecast' },
  { type: 'podcast', name: 'Lex Fridman Podcast', url: 'https://lexfridman.com/feed/podcast/' },
  { type: 'podcast', name: 'Syntax', url: 'https://feed.syntax.fm/' },
  { type: 'youtube', name: 'Marques Brownlee', url: 'https://www.youtube.com/feeds/videos.xml?channel_id=UCBJycsmduvYEL83R_U4JriQ' },
  { type: 'youtube', name: 'Fireship', url: 'https://www.youtube.com/feeds/videos.xml?channel_id=UCsBjURrPoezykLs9EqgamOA' },
  { type: 'youtube', name: 'Linus Tech Tips', url: 'https://www.youtube.com/feeds/videos.xml?channel_id=UCXuqSBlHAE6Xw-yeJA0Tunw' },
  { type: 'forum', name: 'r/selfhosted (Reddit)', url: 'https://www.reddit.com/r/selfhosted/.rss' },
  { type: 'forum', name: 'Hacker News', url: 'https://news.ycombinator.com/rss' },
  { type: 'forum', name: 'Hacker News (hnrss.org)', url: 'https://hnrss.org/frontpage' },
  { type: 'forum', name: 'Discourse Meta', url: 'https://meta.discourse.org/latest.rss' },
  { type: 'forum', name: 'Stack Overflow: javascript', url: 'https://stackoverflow.com/feeds/tag?tagnames=javascript&sort=newest' },
  { type: 'forum', name: 'Lemmy: technology', url: 'https://lemmy.world/feeds/c/technology.xml?sort=New' },
  { type: 'software', name: 'Node.js releases', url: 'https://github.com/nodejs/node/releases.atom' },
  { type: 'software', name: 'VS Code releases', url: 'https://github.com/microsoft/vscode/releases.atom' },
  { type: 'software', name: 'Wrangler releases', url: 'https://github.com/cloudflare/workers-sdk/releases.atom' },
  { type: 'software', name: 'requests (PyPI)', url: 'https://pypi.org/rss/project/requests/releases.xml' },
  { type: 'calendar', name: 'US holidays (Google)', url: 'https://calendar.google.com/calendar/ical/en.usa%23holiday%40group.v.calendar.google.com/public/basic.ics' },
  { type: 'calendar', name: 'UK holidays (Google)', url: 'https://calendar.google.com/calendar/ical/en.uk%23holiday%40group.v.calendar.google.com/public/basic.ics' },
  { type: 'calendar', name: 'Canada holidays (Google)', url: 'https://calendar.google.com/calendar/ical/en.canadian%23holiday%40group.v.calendar.google.com/public/basic.ics' },
];

// Addresses the relay must refuse (and a public name that points at a private address,
// which Cloudflare itself must refuse).
export const UNSAFE = [
  'http://localhost/', 'http://127.0.0.1/', 'http://2130706433/', 'http://0x7f.1/', 'http://10.0.0.1/', 'http://192.168.1.1/',
  'http://169.254.169.254/latest/meta-data/', 'http://100.64.0.1/', 'http://[::1]/', 'http://[fd00::1]/', 'http://[::ffff:127.0.0.1]/',
  'http://printer.local/', 'http://router.lan/', 'file:///etc/passwd', 'http://example.com:22/', 'http://user:pass@example.com/',
  'http://127.0.0.1.nip.io/', 'http://localtest.me/',
];
