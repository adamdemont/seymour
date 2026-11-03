// Transcripts (3.5.1): whatever format a podcast publishes (WebVTT, SubRip, Podcasting
// 2.0 JSON, HTML or plain text) read into parts, kept as plain text with each part's
// time ("[12:41] Ada: words"), so search finds the words and the reader can play from a
// part. Short cues are joined into parts of about half a minute, by speaker.

/** @typedef {{ at: number | null, who: string | null, text: string }} Part */

const JOIN_SECONDS = 30;
const JOIN_CHARS = 600;
const KEEP_CHARS = 500_000;

/** "00:12:41.500", "12:41,5" or "761.5" seconds. */
function seconds(/** @type {string} */ s) {
  const parts = s.trim().replace(',', '.').split(':').map(Number);
  if (!parts.length || parts.some((n) => !Number.isFinite(n))) return null;
  return parts.reduce((a, b) => a * 60 + b, 0);
}

const ENTITIES = /** @type {Record<string, string>} */ ({ amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', mdash: '—', ndash: '–', hellip: '…', lsquo: '‘', rsquo: '’', ldquo: '“', rdquo: '”' });
const decode = (/** @type {string} */ s) => s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e) => {
  if (e[0] === '#') { const n = e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : Number(e.slice(1)); return Number.isFinite(n) && n > 0 && n < 0x110000 ? String.fromCodePoint(n) : m; }
  return ENTITIES[e.toLowerCase()] ?? m;
});
const squash = (/** @type {string} */ s) => s.replace(/\s+/g, ' ').trim();

/** WebVTT and SubRip: blocks with a "start --> end" line, then the words. */
function cues(/** @type {string} */ src) {
  /** @type {Part[]} */ const out = [];
  for (const block of src.replace(/\r\n?/g, '\n').split(/\n\s*\n/)) {
    const lines = block.split('\n');
    const at = lines.findIndex((l) => l.includes('-->'));
    if (at < 0) continue;
    const start = seconds(lines[at].split('-->')[0]);
    let who = null;
    const text = lines.slice(at + 1).join(' ').replace(/<v(?:\.[^ >]*)?\s+([^>]+)>/gi, (_, name) => { who ??= squash(name); return ''; }).replace(/<[^>]+>/g, '');
    const words = squash(decode(text));
    if (words) out.push({ at: start, who, text: words });
  }
  return out;
}

/** Podcasting 2.0 JSON: { segments: [{ speaker, startTime, body }] }. */
function segments(/** @type {any} */ json) {
  const list = Array.isArray(json?.segments) ? json.segments : [];
  return list.map((/** @type {any} */ s) => ({ at: Number.isFinite(Number(s?.startTime)) ? Number(s.startTime) : null, who: s?.speaker ? squash(String(s.speaker)) : null, text: squash(String(s?.body ?? '')) })).filter((/** @type {Part} */ p) => p.text);
}

/** HTML and plain text: paragraphs, with no times. */
function paragraphs(/** @type {string} */ src, html = false) {
  const text = html ? decode(src.replace(/<(script|style)[\s\S]*?<\/\1>/gi, ' ').replace(/<\/(p|div|li|h\d)>|<br\s*\/?>/gi, '\n\n').replace(/<[^>]+>/g, ' ')) : src;
  return text.replace(/\r\n?/g, '\n').split(/\n\s*\n/).map((p) => squash(p)).filter(Boolean).map((p) => ({ at: null, who: null, text: p }));
}

/** Short parts joined: the same speaker, within half a minute and a few sentences. */
function joined(/** @type {Part[]} */ parts) {
  /** @type {Part[]} */ const out = [];
  for (const p of parts) {
    const last = out[out.length - 1];
    if (last && p.at != null && last.at != null && p.who === last.who && p.at - last.at < JOIN_SECONDS && last.text.length + p.text.length < JOIN_CHARS) last.text = `${last.text} ${p.text}`;
    else out.push({ ...p });
  }
  return out;
}

/**
 * A transcript file read into parts.
 * @param {string} src the file
 * @param {string} [type] its media type, if known
 * @returns {Part[]}
 */
export function readTranscript(src, type = '') {
  const kind = type.toLowerCase();
  const start = src.trimStart().slice(0, 200);
  if (/json/.test(kind) || /^[{[]/.test(start)) {
    try { return joined(segments(JSON.parse(src))); } catch { /* not JSON after all */ }
  }
  if (/vtt|subrip|srt/.test(kind) || /^WEBVTT/.test(start) || /-->/.test(src.slice(0, 2000))) return joined(cues(src));
  if (/html/.test(kind) || /^<(!doctype|html|p|div|body)/i.test(start)) return paragraphs(src, true);
  return paragraphs(src);
}

/** "12:41", "1:02:03". */
function stamp(/** @type {number} */ at) {
  const s = Math.max(0, Math.floor(at));
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), r = s % 60;
  const two = (/** @type {number} */ n) => String(n).padStart(2, '0');
  return h ? `${h}:${two(m)}:${two(r)}` : `${m}:${two(r)}`;
}

/** The parts as kept in ItemBodies.Transcript. */
export function toStored(/** @type {Part[]} */ parts) {
  const text = parts.map((p) => `${p.at != null ? `[${stamp(p.at)}] ` : ''}${p.who ? `${p.who}: ` : ''}${p.text}`).join('\n');
  return text.slice(0, KEEP_CHARS);
}

const LINE = /^\[(\d+(?::\d{2}){1,2})\]\s?(.*)$/;

/** ItemBodies.Transcript back into parts, for the reader. */
export function fromStored(/** @type {string | null | undefined} */ text) {
  if (!text) return [];
  return text.split('\n').filter((l) => l.trim()).map((line) => {
    const m = LINE.exec(line);
    if (!m) return { at: null, who: null, text: line };
    return { at: seconds(m[1]), who: null, text: m[2] };
  });
}
