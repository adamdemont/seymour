// Checks a sanitizer's output, the same way in the tests and on real devices (spike 5).
//
// Rendering proves nothing ran; reading the output proves nothing dangerous is left,
// including things that would only act on a click.

const ACTIVE = /^\s*(javascript|vbscript|data:(?!image\/(png|gif|jpe?g|webp|avif|svg\+xml)[;,])|livescript|mocha)/i;
const BANNED_TAGS = new Set(['script', 'style', 'link', 'meta', 'base', 'iframe', 'frame', 'frameset', 'object', 'embed', 'applet',
  'form', 'input', 'button', 'select', 'textarea', 'option', 'svg', 'math', 'template', 'noscript', 'isindex', 'marquee', 'body', 'html', 'head']);

// Problems with one sanitized item: [] when it's clean.
// proxied: when the image proxy is on, the prefix every image address must start with.
export function inspect(html, { DOMParser = globalThis.DOMParser, proxied = null, appOrigin } = {}) {
  // Parsed as given, not pasted into a string: under Trusted Types only the sanitizer's
  // output may be parsed.
  const doc = new DOMParser().parseFromString(html, 'text/html');
  const problems = [];
  // Leading tags like <meta> or <style> would be parsed into the head, so it's checked too.
  for (const el of doc.querySelectorAll('head *, body *')) {
    const tag = el.localName;
    if (BANNED_TAGS.has(tag)) problems.push(`<${tag}> left in`);
    for (const { name, value } of el.attributes) {
      if (/^on/i.test(name)) problems.push(`${tag} ${name}= left in`);
      if (name === 'style' || name === 'class' || name === 'srcdoc' || name === 'formaction' || name === 'action') problems.push(`${tag} ${name}= left in`);
      if (['href', 'src', 'srcset', 'poster', 'xlink:href', 'data', 'action', 'background', 'cite'].includes(name)) {
        for (const part of name === 'srcset' ? value.split(',').map((c) => c.trim().split(/\s+/)[0]) : [value]) {
          if (ACTIVE.test(part)) problems.push(`${tag} ${name} runs code: ${part.slice(0, 40)}`);
          const isImage = (tag === 'img' || tag === 'source' || name === 'poster') && name !== 'href';
          if (isImage && proxied && !part.startsWith(proxied) && !/^data:image\//i.test(part)) problems.push(`${tag} ${name} loads directly: ${part.slice(0, 60)}`);
          if (name === 'href' && part.startsWith('/')) problems.push(`link into Seymour: ${part.slice(0, 40)}`);
          if (appOrigin && name === 'href' && part.startsWith(appOrigin)) problems.push(`link into Seymour: ${part.slice(0, 40)}`);
          if (proxied && isImage && part.startsWith(proxied) && decodeURIComponent(part.slice(proxied.length)).startsWith('/')) problems.push(`relative image through the proxy: ${part}`);
        }
      }
    }
    if (tag === 'a' && /^https?:/i.test(el.getAttribute('href') || '')) {
      if (el.getAttribute('target') !== '_blank') problems.push('link opens in Seymour\'s own tab');
      if (!/noopener/.test(el.getAttribute('rel') || '') || !/noreferrer/.test(el.getAttribute('rel') || '')) problems.push('link sends a referrer or keeps a handle on Seymour');
    }
    if ((tag === 'audio' || tag === 'video') && (el.hasAttribute('autoplay') || el.getAttribute('preload') !== 'none')) problems.push(`${tag} loads before you press play`);
    if (el.id && !el.id.startsWith('user-content-')) problems.push(`id "${el.id}" not prefixed`);
    if (el.getAttribute('name') && !el.getAttribute('name').startsWith('user-content-')) problems.push(`name "${el.getAttribute('name')}" not prefixed`);
  }
  return problems;
}

// What must survive in the rich sample item.
export function richProblems(html, { DOMParser = globalThis.DOMParser, proxied = null } = {}) {
  // Parsed as given, not pasted into a string: under Trusted Types only the sanitizer's
  // output may be parsed.
  const doc = new DOMParser().parseFromString(html, 'text/html');
  const $ = (s) => doc.body.querySelector(s);
  const problems = [];
  const need = (ok, what) => { if (!ok) problems.push(what); };
  need($('h2')?.textContent === 'Heading', 'heading');
  need($('b') && $('em') && $('code'), 'bold, emphasis and code');
  need($('a[href="https://blog.example.com/2026/10/other/"]'), 'relative link made absolute');
  need($('a[href="#user-content-fn1"]') && $('li#user-content-fn1'), 'footnote link and its target');
  need($('blockquote p'), 'quote');
  need($('ul li') && $('ol[start="3"]'), 'lists');
  need($('pre code'), 'code block');
  const img = $('figure img');
  const photo = 'https://blog.example.com/2026/10/post/images/photo.jpg';
  need(img && img.getAttribute('alt') === 'A photo' && img.getAttribute('width') === '800', 'image with its size and description');
  need(img && (proxied ? img.getAttribute('src') === proxied + encodeURIComponent(photo) : img.getAttribute('src') === photo), 'image address');
  need(img && (img.getAttribute('srcset') || '').split(', ').length === 2, 'both sizes of the image (one has a comma in its address)');
  need(img?.getAttribute('loading') === 'lazy' && img?.getAttribute('referrerpolicy') === 'no-referrer', 'image loads lazily with no referrer');
  need($('figcaption'), 'caption');
  need($('table caption') && $('th[scope="col"]') && $('td[colspan="2"]'), 'table');
  need($('details summary'), 'collapsible section');
  need($('audio[src="https://media.example.com/episode.mp3"][preload="none"][controls]'), 'audio player that waits for you');
  need($('a[data-seymour-video="M7lc1UVf-VE"]'), 'YouTube link marked for Seymour\'s player');
  need($('img[src^="data:image/gif"]'), 'small image written into the item');
  return problems;
}
