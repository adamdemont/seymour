// Chapters and transcripts (modules/podcasts.md, 10.2): the files a Podcasting 2.0 feed
// points to, read into one shape. Chapters: [{ at, title, url, image }] in seconds, sorted.
// Transcripts: [{ start, end, text, speaker }] from WebVTT, SRT, the Podcast Index JSON, or
// plain text (one cue). Kept in the library as lines "start|speaker|text", which search reads.

/** Seconds from "01:02:03.500", "02:03,5" or "63.5". @param {string} s */
export function seconds(s) {
  const parts = String(s).trim().replace(',', '.').split(':').map(Number);
  if (parts.some((n) => Number.isNaN(n))) return NaN;
  return parts.reduce((total, n) => total * 60 + n, 0);
}

/** Chapters from a Podcasting 2.0 JSON chapters file. @param {string} text */
export function parseChapters(text) {
  let data;
  try { data = JSON.parse(text); } catch { return []; }
  const list = /** @type {any[]} */ (Array.isArray(data?.chapters) ? data.chapters : []);
  return list
    .filter((c) => c && c.toc !== false && Number.isFinite(Number(c.startTime)))
    .map((c) => ({ at: Number(c.startTime), title: String(c.title ?? '').trim(), url: typeof c.url === 'string' ? c.url : null, image: typeof c.img === 'string' ? c.img : null }))
    .sort((/** @type {any} */ a, /** @type {any} */ b) => a.at - b.at);
}

const STAMP = /(\d{1,2}:)?\d{1,2}:\d{2}(?:[.,]\d{1,3})?/;

/** Cues from WebVTT or SRT. @param {string} text */
function parseTimed(text) {
  const cues = [];
  for (const block of text.replace(/\r/g, '').split(/\n{2,}/)) {
    const lines = block.split('\n');
    const at = lines.findIndex((l) => l.includes('-->'));
    if (at < 0) continue;
    const [a, b] = lines[at].split('-->');
    const start = seconds(a.match(STAMP)?.[0] ?? '');
    const end = seconds(b.match(STAMP)?.[0] ?? '');
    if (Number.isNaN(start)) continue;
    let body = lines.slice(at + 1).join(' ').trim();
    let speaker = null;
    const v = body.match(/^<v(?:\.[^ >]*)? ([^>]+)>/);
    if (v) { speaker = v[1].trim(); body = body.slice(v[0].length); }
    body = body.replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').trim();
    const named = !speaker && body.match(/^([A-Z][\w .'-]{0,40}):\s+/);
    if (named) { speaker = named[1]; body = body.slice(named[0].length); }
    if (body) cues.push({ start, end: Number.isNaN(end) ? start : end, text: body, speaker });
  }
  return cues;
}

/**
 * A transcript file as cues.
 * @param {string} text @param {string} [type] its content type or the feed's stated type
 * @returns {{ start: number, end: number, text: string, speaker: string | null }[]}
 */
export function parseTranscript(text, type = '') {
  const t = text.trim();
  if (/json/i.test(type) || t.startsWith('{')) {
    try {
      const segs = /** @type {any[]} */ (JSON.parse(t).segments ?? []);
      return segs.filter((s) => s && s.body).map((s) => ({ start: Number(s.startTime) || 0, end: Number(s.endTime) || Number(s.startTime) || 0, text: String(s.body).trim(), speaker: s.speaker ?? null }))
        .reduce((/** @type {any[]} */ out, /** @type {any} */ c) => {
          // Word-by-word files run together into sentences per speaker.
          const prev = out.at(-1);
          if (prev && prev.speaker === c.speaker && !/[.?!]$/.test(prev.text) && c.start - prev.end < 2) { prev.text += ` ${c.text}`; prev.end = c.end; } else out.push({ ...c });
          return out;
        }, /** @type {any[]} */ ([]));
    } catch { return []; }
  }
  if (/-->/.test(t)) return parseTimed(t);
  if (/html/i.test(type) || t.startsWith('<')) return [];
  return t ? [{ start: 0, end: 0, text: t.replace(/\s+/g, ' '), speaker: null }] : [];
}

/** Cues as the library keeps them: one line each, "start|speaker|text". @param {{ start: number, text: string, speaker: string | null }[]} cues */
export const transcriptLines = (cues) => cues.map((c) => `${Math.round(c.start * 10) / 10}|${(c.speaker ?? '').replace(/[|\n]/g, ' ')}|${c.text.replace(/\n/g, ' ')}`).join('\n');

/** The lines back as cues. @param {string | null} stored */
export function readTranscript(stored) {
  if (!stored) return [];
  return stored.split('\n').map((l) => {
    const [a, speaker, ...rest] = l.split('|');
    return { start: Number(a) || 0, end: 0, speaker: speaker || null, text: rest.join('|') };
  }).filter((c) => c.text);
}

/** The chapter or cue at a time: the last that starts at or before it. @template {{ at?: number, start?: number }} T @param {T[]} list @param {number} time */
export function atTime(list, time) {
  let found = -1;
  for (let i = 0; i < list.length; i++) if ((list[i].at ?? list[i].start ?? 0) <= time + 0.25) found = i;
  return found;
}

/**
 * Chapters a video's description lists ("0:00 Intro", "12:30 – The mirror"), as YouTube reads
 * them: at least three, the first at the start, in order. Otherwise none.
 * @param {string | null} text plain text
 * @returns {{ at: number, title: string, url: null, image: null }[]}
 */
export function descriptionChapters(text) {
  if (!text) return [];
  const out = [];
  for (const line of text.split(/\n|<br\s*\/?>/i)) {
    const m = line.replace(/<[^>]+>/g, '').trim().match(/^\(?((?:\d{1,2}:)?\d{1,2}:\d{2})\)?\s*[-–—:|]?\s*(.+)$/);
    if (!m) continue;
    const at = seconds(m[1]);
    if (!Number.isNaN(at) && m[2].trim()) out.push({ at, title: m[2].trim(), url: null, image: null });
  }
  if (out.length < 3 || out[0].at !== 0) return [];
  for (let i = 1; i < out.length; i++) if (out[i].at <= out[i - 1].at) return [];
  return out;
}
