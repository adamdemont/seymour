// What kind of file an enclosure is, for the item's type (0.4.6) and the player. Kept
// apart from the feed reader so the page can ask without loading the XML parser.

const AUDIO_FILE = /\.(mp3|m4a|m4b|aac|oga|ogg|opus|flac|wav)$/i;

/** Whether an enclosure is audio: its type says so, or, with no type given, its file name. */
export function isAudio(/** @type {{ url: string, type?: string | null } | null | undefined} */ e) {
  if (!e?.url) return false;
  if (e.type) return /^audio\//i.test(e.type);
  try { return AUDIO_FILE.test(new URL(e.url).pathname); } catch { return false; }
}
