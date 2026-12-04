// Tips (Adam's review, December 3): the first time someone opens a screen, one short tip
// about what they can do there, at the foot of the screen, out of the way: Got it, More
// help (the ? sheet), or Turn off tips. The very first tip says where help is. A touch
// screen gets its own words where gestures differ from a mouse and keys. Never over Welcome
// or a sheet, at most three a visit, and each screen's once (on every device: tips.seen
// syncs). Settings, General turns them off or shows them again; the ? sheet shows the
// screen's tip on request. Loaded a moment after the app opens, and only while tips are on.

import { useEffect, useState } from 'preact/hooks';
import { t } from '@core/catalog.js';
import { useWords } from './words.js';
import { route } from './router.js';
import { pref, setPref } from './prefs.js';
import { helpOpen, helpFor, tipAsked } from './Help.jsx';
import { say } from './toast.jsx';
import { Icon } from './Icon.jsx';
import { quietGuide } from './guide-watch.js';

/** The screens with a tip, by the ? sheet's name for them (app/Help.jsx, helpFor). */
export const TIPS = ['home', 'articles', 'reader', 'podcasts', 'player', 'videos', 'events', 'forums', 'social', 'tasks', 'projects', 'saved', 'search',
  'following', 'needsAttention', 'settings', 'journal', 'more'];
/** Tips with other words for a mouse and keys. */
const COMPUTER = new Set(['first', 'home', 'articles']);
const PER_VISIT = 3;
const WAIT = 1500;

const touch = () => typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
/** A tip's words for this device, after frame.guide.tip. @param {string} id */
export const tipKey = (id) => `${id}${!touch() && COMPUTER.has(id) ? '.computer' : ''}`;
/** The tip a screen has, or null. @param {import('./router.js').Route} r */
export const tipFor = (r) => { const s = helpFor(r); return TIPS.includes(s) ? s : null; };

let shownThisVisit = 0;

export function Tips() {
  const words = useWords('guide');
  const [tip, setTip] = useState(/** @type {string | null} */ (null));
  const r = route.value;
  const asked = tipAsked.value;
  // Asked for from the ? sheet: this screen's tip now, seen or not, tips on or off.
  useEffect(() => {
    if (!asked || !words) return;
    tipAsked.value = 0;
    const id = tipFor(route.value);
    if (id) setTip(id); else say(t('frame.guide.tipNone'));
  }, [asked, words]);
  // A new screen: its tip, a moment after it opens, if it has one not yet seen.
  useEffect(() => {
    setTip(null);
    if (!words || pref('help.tips') === false || shownThisVisit >= PER_VISIT || quietGuide()) return;
    const seen = /** @type {string[]} */ (pref('tips.seen') ?? []);
    const id = !seen.includes('first') ? 'first' : tipFor(r);
    if (!id || seen.includes(id)) return;
    // Not over Welcome or a sheet; after a note at the foot of the screen (a toast) has gone.
    let tries = 0;
    /** @type {ReturnType<typeof setTimeout>} */ let timer;
    const show = () => {
      if (document.querySelector('dialog[open], .fr-welcome')) return;
      if (document.querySelector('.fr-toast') && ++tries < 20) { timer = setTimeout(show, 1000); return; }
      shownThisVisit += 1;
      setPref('tips.seen', [...(/** @type {string[]} */ (pref('tips.seen') ?? [])), id]);
      setTip(id);
    };
    timer = setTimeout(show, WAIT);
    return () => clearTimeout(timer);
  }, [r.path, words]);
  if (!tip || !words) return null;
  const close = () => setTip(null);
  return (
    <div class="fr-tip" role="status" aria-labelledby="fr-tip-label">
      <span class="fr-tip__mark" aria-hidden="true"><Icon name="tip" /></span>
      <div class="fr-tip__body">
        <p class="fr-tip__text"><b id="fr-tip-label">{t('frame.guide.tipLabel')}</b> {t(`frame.guide.tip.${tipKey(tip)}`)}</p>
        <div class="fr-tip__do">
          <button type="button" class="fr-btn fr-btn--primary" onClick={close}>{t('frame.guide.tipGotIt')}</button>
          <button type="button" class="fr-btn fr-btn--quiet" onClick={() => { close(); helpOpen.value = true; }}>{t('frame.guide.tipMore')}</button>
          <button type="button" class="fr-link" onClick={() => { close(); setPref('help.tips', false); say(t('frame.guide.tipOffDone')); }}>{t('frame.guide.tipOff')}</button>
        </div>
      </div>
    </div>
  );
}
