// Markdown turned into HTML for the reader: release notes as Forgejo and Gitea give them
// (5.1.3), a Lemmy thread's comments (2.2.6). Only what those use: headings, paragraphs, lists (nested by their
// indent), code blocks and code, quotes, rules, links, bold and italics. Everything is
// escaped first, and the result goes through the sanitizer like any feed's HTML.

const esc = (/** @type {string} */ s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** A link's address, if it's one a reader may follow. */
function href(/** @type {string} */ raw, /** @type {string | null} */ base) {
  try {
    const u = new URL(raw.replace(/&amp;/g, '&'), base ?? undefined);
    return /^https?:$/.test(u.protocol) ? esc(u.href) : null;
  } catch { return null; }
}

/** Inline parts of a line, already escaped. */
function inline(/** @type {string} */ text, /** @type {string | null} */ base) {
  /** @type {string[]} */ const codes = [];
  let s = esc(text).replace(/`([^`]+)`/g, (_, c) => `\u0000${codes.push(c) - 1}\u0000`);
  s = s.replace(/!?\[([^\]]*)\]\(((?:[^()\s]|\([^()\s]*\))+)(?:\s+&quot;[^)]*&quot;)?\)/g, (m, label, url) => {
    const to = href(url, base);
    return to ? `<a href="${to}">${label || to}</a>` : label;
  });
  s = s.replace(/(^|[\s(])(https?:\/\/[^\s<)]+[^\s<).,;:!?'])/g, (m, before, url) => {
    const to = href(url, base);
    return to ? `${before}<a href="${to}">${url}</a>` : m;
  });
  s = s.replace(/\*\*([^*]+)\*\*|__([^_]+)__/g, (_, a, b) => `<strong>${a ?? b}</strong>`);
  s = s.replace(/(^|[^*\w])\*([^*\s][^*]*)\*(?!\*)|(^|[^_\w])_([^_\s][^_]*)_(?!\w)/g, (_, a, b, c, d) => `${a ?? c}<em>${b ?? d}</em>`);
  s = s.replace(/~~([^~]+)~~/g, '<del>$1</del>');
  return s.replace(/\u0000(\d+)\u0000/g, (_, i) => `<code>${codes[Number(i)]}</code>`);
}

/**
 * @param {string} md
 * @param {string | null} [base] the page relative links are relative to
 * @returns {string}
 */
export function markdownToHtml(md, base = null) {
  const lines = String(md ?? '').replace(/\r\n?/g, '\n').split('\n');
  /** @type {string[]} */ const out = [];
  /** @type {string[]} */ let para = [];
  /** @type {{ tag: 'ul' | 'ol', indent: number }[]} */ const lists = [];
  const flush = () => { if (para.length) { out.push(`<p>${inline(para.join(' '), base)}</p>`); para = []; } };
  const closeLists = (/** @type {number} */ to = -1) => { while (lists.length && lists[lists.length - 1].indent > to) out.push(`</li></${lists.pop()?.tag}>`); };
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    const fence = /^\s*(```|~~~)/.exec(line);
    if (fence) {
      flush(); closeLists();
      /** @type {string[]} */ const code = [];
      for (i += 1; i < lines.length && !lines[i].trimStart().startsWith(fence[1]); i += 1) code.push(lines[i]);
      out.push(`<pre><code>${esc(code.join('\n'))}</code></pre>`);
      continue;
    }
    if (!line.trim()) { flush(); continue; }
    const heading = /^\s{0,3}(#{1,6})\s+(.*?)\s*#*\s*$/.exec(line);
    if (heading) { flush(); closeLists(); out.push(`<h${heading[1].length}>${inline(heading[2], base)}</h${heading[1].length}>`); continue; }
    if (/^\s{0,3}([-*_])(\s*\1){2,}\s*$/.test(line)) { flush(); closeLists(); out.push('<hr>'); continue; }
    const quote = /^\s{0,3}>\s?(.*)$/.exec(line);
    if (quote) { flush(); closeLists(); out.push(`<blockquote><p>${inline(quote[1], base)}</p></blockquote>`); continue; }
    const item = /^(\s*)([-*+]|\d+[.)])\s+(.*)$/.exec(line);
    if (item) {
      flush();
      const indent = item[1].replace(/\t/g, '    ').length;
      const tag = /\d/.test(item[2]) ? 'ol' : 'ul';
      closeLists(indent);
      const top = lists[lists.length - 1];
      if (!top || top.indent < indent) { out.push(`<${tag}><li>`); lists.push({ tag, indent }); } else out.push('</li><li>');
      out.push(inline(item[3].replace(/^\[([ xX])\]\s+/, (_, x) => (x === ' ' ? '☐ ' : '☑ ')), base));
      continue;
    }
    if (lists.length && /^\s+\S/.test(line)) { out.push(` ${inline(line.trim(), base)}`); continue; }
    closeLists();
    para.push(line.trim());
  }
  flush(); closeLists();
  return out.join('');
}
