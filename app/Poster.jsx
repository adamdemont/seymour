// A movie's or show's poster (R13), or a colored card with its name when TMDB has none.

/** A poster, or a colored card with the name when there's none. @param {{ src?: string | null, name: string, size?: string }} props */
export function Poster({ src, name, size = '' }) {
  if (src) return <img class={`fr-poster ${size}`} src={src} alt="" loading="lazy" referrerPolicy="no-referrer" />;
  let h = 0;
  for (const c of name) h = (h * 31 + c.charCodeAt(0)) % 360;
  return <span class={`fr-poster fr-poster--none ${size}`} style={{ background: `linear-gradient(160deg, hsl(${h} 40% 38%), hsl(${(h + 50) % 360} 50% 22%))` }} aria-hidden="true"><span>{name}</span></span>;
}
