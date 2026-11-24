// What Summarize new replies sends the browser's summarizer, and how its answer is shown
// (8.2.2; app/ThreadSummary.jsx).

const LIMIT = 12_000; // characters of replies sent to the summarizer, the newest kept
export const AT_LEAST = 3;

/** A reply's words without its markup. @param {string} html */
const plain = (html) => html.replace(/<blockquote[\s\S]*?<\/blockquote>/gi, ' ').replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/\s+/g, ' ').trim();

/** The replies as one text, each with who wrote it, the newest kept when it's long. @param {{ author: string | null, html: string }[]} replies */
export function repliesText(replies) {
  const lines = replies.map((r) => `${r.author ?? 'Someone'}: ${plain(r.html)}`).filter((l) => !l.endsWith(': '));
  const out = [];
  let size = 0;
  for (const l of [...lines].reverse()) {
    if (size + l.length > LIMIT && out.length) break;
    out.unshift(l.slice(0, LIMIT));
    size += l.length + 1;
  }
  return out.join('\n');
}

/** The summarizer's points as a list: one a line, its bullet taken off. @param {string} text */
export const pointsOf = (text) => text.split('\n').map((l) => l.replace(/^\s*(?:[-*•]|\d+[.)])\s*/, '').trim()).filter(Boolean);

