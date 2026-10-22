// What a fetched file is, and which of Seymour's six types it looks like.
// Detection only suggests: the person always confirms the type when subscribing.

const XML_ENCODING = /<\?xml[^>]*encoding=["']([\w-]+)["']/i;

// Text in whatever encoding the site used: the Content-Type, then a byte-order mark,
// then the XML declaration, then UTF-8.
export function decodeText(bytes, contentType = '') {
  let charset = /charset=["']?([\w-]+)/i.exec(contentType)?.[1];
  if (!charset) {
    if (bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf) charset = 'utf-8';
    else if (bytes[0] === 0xff && bytes[1] === 0xfe) charset = 'utf-16le';
    else if (bytes[0] === 0xfe && bytes[1] === 0xff) charset = 'utf-16be';
    else charset = XML_ENCODING.exec(new TextDecoder('latin1').decode(bytes.subarray(0, 300)))?.[1] || 'utf-8';
  }
  try { return new TextDecoder(charset).decode(bytes); } catch { return new TextDecoder('utf-8').decode(bytes); }
}

const host = (u) => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return ''; } };

function guessType({ format, url, text, doc }) {
  const h = host(url);
  if (format === 'ical') return 'calendar';
  if (h.endsWith('youtube.com') || /xmlns:yt=/.test(text)) return 'youtube';
  if (/github\.com\/[^/]+\/[^/]+\/(releases|tags)\.atom/.test(url) || /gitlab\.[^/]+\/.+\/-\/(releases|tags)/.test(url)
    || h === 'pypi.org' || /\/releases?(\.atom|\.xml|\/)/.test(new URL(url, 'https://x').pathname)) return 'software';
  if (/itunes\.apple\.com\/dtds\/podcast/i.test(text) || /<enclosure[^>]+type=["'](audio|video)\//i.test(text) || /podcast:/.test(text)) return 'podcast';
  if (/(^|\.)reddit\.com$/.test(h) || h === 'news.ycombinator.com' || h === 'hnrss.org' || /stackoverflow\.com$|stackexchange\.com$|superuser\.com$|serverfault\.com$/.test(h)
    || /lemmy|kbin|forum|community|discuss/.test(h) || /<generator[^>]*>\s*Discourse/i.test(text) || /discourse/i.test(doc?.querySelector?.('generator')?.textContent || '')) return 'forum';
  return 'blog';
}

const TYPE_LABELS = { blog: 'Blog (Articles)', calendar: 'Calendar (Events)', forum: 'Forum (Messages)', podcast: 'Podcast (Podcasts)', software: 'Software (Releases)', youtube: 'YouTube (Videos)' };
export const typeLabel = (t) => TYPE_LABELS[t] || '—';

export function detect(bytes, contentType, url) {
  const text = decodeText(bytes, contentType);
  const start = text.trimStart().slice(0, 500);
  const out = { format: 'unknown', type: null, title: '', items: 0, feeds: [] };
  if (/^BEGIN:VCALENDAR/i.test(start)) {
    out.format = 'ical';
    out.items = (text.match(/^BEGIN:VEVENT/gim) || []).length;
    out.title = /^X-WR-CALNAME:(.*)$/im.exec(text)?.[1]?.trim() || '';
  } else if (/^[{[]/.test(start)) {
    try {
      const j = JSON.parse(text);
      if (/jsonfeed\.org/.test(j.version || '')) { out.format = 'json-feed'; out.title = j.title || ''; out.items = (j.items || []).length; }
    } catch { /* not JSON */ }
  } else if (/^<\?xml|^<(rss|feed|rdf:RDF)\b/i.test(start) || /xml/.test(contentType)) {
    const doc = new DOMParser().parseFromString(text, 'application/xml');
    if (!doc.querySelector('parsererror')) {
      const root = doc.documentElement;
      const name = root.localName.toLowerCase();
      if (name === 'rss') { out.format = 'rss'; out.items = doc.getElementsByTagName('item').length; out.title = doc.querySelector('channel > title')?.textContent?.trim() || ''; }
      else if (name === 'feed') { out.format = 'atom'; out.items = doc.getElementsByTagName('entry').length; out.title = [...root.children].find((c) => c.localName === 'title')?.textContent?.trim() || ''; }
      else if (name === 'rdf') { out.format = 'rss-1.0'; out.items = doc.getElementsByTagName('item').length; out.title = doc.getElementsByTagName('title')[0]?.textContent?.trim() || ''; }
      out.doc = doc;
    }
  }
  if (out.format === 'unknown' && /<html|<!doctype html/i.test(start)) {
    out.format = 'html';
    const doc = new DOMParser().parseFromString(text, 'text/html');
    out.title = doc.title?.trim() || '';
    // A page names its feeds in <link rel="alternate">.
    out.feeds = [...doc.querySelectorAll('link[rel~="alternate"][href]')]
      .filter((l) => /rss|atom|feed\+json|json-feed|calendar/i.test(l.getAttribute('type') || ''))
      .map((l) => ({ title: l.getAttribute('title') || '', type: l.getAttribute('type'), url: new URL(l.getAttribute('href'), url).toString() }));
  }
  if (out.format !== 'unknown' && out.format !== 'html') out.type = guessType({ format: out.format, url, text, doc: out.doc });
  delete out.doc;
  return out;
}
