// What a picture in an item's text shows under it, and where a tap on it goes (round 14,
// pictures; 0.14.2). A picture's description (its alt text) shows as a caption when it
// says something: not a file name, not a placeholder word like "image", not a custom
// emoji's :name:, and not the words the page already put beside it. A picture inside a
// link to another page keeps the link; one inside a link to a picture opens that picture
// (often a larger size) full screen. Pure.

const FILE = /\.(jpe?g|png|gif|webp|avif|svg|heic|bmp|tiff?)$/i;
const CAMERA = /^(img|dsc|dscn|dcim|pxl|mvimg|screenshot|screen shot)[\s_-]*\d[\w\s.:-]*$/i;
const PLACEHOLDER = /^(an? )?(image|photo|photograph|picture|pic|img|graphic|illustration|logo|icon|thumbnail|thumb|featured image|header image|hero image|banner|untitled|alt|alt text|null|undefined|none|spacer|placeholder|figure)(\s*\d+)?\.?$/i;
const EMOJI = /^:[\w+-]+:$/;

const squash = (/** @type {string} */ s) => s.toLowerCase().replace(/[\s\p{P}]+/gu, ' ').trim();

/**
 * The caption a picture's description makes, or null when it shouldn't show.
 * @param {string | null | undefined} alt the picture's alt text
 * @param {string[]} [beside] words already shown with the picture (its figure's caption, the line after it)
 */
export function captionFor(alt, beside = []) {
  const words = String(alt ?? '').replace(/\s+/g, ' ').trim();
  if (words.length < 3 || FILE.test(words) || CAMERA.test(words) || PLACEHOLDER.test(words) || EMOJI.test(words)) return null;
  if (!/\p{L}/u.test(words)) return null;
  const mine = squash(words);
  for (const b of beside) {
    const theirs = squash(String(b ?? ''));
    if (theirs && (theirs === mine || theirs.includes(mine) || (theirs.length > 20 && mine.includes(theirs)))) return null;
  }
  return words;
}

/** Whether a link's address is a picture itself, which a tap opens full screen. @param {string | null | undefined} href */
export function isPictureLink(href) {
  if (!href) return false;
  try {
    const u = new URL(href);
    return /^https?:$/.test(u.protocol) && /\.(jpe?g|png|gif|webp|avif)$/i.test(u.pathname);
  } catch { return false; }
}

/** Whether a picture is too small to be worth seeing whole (an icon, an emoji, a rule). @param {{ width?: number | null, height?: number | null }} size */
export function tooSmall({ width, height }) {
  return (width != null && width > 0 && width < 64) || (height != null && height > 0 && height < 64);
}
