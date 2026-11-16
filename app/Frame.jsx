// The frame (docs/screens.md, The frame): the navigation panel beside the main area on a
// tablet or a computer; on a phone a header, the main area and the bottom bar, with More
// opening the panel's tabs as a screen. The main area shows the screen the address names.

import { useEffect } from 'preact/hooks';
import { t } from '@core/catalog.js';
import { Icon } from './Icon.jsx';
import { Panel, PanelTabs, StatusLine, Count, clock } from './Panel.jsx';
import { useQuery } from './library.js';
import { pref } from './prefs.js';
import { route, href } from './router.js';
import { TAB_BAR, BY_ID } from './sections.js';
import { FollowingScreen } from './screens/Following.jsx';
import { NeedsAttentionScreen } from './screens/NeedsAttention.jsx';
import { TrashScreen } from './screens/Trash.jsx';
import { SettingsScreen } from './screens/Settings.jsx';
import { BringScreen } from './screens/Bring.jsx';
import { ArticlesScreen } from './screens/Articles.jsx';
import { ReaderScreen } from './screens/Reader.jsx';
import { SourceScreen } from './screens/Source.jsx';
import { PodcastsScreen, EpisodeScreen } from './screens/Podcasts.jsx';
import { PlayerScreen } from './screens/Player.jsx';
import { VideosScreen, VideoScreen } from './screens/Videos.jsx';
import { EventsScreen } from './screens/Events.jsx';
import { EventScreen } from './screens/Event.jsx';
import { ForumsScreen } from './screens/Forums.jsx';
import { ThreadScreen } from './screens/Thread.jsx';
import { PostScreen } from './screens/Post.jsx';
import { TasksScreen } from './screens/Tasks.jsx';
import { TaskScreen } from './screens/Task.jsx';
import { ProjectsScreen } from './screens/Projects.jsx';
import { SavedScreen } from './screens/Saved.jsx';
import { SavedGroupScreen } from './screens/SavedGroup.jsx';
import { NotesScreen } from './screens/Notes.jsx';
import { ShareScreen } from './screens/Share.jsx';
import { ProjectScreen } from './screens/Project.jsx';
import { ConnectSocialScreen } from './SocialAccounts.jsx';
import { SocialScreen } from './screens/Social.jsx';
import { PlayerBar } from './PlayerBar.jsx';
import { Toast } from './toast.jsx';
import { AddSheet, addOpen } from './Add.jsx';
import { HelpSheet, helpOpen } from './Help.jsx';

/** The name of the screen showing, for the phone's header and the page's title. */
export function screenName(/** @type {import('./router.js').Route} */ r) {
  if (r.screen === 'section' || r.screen === 'source' || r.screen === 'item') return t(`frame.section.${r.path.split('/')[1]}`);
  if (BY_ID[r.screen]) return t(`frame.section.${r.screen}`);
  if (r.screen === 'notFound') return t('frame.notFound.title');
  return t(`frame.screen.${r.screen}`);
}

/** The screens that are a level down from one in the bottom bar or More, so the header offers Back. */
const NESTED = new Set(['project', 'task', 'journalEntry', 'journalDay', 'savedNotes', 'source', 'item', 'person', 'player', 'queue']);

/** A screen not built yet: its name and where it will come from. */
function Soon() {
  const name = screenName(route.value);
  return (
    <div class="fr-screen">
      <h1 class="screen-title fr-screen__title" id="fr-title" tabIndex={-1}>{name}</h1>
      <p class="fr-soon">{route.value.screen === 'notFound' ? t('frame.notFound.text') : t('frame.soon')}</p>
    </div>
  );
}

/** More, on a phone: the panel's three tabs and the status line. */
function MoreScreen() {
  return (
    <div class="fr-screen fr-more">
      <h1 class="sy-visually-hidden" id="fr-title">{t('frame.screen.more')}</h1>
      <PanelTabs where="more" />
      <div class="fr-rule" role="presentation" />
      <StatusLine />
      <button type="button" class="fr-btn fr-btn--quiet" onClick={() => { helpOpen.value = true; }}>{t('frame.help.title')}</button>
    </div>
  );
}

