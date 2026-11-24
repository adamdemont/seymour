import { pref } from './prefs.js';

// What the reader does with the text on screen (modules/articles.md, The reader; R3 step 7):
// finds a highlight's words again and paints them (the CSS Custom Highlight API, so the
// sanitized text is never changed), reads the article aloud with the browser's own voice,
// and writes it out as Markdown or plain text with your highlights and notes.

/** The text under an element, with where each text node starts in it. @param {Element} root */
function flatten(root) {
  const nodes = /** @type {{ node: Text, start: number }[]} */ ([]);
  let text = '';
  const walk = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  for (let n = walk.nextNode(); n; n = walk.nextNode()) {
    nodes.push({ node: /** @type {Text} */ (n), start: text.length });
    text += n.nodeValue ?? '';
  }
  return { text, nodes };
}

/** A Range over [from, to) of the flattened text. @param {{ node: Text, start: number }[]} nodes @param {number} from @param {number} to */
function rangeOver(nodes, from, to) {
  const at = (/** @type {number} */ i, /** @type {boolean} */ end) => {
    for (let k = nodes.length - 1; k >= 0; k--) {
      const { node, start } = nodes[k];
      if (end ? start < i : start <= i) return { node, offset: Math.min(i - start, node.length) };
    }
    return null;
  };
  const a = at(from, false);
  const b = at(to, true);
  if (!a || !b) return null;
  const r = document.createRange();
  r.setStart(a.node, a.offset);
  r.setEnd(b.node, b.offset);
  return r;
}

/** Where a quote is in the text: after its prefix when that's known, else its first place. @param {string} text @param {{ quote: string, anchor?: any }} m */
function find(text, m) {
  const prefix = m.anchor?.prefix ?? '';
  if (prefix) {
    const i = text.indexOf(prefix + m.quote);
    if (i >= 0) return i + prefix.length;
  }
  return text.indexOf(m.quote);
}

/** Paints these highlights in the text; returns how many were found. @param {Element | null} root @param {{ quote: string | null, anchor?: string | null }[]} moments */
export function paintHighlights(root, moments) {
  const reg = /** @type {any} */ (globalThis).CSS?.highlights;
  const Hl = /** @type {any} */ (globalThis).Highlight;
  if (!reg || !Hl) return 0;
  reg.delete('seymour');
  if (!root) return 0;
  const { text, nodes } = flatten(root);
  const ranges = [];
  for (const m of moments) {
    if (!m.quote) continue;
    const anchor = m.anchor ? JSON.parse(m.anchor) : null;
    const i = find(text, { quote: m.quote, anchor });
    if (i < 0) continue;
    const r = rangeOver(nodes, i, i + m.quote.length);
    if (r) ranges.push(r);
  }
  if (ranges.length) reg.set('seymour', new Hl(...ranges));
  return ranges.length;
}

/** Where a highlight is in the text, as a range; null when its words aren't found. @param {Element | null} root @param {{ quote: string | null, anchor?: string | null }} m */
export function rangeOf(root, m) {
  if (!root || !m.quote) return null;
  const { text, nodes } = flatten(root);
  const i = find(text, { quote: m.quote, anchor: m.anchor ? JSON.parse(m.anchor) : null });
  return i < 0 ? null : rangeOver(nodes, i, i + m.quote.length);
}

/** The words selected inside root, with a little before and after to find them again. @param {Element | null} root */
export function selectionIn(root) {
  const sel = getSelection();
  if (!root || !sel || sel.isCollapsed || !sel.rangeCount) return null;
  const r = sel.getRangeAt(0);
  if (!root.contains(r.commonAncestorContainer)) return null;
  const quote = sel.toString();
  if (!quote.trim()) return null;
  const { text, nodes } = flatten(root);
  const node = nodes.find((n) => n.node === r.startContainer);
  const start = node ? node.start + r.startOffset : text.indexOf(quote);
  return { quote, anchor: { prefix: text.slice(Math.max(0, start - 32), start), suffix: text.slice(start + quote.length, start + quote.length + 32) }, rect: r.getBoundingClientRect() };
}

/* ------------------------------------------------------------------ export */

