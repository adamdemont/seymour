// Follow anything (the prototype Adam approved, December 16): one box for everything. What's
// typed opens Add, which looks for a feed or calendar and offers the modules that could keep
// it (app/module-hints.js), all worked out on this device. Each example below opens Add with
// its words typed in, so what's offered is what you'd get typing it yourself.

import { useState } from 'preact/hooks';
import { t } from '@core/catalog.js';
import { navigate, href } from '../router.js';
import { ScreenHead } from '../ui.jsx';
import { Icon } from '../Icon.jsx';
import { addOpen } from '../add-open.js';

/** Examples: what's typed, what it is, and whether Add looks for a feed at once. Every one is offered a module by hintsFor. */
const EXAMPLES = /** @type {const} */ ([
  { text: 'harborlabs.com', kind: 'company', find: true },
  { text: 'Tampa Bay Lightning NHL', kind: 'team', find: false },
  { text: 'Asheville, NC', kind: 'place', find: false },
  { text: 'https://store.example/skillet', kind: 'product', find: false },
  { text: 'G4 1215', kind: 'flight', find: false },
  { text: 'Mom’s birthday Jan 9', kind: 'date', find: false },
  { text: 'passport expires 6/14/2027', kind: 'document', find: false },
  { text: '978-0-593-31817-1', kind: 'book', find: false },
]);

export function FollowScreen() {
  const [text, setText] = useState('');
  const go = (/** @type {Event} */ e) => {
    e.preventDefault();
    const s = text.trim();
    if (!s) return;
    addOpen.value = { text: s };
    setText('');
  };
  return (
    <div class="fr-screen fr-follow">
      <ScreenHead title={t('frame.screen.follow')} sub={t('frame.follow.sub')} />
      <form class="fr-follow__box" role="search" aria-label={t('frame.screen.follow')} onSubmit={go}>
        <label class="sy-visually-hidden" for="follow-box">{t('frame.follow.label')}</label>
        <Icon name="plus" />
        <input id="follow-box" class="fr-follow__input" type="text" autoComplete="off" autoCapitalize="off" spellcheck={false} maxLength={200}
          placeholder={t('frame.follow.placeholder')} value={text} onInput={(e) => setText(/** @type {HTMLInputElement} */ (e.currentTarget).value)} />
        <button type="submit" class="fr-btn fr-btn--primary" disabled={!text.trim()}>{t('frame.follow.go')}</button>
      </form>
      <section class="fr-follow__part" aria-labelledby="follow-examples">
        <h2 class="fr-follow__head" id="follow-examples">{t('frame.follow.examples')}</h2>
        <ul class="fr-follow__grid">
          {EXAMPLES.map((x) => (
            <li key={x.text}>
              <button type="button" class="fr-follow__ex" onClick={() => { addOpen.value = { text: x.text, find: x.find }; }}>
                <span class="fr-follow__what">{x.text}</span>
                <span class="fr-hint">{t(`frame.follow.kind.${x.kind}`)}</span>
              </button>
            </li>
          ))}
        </ul>
      </section>
      <section class="fr-follow__part" aria-labelledby="follow-bring">
        <h2 class="fr-follow__head" id="follow-bring">{t('frame.follow.bring')}</h2>
        <ul class="fr-follow__grid fr-follow__grid--3">
          <li><a class="fr-follow__ex" href={href('/bring')} onClick={(e) => { e.preventDefault(); navigate('/bring'); }}>
            <span class="fr-follow__what"><Icon name="rss" />{t('frame.follow.opml')}</span><span class="fr-hint">{t('frame.follow.opmlText')}</span></a></li>
          <li><button type="button" class="fr-follow__ex" onClick={() => { addOpen.value = { section: 'events' }; }}>
            <span class="fr-follow__what"><Icon name="calendar" />{t('frame.follow.calendar')}</span><span class="fr-hint">{t('frame.follow.calendarText')}</span></button></li>
          <li><a class="fr-follow__ex" href={href('/bring')} onClick={(e) => { e.preventDefault(); navigate('/bring'); }}>
            <span class="fr-follow__what"><Icon name="mic" />{t('frame.follow.podcasts')}</span><span class="fr-hint">{t('frame.follow.podcastsText')}</span></a></li>
        </ul>
        <p class="fr-hint">{t('frame.follow.starters')} <button type="button" class="fr-link" onClick={() => { addOpen.value = { mode: 'starters' }; }}>{t('frame.add.starters')}</button></p>
      </section>
    </div>
  );
}
