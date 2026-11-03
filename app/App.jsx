// The frame and the screen the route names (docs/screens.md). Slice 0 draws the frame
// and the Items screen's empty state; the library, feeds and the reader follow in
// slices 1 to 3.

import { t } from '@core/catalog.js';
import { route } from '@core/router.js';
import { Rail, Tabs } from './components/Rail.jsx';
import { EmptyState } from './components/EmptyState.jsx';
import { Icon } from './components/Icon.jsx';

function ItemsScreen() {
  return (
    <main class="frame__main" aria-labelledby="screen-title">
      <div class="toolbar">
        <h1 class="screen-title toolbar__title" id="screen-title">{t('items.unread')} <span class="meta toolbar__count sy-num">0</span></h1>
        <span class="toolbar__gap" />
        <span class="meta muted">{t('sync.offline')}</span>
        <a class="sy-btn sy-btn--primary label" href="/add"><Icon name="plus" />{t('items.add')}</a>
      </div>
      <div class="list">
        <EmptyState
          icon="inbox"
          title={t('items.empty.title')}
          text={t('items.empty.text')}
          note={t('items.empty.note')}
          actions={
            <>
              <a class="sy-btn sy-btn--primary label" href="/add">{t('items.empty.addFeed')}</a>
              <a class="sy-btn label" href="/add?what=item">{t('items.empty.addItem')}</a>
              <a class="sy-btn label" href="/add?what=import">{t('items.empty.import')}</a>
            </>
          }
        />
      </div>
    </main>
  );
}

function Sidebar() {
  return (
    <aside class="frame__side" aria-label={t('items.title')}>
      <div class="section-title side__title">{t('items.title')}</div>
      <div class="sy-side side__list">
        <a href="/items/unread" class="body" aria-current="page"><span class="sy-side__name">{t('items.unread')}</span><span class="sy-count caption sy-num">0</span></a>
        <a href="/items/all" class="body"><span class="sy-side__name">{t('items.all')}</span></a>
        <a href="/items/today" class="body"><span class="sy-side__name">{t('items.today')}</span></a>
        <a href="/items/favorites" class="body"><span class="sy-side__name">{t('items.favorites')}</span></a>
        <a href="/items/saved" class="body"><span class="sy-side__name">{t('items.saved')}</span></a>
      </div>
    </aside>
  );
}

export function App() {
  const screen = route.value.screen;
  const dark = document.documentElement.dataset.theme !== 'daylight';
  return (
    <div class="frame">
      <Rail dark={dark} />
      {screen === 'items' && <Sidebar />}
      <ItemsScreen />
      <Tabs />
    </div>
  );
}