function Screen() {
  switch (route.value.screen) {
    case 'more': return <MoreScreen />;
    case 'following': return <FollowingScreen />;
    case 'needsAttention': return <NeedsAttentionScreen />;
    case 'trash': return <TrashScreen />;
    case 'settings': return <SettingsScreen />;
    case 'bring': return <BringScreen />;
    case 'connectSocial': return <ConnectSocialScreen />;
    case 'tasks': return <TasksScreen />;
    case 'task': return <TaskScreen />;
    case 'projects': return <ProjectsScreen />;
    case 'savedNotes': return <NotesScreen />;
    case 'share': return <ShareScreen key={route.value.query.toString()} />;
    case 'saved': return route.value.params.tag || route.value.params.cat ? <SavedGroupScreen /> : <SavedScreen />;
    case 'project': return <ProjectScreen />;
    case 'section': {
      const sec = route.value.params.section;
      return sec === 'articles' ? <ArticlesScreen /> : sec === 'podcasts' ? <PodcastsScreen /> : sec === 'videos' ? <VideosScreen /> : sec === 'events' ? <EventsScreen /> : sec === 'forums' ? <ForumsScreen /> : sec === 'social' ? <SocialScreen /> : <Soon />;
    }
    case 'player': case 'queue': return <PlayerScreen />;
    case 'source': return <SourceScreen />;
    case 'item': {
      const sec = route.value.params.section;
      return sec === 'articles' ? <ReaderScreen /> : sec === 'podcasts' ? <EpisodeScreen /> : sec === 'videos' ? <VideoScreen /> : sec === 'events' ? <EventScreen /> : sec === 'forums' ? <ThreadScreen /> : sec === 'social' ? <PostScreen /> : <Soon />;
    }
    default: return <Soon />;
  }
}

/** The phone's bottom bar: Home, Search, Saved, Tasks and More (screens.md, At a glance). */
function TabBar() {
  const { now, todayEnd } = clock();
  const counts = Object.fromEntries(/** @type {any[]} */ (useQuery('panel.sectionCounts', { now, todayEnd }).result.value ?? []).map((r) => [r.section, r.count]));
  const here = route.value.screen;
  return (
    <nav class="fr-tabbar" aria-label={t('frame.tabbar.label')}>
      {TAB_BAR.map((id) => (
        <a key={id} href={href(`/${id}`)} aria-current={here === id ? 'page' : undefined}>
          <Icon name={id} />
          <span>{t(`frame.section.${id}`)}</span>
          <Count n={counts[id] ?? 0} what={t(`frame.count.${id}`)} />
        </a>
      ))}
      <a href={href('/more')} aria-current={!TAB_BAR.includes(here) ? 'page' : undefined}>
        <Icon name="more" />
        <span>{t('frame.tabbar.more')}</span>
      </a>
    </nav>
  );
}

export function Frame() {
  const r = route.value;
  const name = screenName(r);
  useEffect(() => { document.title = t('frame.pageTitle', { name }); }, [name]);
  // A new screen starts at its top, and focus moves to its title for a screen reader.
  useEffect(() => {
    const main = document.getElementById('fr-main');
    main?.scrollTo(0, 0);
    const title = document.getElementById('fr-title');
    if (title && document.activeElement && !document.activeElement.closest('.fr-panel, .fr-tabbar, .fr-more')) title.focus({ preventScroll: true });
  }, [r.path]);
  const collapsed = !!pref('panel.collapsed');
  return (
    <div class={`fr ${collapsed ? 'fr--collapsed' : ''}`} style={{ '--fr-nav-w': `${collapsed ? 64 : pref('panel.width')}px` }}>
      <a class="fr-skip" href="#fr-main">{t('frame.skip')}</a>
      <Panel />
      <header class="fr-header">
        {NESTED.has(r.screen) && (
          <button type="button" class="fr-iconbtn" aria-label={t('frame.back')} onClick={() => history.back()}><Icon name="back" /></button>
        )}
        <p class="fr-header__title" aria-hidden="true">{r.screen === 'more' ? t('frame.brand') : name}</p>
        <button type="button" class="fr-iconbtn" aria-label={t('frame.add.title')} onClick={() => { addOpen.value = {}; }}><Icon name="plus" /></button>
      </header>
      <main class="fr-main" id="fr-main" tabIndex={-1}>
        <Screen />
      </main>
      <PlayerBar />
      <TabBar />
      <AddSheet />
      <HelpSheet />
      <Toast />
    </div>
  );
}
