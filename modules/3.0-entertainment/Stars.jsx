// Your rating, five stars in halves (3.0.4; Titles.Rating 1 to 10). One control: a slider
// for keyboards and screen readers ("3.5 stars"), arrows a half star at a time, Delete to
// take it away; a tap on a star's left half gives the half, its right half the whole.

import { useEffect, useState } from 'preact/hooks';
import { t } from '../../core/catalog.js';
import { Icon } from '../../app/components/Icon.jsx';

/** A rating in words: "3.5 stars", or "Not rated". */
export const ratingText = (/** @type {number | null | undefined} */ rating) => (rating ? t('entertainment.rating.stars', { n: rating / 2 }) : t('entertainment.rating.none'));

/** The stars alone, to show a rating in a list. @param {{ rating: number | null | undefined }} props */
export function StarsShown({ rating }) {
  if (!rating) return null;
  return <span class="stars stars--shown" role="img" aria-label={ratingText(rating)}>{row(rating)}</span>;
}

const row = (/** @type {number} */ v) => [1, 2, 3, 4, 5].map((i) => (
  <span key={i} class={`stars__star${v >= i * 2 ? ' is-full' : v === i * 2 - 1 ? ' is-half' : ''}`}>
    <Icon name="star" />
    <span class="stars__fill"><Icon name="star" /></span>
  </span>
));

/** @param {{ value: number | null | undefined, onChange: (rating: number | null) => void, label: string, id?: string }} props */
export function Stars({ value, onChange, label, id }) {
  // What was just chosen shows at once, before the library has it, so quick presses add up.
  const [mine, setMine] = useState(/** @type {number | null | undefined} */ (undefined));
  useEffect(() => { if (mine !== undefined && (value ?? null) === mine) setMine(undefined); }, [value]);
  const v = Number(mine !== undefined ? mine : value) || 0;
  const set = (/** @type {number | null} */ n) => { if (n === (mine !== undefined ? mine : value ?? null)) return; setMine(n); onChange(n); };
  const key = (/** @type {KeyboardEvent} */ e) => {
    const to = e.key === 'ArrowRight' || e.key === 'ArrowUp' ? Math.min(10, v + 1)
      : e.key === 'ArrowLeft' || e.key === 'ArrowDown' ? Math.max(1, v - 1)
        : e.key === 'Home' ? 1 : e.key === 'End' ? 10 : e.key === 'PageUp' ? Math.min(10, v + 2) : e.key === 'PageDown' ? Math.max(1, v - 2) : undefined;
    if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); set(null); return; }
    if (to === undefined) return;
    e.preventDefault();
    set(to);
  };
  const click = (/** @type {MouseEvent} */ e) => {
    const box = /** @type {HTMLElement} */ (e.currentTarget).getBoundingClientRect();
    if (!box.width) return;
    // Right to left, the first star is on the right.
    const rtl = getComputedStyle(/** @type {HTMLElement} */ (e.currentTarget)).direction === 'rtl';
    const x = (rtl ? box.right - e.clientX : e.clientX - box.left) / box.width;
    set(Math.max(1, Math.min(10, Math.ceil(x * 10))));
  };
  return (
    <div id={id} class="stars stars--input" role="slider" tabIndex={0} aria-label={label} aria-valuemin={0} aria-valuemax={10} aria-valuenow={v} aria-valuetext={ratingText(v)}
      onKeyDown={key} onClick={click}>
      {row(v)}
    </div>
  );
}
