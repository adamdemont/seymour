// Getting started (Adam's review, December 3): after Welcome, a short list of steps on Home
// that leaves someone able to use Seymour, whatever they know about apps: follow a few
// things, open one, put Seymour on the device, keep the library safe, and choose how
// Seymour helps (tips, and opt-in usage counts, off unless turned on). One step is open at a
// time; each is done by doing it, or skipped. Hidden for good with Hide, and back from the
// ? sheet or Settings, General. Its words are the catalog's guide part.

import { useEffect, useState } from 'preact/hooks';
import { t } from '@core/catalog.js';
import { installed } from '@core/feedback.js';
import { useWords } from './words.js';
import { pref, setPref } from './prefs.js';
import { navigate, href } from './router.js';
import { addOpen } from './add-open.js';
import { useSync } from './sync.js';
import { useQuery } from './library.js';
import { installOffer, justInstalled } from './install-offer.js';
import { stepDone, quietGuide } from './guide-watch.js';
import { say } from './toast.jsx';
import { Icon } from './Icon.jsx';
import { isOn, switchOff } from './sections-on.js';

export const STEPS = ['follow', 'read', 'install', 'safe', 'choose'];

/** Where Install Seymour's help starts for this device. */
export const installHelp = (ua = typeof navigator === 'undefined' ? '' : navigator.userAgent) =>
  `/help/install#${/iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && typeof navigator !== 'undefined' && navigator.maxTouchPoints > 1) ? 'iphone' : /Android/.test(ua) ? 'android' : 'computer'}`;

/** Whether this browser takes usage counts (asked once; app/usage.js). */
function useUsageOffered() {
  const [offered, setOffered] = useState(false);
  useEffect(() => { let on = true; import('./usage.js').then((m) => m.usageReady()).then((r) => { if (on) setOffered(r); }).catch(() => {}); return () => { on = false; }; }, []);
  return offered || pref('privacy.usageCounts') === true;
}

/** Which steps are done: by what's true (something followed, Seymour installed, sync on) or marked done or skipped. */
export function useSteps() {
  const sources = /** @type {any[]} */ (useQuery('panel.sources').result.value ?? []);
  const sync = useSync();
  const marked = /** @type {string[]} */ (pref('guide.done') ?? []);
  /** @type {Record<string, boolean>} */
  const done = {
    follow: sources.length > 0 || marked.includes('follow'),
    read: marked.includes('read'),
    install: installed() || justInstalled.value || marked.includes('install'),
    safe: sync.connected || marked.includes('safe'),
    choose: marked.includes('choose'),
  };
  return done;
}

/** Getting started, on Home, unless it's hidden. */
export function Guide() {
  return pref('guide.hidden') || quietGuide() ? null : <Steps />;
}

