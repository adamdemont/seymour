// Clips (10.2.5): a stretch of an episode as a link anyone can open, the episode's own audio
// address with a media fragment (#t=start,end), which browsers play from start to end. Seymour
// keeps nothing about it and sends it nowhere: you copy or share it.

/** A time as 12:30 or 1:02:05. @param {number} s */
export function clipClock(s) {
  const n = Math.max(0, Math.round(s));
  const h = Math.floor(n / 3600);
  const m = Math.floor((n % 3600) / 60);
  const r = n % 60;
  return `${h ? `${h}:${String(m).padStart(2, '0')}` : m}:${String(r).padStart(2, '0')}`;
}

/** 12:30, 1:02:05 or 750 as seconds, or null. @param {string} text */
export function readClock(text) {
  const parts = text.trim().split(':');
  if (!parts.length || parts.length > 3 || parts.some((p) => !/^\d+$/.test(p))) return null;
  return parts.reduce((n, p) => n * 60 + Number(p), 0);
}

/**
 * The clip's link: the audio address, without a fragment of its own, and #t=start,end.
 * @param {string} audioUrl @param {number} start @param {number} end
 */
export function clipUrl(audioUrl, start, end) {
  const base = audioUrl.split('#')[0];
  return `${base}#t=${Math.max(0, Math.floor(start))},${Math.ceil(end)}`;
}

/** Whether a clip's start and end make one, within the episode. @param {number | null} a @param {number | null} b @param {number} length */
export const clipFits = (a, b, length) => a != null && b != null && b > a && (!length || b <= length + 1);