const fence = (/** @type {string} */ s) => s.replace(/([*_`[\]\\])/g, '\\$1');

/** Markdown for an element's content: headings, paragraphs, lists, quotes, links, emphasis, code, images. @param {Node} node @returns {string} */
function md(node) {
  if (node.nodeType === Node.TEXT_NODE) return fence((node.nodeValue ?? '').replace(/\s+/g, ' '));
  if (!(node instanceof Element)) return '';
  const inner = () => /** @type {string} */ ([...node.childNodes].map(md).join(''));
  const tag = node.tagName.toLowerCase();
  switch (tag) {
    case 'h1': case 'h2': case 'h3': case 'h4': case 'h5': case 'h6': return `\n\n${'#'.repeat(Number(tag[1]) + 1)} ${inner().trim()}\n\n`;
    case 'p': case 'div': case 'section': case 'article': case 'figure': return `\n\n${inner().trim()}\n\n`;
    case 'br': return '  \n';
    case 'strong': case 'b': return `**${inner()}**`;
    case 'em': case 'i': return `*${inner()}*`;
    case 'code': return `\`${node.textContent ?? ''}\``;
    case 'pre': return `\n\n\`\`\`\n${node.textContent ?? ''}\n\`\`\`\n\n`;
    case 'a': { const h = node.getAttribute('href'); return h ? `[${inner()}](${h})` : inner(); }
    case 'img': { const src = node.getAttribute('src'); return src ? `![${fence(node.getAttribute('alt') ?? '')}](${src})` : ''; }
    case 'blockquote': return `\n\n${inner().trim().split('\n').map((/** @type {string} */ l) => `> ${l}`).join('\n')}\n\n`;
    case 'li': return `${inner().trim()}`;
    case 'ul': case 'ol': return `\n\n${[...node.children].filter((c) => c.tagName === 'LI').map((li, n) => /** @type {string} */ (`${tag === 'ol' ? `${n + 1}.` : '-'} ${md(li).trim()}`)).join('\n')}\n\n`;
    case 'figcaption': return `\n\n*${inner().trim()}*\n\n`;
    default: return inner();
  }
}

/**
 * The article as a file to keep: Markdown or plain text, with its highlights and notes after it.
 * @param {{ title: string, url: string | null, author?: string | null, sourceName?: string | null, published: string }} about
 * @param {Element} text the article's text on screen
 * @param {{ quote: string | null, note: string | null }[]} moments
 * @param {'md' | 'txt'} as
 * @param {{ highlights: string, notes: string }} words the headings for the highlights part
 */
export function exportArticle(about, text, moments, as, words) {
  const byline = [about.author, about.sourceName, about.published].filter(Boolean).join(' · ');
  const marks = moments.filter((m) => m.quote || m.note);
  if (as === 'txt') {
    const body = /** @type {HTMLElement} */ (text).innerText.replace(/\n{3,}/g, '\n\n').trim();
    const hl = marks.map((m) => [m.quote ? `“${m.quote}”` : '', m.note ?? ''].filter(Boolean).join('\n  ')).join('\n\n');
    return [about.title, byline, about.url ?? '', '', body, marks.length ? `\n\n${words.highlights}\n\n${hl}` : ''].join('\n').trim() + '\n';
  }
  const body = md(text).replace(/\n{3,}/g, '\n\n').trim();
  const hl = marks.map((m) => [m.quote ? `> ${m.quote.replace(/\n+/g, ' ')}` : '', m.note ?? ''].filter(Boolean).join('\n\n')).join('\n\n---\n\n');
  return [`# ${about.title}`, '', byline, about.url ? `<${about.url}>` : '', '', body, marks.length ? `\n\n## ${words.highlights}\n\n${hl}` : ''].join('\n').trim() + '\n';
}

/** Offers a file to save: text, or a Blob made already (a zip). @param {string} name @param {string | Blob} text @param {string} type */
export function download(name, text, type) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60_000); // a big zip takes a moment to start saving
}

/** A file name from a title. */
export const fileName = (/** @type {string} */ title, /** @type {string} */ ext) => `${title.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-|-$/g, '').slice(0, 60) || 'article'}.${ext}`;

/* ------------------------------------------------------------------ listen */

/**
 * The voice and speed Settings, Reading chose on this device (round 19), for an utterance in
 * this language: the chosen voice when it speaks the language (or none is known), else the
 * browser's own for it.
 * @param {SpeechSynthesisUtterance} u @param {string | null} lang
 */
export function voiceFor(u, lang) {
  u.rate = Number(pref('reading.rate')) || 1;
  const want = pref('reading.voice');
  if (!want) return;
  const voice = globalThis.speechSynthesis?.getVoices().find((v) => v.voiceURI === want);
  if (voice && (!lang || voice.lang.slice(0, 2).toLowerCase() === lang.slice(0, 2).toLowerCase())) {
    try { u.voice = voice; } catch { /* a voice the browser no longer has */ }
  }
}

/** Reads the text aloud with the browser's own voice; returns a way to stop. @param {Element} text @param {string | null} lang @param {() => void} onEnd */
export function speak(text, lang, onEnd) {
  const synth = globalThis.speechSynthesis;
  if (!synth) { onEnd(); return () => {}; }
  synth.cancel();
  // Paragraph by paragraph: long utterances stop partway in some browsers.
  const parts = /** @type {HTMLElement} */ (text).innerText.split(/\n{2,}/).map((p) => p.trim()).filter(Boolean);
  let stopped = false;
  parts.forEach((p, n) => {
    const u = new SpeechSynthesisUtterance(p);
    if (lang) u.lang = lang;
    voiceFor(u, lang);
    if (n === parts.length - 1) u.onend = () => { if (!stopped) onEnd(); };
    synth.speak(u);
  });
  if (!parts.length) onEnd();
  return () => { stopped = true; synth.cancel(); };
}