function Steps() {
  const words = useWords('guide');
  const done = useSteps();
  const [open, setOpen] = useState(/** @type {string | null} */ (null));
  const offered = useUsageOffered();
  if (!words) return null;
  const left = STEPS.filter((s) => !done[s]);
  const current = open && !done[open] ? open : left[0] ?? null;
  const n = STEPS.length - left.length;
  const hide = () => setPref('guide.hidden', true);
  if (!left.length) {
    return (
      <section class="fr-setcard fr-guide fr-guide--done" aria-labelledby="fr-guide">
        <h2 class="fr-guide__title" id="fr-guide"><Icon name="check" />{t('frame.guide.title')}</h2>
        <p class="fr-guide__lead">{t('frame.guide.doneAll')}</p>
        <div class="fr-toolbar"><button type="button" class="fr-btn" onClick={hide}>{t('frame.guide.close')}</button></div>
      </section>
    );
  }
  return (
    <section class="fr-setcard fr-guide" aria-labelledby="fr-guide">
      <div class="fr-guide__head">
        <h2 class="fr-guide__title" id="fr-guide">{t('frame.guide.title')}</h2>
        <span class="fr-guide__progress">{t('frame.guide.progress', { n, total: STEPS.length })}</span>
        <button type="button" class="fr-iconbtn" aria-label={t('frame.guide.hide')} title={t('frame.guide.hide')}
          onClick={() => { hide(); say(t('frame.guide.hidden')); }}><Icon name="close" /></button>
      </div>
      <div class="fr-guide__bar" role="progressbar" aria-valuemin={0} aria-valuemax={STEPS.length} aria-valuenow={n} aria-label={t('frame.guide.title')}>
        <span style={{ width: `${(n / STEPS.length) * 100}%` }} />
      </div>
      {n === 0 && <p class="fr-guide__lead">{t('frame.guide.lead')}</p>}
      <ol class="fr-guide__steps">
        {STEPS.map((s, i) => {
          const isOpen = s === current;
          return (
            <li key={s} class={`fr-guide__step ${done[s] ? 'is-done' : ''} ${isOpen ? 'is-open' : ''}`}>
              <span class="fr-guide__mark" aria-hidden="true">{done[s] ? <Icon name="check" /> : i + 1}</span>
              <div class="fr-guide__body">
                {done[s] || isOpen
                  ? <h3 class="fr-guide__name">{t(`frame.guide.${s}.title`)}{done[s] && <span class="sy-visually-hidden">{` · ${t('frame.guide.stepDone')}`}</span>}</h3>
                  : <h3 class="fr-guide__name"><button type="button" class="fr-guide__pick" aria-expanded="false" onClick={() => setOpen(s)}>{t(`frame.guide.${s}.title`)}</button></h3>}
                {isOpen && <Step id={s} offered={offered} />}
              </div>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

/** One step's words and what to do. @param {{ id: string, offered: boolean }} props */
function Step({ id, offered }) {
  const skip = <button type="button" class="fr-btn fr-btn--quiet" onClick={() => stepDone(id)}>{t('frame.guide.skip')}</button>;
  if (id === 'choose') return <Choose offered={offered} />;
  return (
    <>
      <p class="fr-guide__text">{t(`frame.guide.${id}.text`)}</p>
      <div class="fr-toolbar">
        {id === 'follow' && <>
          <button type="button" class="fr-btn fr-btn--primary" onClick={() => { addOpen.value = { mode: 'starters' }; }}>{t('frame.guide.follow.go')}</button>
          <button type="button" class="fr-btn" onClick={() => { addOpen.value = {}; }}>{t('frame.guide.follow.add')}</button>
        </>}
        {id === 'read' && <a class="fr-btn fr-btn--primary" href={href('/articles')}>{t('frame.guide.read.go')}</a>}
        {id === 'install' && <Install />}
        {id === 'safe' && <button type="button" class="fr-btn fr-btn--primary" onClick={() => navigate('/settings/sync')}>{t('frame.guide.safe.go')}</button>}
        {skip}
      </div>
    </>
  );
}

/** Install: the browser's own offer where it makes one, else the help page for this device, in a new tab. */
function Install() {
  const offer = installOffer.value;
  const go = async () => {
    try {
      offer.prompt();
      const choice = await offer.userChoice;
      installOffer.value = null;
      if (choice?.outcome === 'accepted') { stepDone('install'); say(t('frame.guide.install.done')); }
    } catch { installOffer.value = null; }
  };
  return offer
    ? <button type="button" class="fr-btn fr-btn--primary" onClick={go}>{t('frame.guide.install.go')}</button>
    : <a class="fr-btn fr-btn--primary" href={installHelp()} target="_blank" rel="noopener">{t('frame.guide.install.how')}<Icon name="ext" /></a>;
}

/** Tips, the Weather section (December 11), and usage counts where they're taken: one switch each, then Done. @param {{ offered: boolean }} props */
function Choose({ offered }) {
  const sw = (/** @type {string} */ key, /** @type {string} */ id, /** @type {string} */ label, /** @type {string} */ helpKey, /** @type {any} */ more = null) => (
    <div class="fr-setrow">
      <div class="fr-setrow__text">
        <label class="fr-setrow__label" for={id}>{t(label)}</label>
        <p class="fr-setrow__help" id={`${id}-help`}>{t(helpKey)}{more}</p>
      </div>
      <input type="checkbox" role="switch" class="fr-switch" id={id} checked={pref(key) === true} aria-describedby={`${id}-help`}
        onChange={(e) => setPref(key, /** @type {HTMLInputElement} */ (e.currentTarget).checked)} />
    </div>
  );
  return (
    <>
      <p class="fr-guide__text">{t('frame.guide.choose.text')}</p>
      {sw('help.tips', 'guide-tips', 'frame.guide.choose.tips', 'frame.guide.choose.tipsHelp')}
      <div class="fr-setrow">
        <div class="fr-setrow__text">
          <label class="fr-setrow__label" for="guide-weather">{t('frame.guide.choose.weather')}</label>
          <p class="fr-setrow__help" id="guide-weather-help">{t('frame.guide.choose.weatherHelp')}</p>
        </div>
        <input type="checkbox" role="switch" class="fr-switch" id="guide-weather" checked={isOn('weather')} aria-describedby="guide-weather-help"
          onChange={(e) => switchOff('weather', /** @type {HTMLInputElement} */ (e.currentTarget).checked)} />
      </div>
      <div class="fr-setrow">
        <div class="fr-setrow__text">
          <label class="fr-setrow__label" for="guide-jobs">{t('frame.guide.choose.jobs')}</label>
          <p class="fr-setrow__help" id="guide-jobs-help">{t('frame.guide.choose.jobsHelp')}</p>
        </div>
        <input type="checkbox" role="switch" class="fr-switch" id="guide-jobs" checked={isOn('jobs')} aria-describedby="guide-jobs-help"
          onChange={(e) => switchOff('jobs', /** @type {HTMLInputElement} */ (e.currentTarget).checked)} />
      </div>
      <div class="fr-setrow">
        <div class="fr-setrow__text">
          <label class="fr-setrow__label" for="guide-products">{t('frame.guide.choose.products')}</label>
          <p class="fr-setrow__help" id="guide-products-help">{t('frame.guide.choose.productsHelp')}</p>
        </div>
        <input type="checkbox" role="switch" class="fr-switch" id="guide-products" checked={isOn('products')} aria-describedby="guide-products-help"
          onChange={(e) => switchOff('products', /** @type {HTMLInputElement} */ (e.currentTarget).checked)} />
      </div>
      {offered && sw('privacy.usageCounts', 'guide-usage', 'frame.guide.choose.usage', 'frame.guide.choose.usageHelp',
        <> <a href="/privacy#usage" target="_blank" rel="noopener">{t('frame.guide.choose.policy')}</a></>)}
      <div class="fr-toolbar"><button type="button" class="fr-btn fr-btn--primary" onClick={() => stepDone('choose')}>{t('frame.guide.choose.go')}</button></div>
    </>
  );
}

/** Settings, General: the tips again, and Getting started back on Home. */
export function GuideCard() {
  if (!useWords('guide')) return null;
  return (
    <section class="fr-setcard" aria-labelledby="group-guide">
      <h2 class="fr-setcard__title" id="group-guide">{t('frame.guide.card.title')}</h2>
      <div class="fr-setrow">
        <div class="fr-setrow__text">
          <span class="fr-setrow__label">{t('frame.guide.card.tipsAgain')}</span>
          <p class="fr-setrow__help">{t('frame.guide.card.tipsAgainHelp')}</p>
        </div>
        <button type="button" class="fr-btn" onClick={() => { setPref('tips.seen', []); setPref('help.tips', true); say(t('frame.guide.card.tipsAgainDone')); }}>{t('frame.guide.card.tipsAgain')}</button>
      </div>
      <div class="fr-toolbar">
        <button type="button" class="fr-btn" onClick={() => { setPref('guide.hidden', false); navigate('/home'); }}>{t('frame.guide.card.guideAgain')}</button>
      </div>
    </section>
  );
}
