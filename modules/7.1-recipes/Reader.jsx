// A recipe's part of the reader (7.1.1): the recipe card, read from its page's recipe
// markup the first time it opens and kept in the library (ItemBodies.Details), so it
// reads offline after that. Its times; servings that scale the ingredients, in the units
// Units asks for; the steps; and cook mode, large type with each step ticked off as it's
// done, keeping the screen on while it's open where the browser allows it. With Open a
// recipe as on Page as written, the card is a button away above the post.

import { useEffect, useRef, useState } from 'preact/hooks';
import { t } from '../../core/catalog.js';
import { library } from '../../core/library.js';
import { setting } from '../../core/settings.js';
import { Icon } from '../../app/components/Icon.jsx';
import { recipeIn } from './recipe.js';
import { scaleLine, stepIn } from './quantities.js';

/** What the reader kept, or nothing. */
function detailsOf(/** @type {any} */ item) {
  try { return JSON.parse(item.details ?? 'null') ?? {}; } catch { return {}; }
}

/** "45 min", "1 hr 30 min", "2 hr". */
export function duration(/** @type {number} */ minutes) {
  if (minutes < 60) return t('recipes.minutes', { n: minutes });
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m ? t('recipes.hoursMinutes', { h, m }) : t('recipes.hours', { n: h });
}

/** Keeps the screen awake while asked, and again when the page comes back into view. */
function useScreenOn(/** @type {boolean} */ on) {
  useEffect(() => {
    if (!on || !('wakeLock' in navigator)) return undefined;
    /** @type {any} */ let lock = null;
    let alive = true;
    const take = () => { /** @type {any} */ (navigator).wakeLock.request('screen').then((/** @type {any} */ l) => { if (alive) lock = l; else l.release(); }).catch(() => {}); };
    const back = () => { if (document.visibilityState === 'visible') take(); };
    take();
    document.addEventListener('visibilitychange', back);
    return () => { alive = false; document.removeEventListener('visibilitychange', back); lock?.release?.().catch?.(() => {}); };
  }, [on]);
}

/** Reads the recipe from its page once, and keeps it; a page without one isn't asked again. */
async function readRecipe(/** @type {any} */ item) {
  const { fetchPage } = await import('../../core/checker.js');
  const r = /** @type {any} */ (await fetchPage({ url: item.url }));
  if (!r.ok || !r.html) return { failed: true };
  const recipe = recipeIn(r.html);
  const kept = { ...detailsOf(item), recipe, recipeAt: Date.now() };
  await library.change([{ o: 'put', again: true, t: 'Items', k: item.key, v: { 'ItemBodies.Details': JSON.stringify(kept), ...(recipe?.image && !item.imageUrl ? { 'ItemBodies.ImageURL': recipe.image } : {}) } }]);
  if (recipe && setting('recipes_keep_offline') !== false) {
    const { keepOffline } = await import('../../core/offline.js');
    keepOffline([item.key], { reason: 'Rule' }).catch(() => {});
  }
  return { failed: false };
}

