// About (docs/screens.md, Settings → About): the version, the license, the privacy
// promise in plain words, and where the source lives.

import { t } from '@core/catalog.js';
import { library } from '@core/library.js';
import { Sidebar, MenuButton } from '../components/Drawer.jsx';
import { Icon } from '../components/Icon.jsx';
import markLight from '../../brand/logo/mark-small.svg';

export function AboutScreen() {
  const info = library?.info;
  return (
    <>
      <Sidebar label={t('settings.title')} title={t('settings.title')}><nav class="sy-side side__list"><a href="/settings" class="body"><span class="sy-side__name">{t('settings.title')}</span></a><a href="/about" class="body" aria-current="page"><span class="sy-side__name">{t('settings.about')}</span></a></nav></Sidebar>
      <main class="frame__main" aria-labelledby="screen-title">
        <div class="toolbar"><MenuButton /><h1 class="screen-title toolbar__title" id="screen-title">{t('settings.about')}</h1></div>
        <div class="list about">
          <div class="about__head"><img src={markLight} alt="" width="48" height="48" /><div><p class="section-title">{t('app.name')} {__APP_VERSION__}</p><p class="meta muted">{t('about.tagline')}</p></div></div>
          <section class="sy-panel about__panel"><h2 class="label">{t('about.privacy.title')}</h2><p class="body">{t('about.privacy.text')}</p></section>
          <section class="sy-panel about__panel"><h2 class="label">{t('about.license.title')}</h2><p class="body">{t('about.license.text')}</p><a class="sy-btn label" href="https://github.com/fortechsupport/seymour" target="_blank" rel="noopener noreferrer"><Icon name="external" />{t('about.source')}</a></section>
          <section class="sy-panel about__panel"><h2 class="label">{t('about.device.title')}</h2><p class="body">{info ? t('about.device.text', { id: info.deviceId, items: info.items, feeds: info.feeds }) : ''}</p></section>
          <section class="sy-panel about__panel"><h2 class="label">{t('about.help.title')}</h2><p class="body">{t('about.help.text')}</p></section>
        </div>
      </main>
    </>
  );
}