/** @param {{ item: any }} props */
export default function RecipePart({ item }) {
  const details = detailsOf(item);
  /** @type {import('./recipe.js').Recipe | null} */ const recipe = details.recipe ?? null;
  const tried = 'recipeAt' in details;
  const [state, setState] = useState(/** @type {'idle' | 'reading' | 'failed'} */ ('idle'));
  const [open, setOpen] = useState(setting('recipes_open_as') !== 'page');
  const [servings, setServings] = useState(/** @type {number | null} */ (null));
  const [cooking, setCooking] = useState(false);
  const [done, setDone] = useState(/** @type {string[]} */ ([]));
  const units = /** @type {import('./quantities.js').Units} */ (String(setting('recipes_units') ?? 'written'));
  const cookPanel = useRef(/** @type {HTMLElement | null} */ (null));
  useScreenOn(cooking && setting('recipes_screen_on') !== false);
  useEffect(() => { setServings(null); setCooking(false); setDone([]); setOpen(setting('recipes_open_as') !== 'page'); }, [item.key]);
  useEffect(() => {
    if (recipe || tried || !item.url || state !== 'idle') return;
    setState('reading');
    readRecipe(item).then((r) => setState(r.failed ? 'failed' : 'idle'), () => setState('failed'));
  }, [item.key, recipe, tried]);
  useEffect(() => { if (cooking) cookPanel.current?.focus(); }, [cooking]);

  if (!item.url && !recipe) return null;
  if (!open) return <p class="recipe__toggle"><button class="sy-btn label" type="button" onClick={() => setOpen(true)}><Icon name="type-recipes" />{t('recipes.show')}</button></p>;
  if (!recipe) {
    if (state === 'reading') return <p class="body muted recipe__status" role="status">{t('recipes.reading')}</p>;
    if (state === 'failed') return <p class="body muted recipe__status" role="status">{t('recipes.failed')}</p>;
    return tried ? <p class="body muted recipe__status">{t('recipes.none')}</p> : null;
  }
  const written = recipe.servings;
  const now = servings ?? written;
  const factor = written && now ? now / written : 1;
  const times = [
    recipe.prepMinutes ? t('recipes.prep', { time: duration(recipe.prepMinutes) }) : null,
    recipe.cookMinutes ? t('recipes.cook', { time: duration(recipe.cookMinutes) }) : null,
    recipe.totalMinutes ? t('recipes.total', { time: duration(recipe.totalMinutes) }) : null,
  ].filter(Boolean);
  const ingredients = (
    <ul class="recipe__ingredients">
      {recipe.ingredients.map((line, i) => <li key={i} class="body">{scaleLine(line, factor, units)}</li>)}
    </ul>
  );
  const steps = recipe.sections.map((sec, s) => (
    <div key={s} class="recipe__section">
      {sec.name && <h4 class="label">{sec.name}</h4>}
      <ol class="recipe__steps">
        {sec.steps.map((step, i) => {
          const id = `${s}.${i}`;
          const ticked = done.includes(id);
          return (
            <li key={id} class={`body${ticked ? ' is-done' : ''}`}>
              {cooking
                ? <button class="recipe__step" type="button" aria-pressed={ticked ? 'true' : 'false'} onClick={() => setDone((d) => (ticked ? d.filter((x) => x !== id) : [...d, id]))}>{stepIn(step, units)}</button>
                : stepIn(step, units)}
            </li>
          );
        })}
      </ol>
    </div>
  ));
  const card = (
    <>
      {times.length > 0 && <p class="meta recipe__times">{times.join(' · ')}</p>}
      {written && (
        <div class="recipe__servings" role="group" aria-label={t('recipes.servings', { n: now ?? written })}>
          <button class="sy-btn sy-btn--icon" type="button" aria-label={t('recipes.fewer')} disabled={(now ?? 1) <= 1} onClick={() => setServings(Math.max(1, (now ?? written) - 1))}><span aria-hidden="true">−</span></button>
          <span class="label sy-num" aria-live="polite">{t('recipes.servings', { n: now ?? written })}</span>
          <button class="sy-btn sy-btn--icon" type="button" aria-label={t('recipes.more')} onClick={() => setServings((now ?? written) + 1)}><Icon name="plus" /></button>
          {factor !== 1 && <span class="caption muted">{t('recipes.scaled', { n: written })}</span>}
        </div>
      )}
      {!written && recipe.yields && <p class="meta">{t('recipes.yields', { yields: recipe.yields })}</p>}
      <h3 class="section-title">{t('recipes.ingredients')}</h3>
      {ingredients}
      <h3 class="section-title">{t('recipes.steps')}</h3>
      {steps}
    </>
  );
  if (cooking) {
    return (
      <section class="recipe recipe--cooking" ref={cookPanel} tabIndex={-1} aria-label={t('recipes.cookMode')} onKeyDown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); setCooking(false); } }}>
        <div class="recipe__bar">
          <p class="caption muted" role="status">{t('recipes.cookOn')}</p>
          <button class="sy-btn sy-btn--primary label" type="button" onClick={() => setCooking(false)}><Icon name="check" />{t('recipes.cookDone')}</button>
        </div>
        {card}
      </section>
    );
  }
  return (
    <section class="recipe" aria-labelledby={`recipe-${item.key}`}>
      <div class="recipe__bar">
        <h2 class="section-title" id={`recipe-${item.key}`}>{recipe.name ?? t('recipes.card')}</h2>
        <button class="sy-btn label" type="button" onClick={() => setCooking(true)}><Icon name="type-recipes" />{t('recipes.cookMode')}</button>
        {setting('recipes_open_as') === 'page' && <button class="sy-btn sy-btn--quiet label" type="button" onClick={() => setOpen(false)}>{t('recipes.hide')}</button>}
      </div>
      {card}
    </section>
  );
}
