// The frame and the screen the route names (docs/screens.md), with the docked player
// under it once something plays, and a module's floating player over it (the Video
// overlay, 3.10.5). A screen a module draws (Entertainment, 3.0) loads when it first
// opens, and says where to turn it on while it's off.

import { t } from '@core/catalog.js';
import { route } from '@core/router.js';
import { activeTheme } from '@core/settings.js';
import { DARK_THEMES } from '@core/themes.js';
import { useQuery } from '@core/use-query.js';
import { useEffect, useState } from 'preact/hooks';
import { moduleScreen, loadPart } from '@core/modules.js';
import { EmptyState } from './components/EmptyState.jsx';
import { Rail, Tabs } from './components/Rail.jsx';
import { Notices } from './components/Notices.jsx';
import { ShortcutSheet, CommandPalette } from './components/Shortcuts.jsx';
import { Dialog } from './components/Dialog.jsx';
import { ItemsScreen } from './screens/Items.jsx';
import { FeedsScreen, FeedScreen, FeedHealthScreen } from './screens/Feeds.jsx';
import { AddScreen } from './screens/Add.jsx';
import { SettingsScreen } from './screens/Settings.jsx';
import { LogsScreen } from './screens/Logs.jsx';
import { SoonScreen } from './screens/Soon.jsx';
import { OrganizeScreen } from './screens/Organize.jsx';
import { TrashScreen } from './screens/Trash.jsx';
import { DashboardScreen } from './screens/Dashboard.jsx';
import { SetupScreen } from './screens/Setup.jsx';
import { AboutScreen } from './screens/About.jsx';
import { ConnectScreen } from './screens/Connect.jsx';
import { PlayerBar } from './components/Player.jsx';
import { OfflineDialogs } from './components/Offline.jsx';
import { current, options, floating } from '@core/player.js';
import { spoken } from '@core/announce.js';
import { formatsChanged } from '@core/language.js';

/** What Accessibility's Announce changes says (0.8.17), for screen readers only. */
const Announcer = () => <div class="sy-visually-hidden" role="status" aria-live="polite" id="announcer">{spoken.value}</div>;

/** A module's screen, loaded the first time it opens; until then its place is held, empty. @param {{ name: string }} props */
function ModuleScreen({ name }) {
  const loader = moduleScreen(name);
  const [Part, setPart] = useState(/** @type {{ loader: any, Part: any } | null} */ (null));
  useEffect(() => {
    let alive = true;
    if (loader) loadPart(loader).then((p) => { if (alive) setPart({ loader, Part: p }); });
    return () => { alive = false; };
  }, [loader]);
  if (!loader) {
    return (
      <main class="frame__main" aria-labelledby="screen-title">
        <div class="toolbar"><h1 class="screen-title toolbar__title" id="screen-title">{t(`rail.${name === 'title' ? 'entertainment' : name}`)}</h1></div>
        <EmptyState icon="entertainment" title={t('app.moduleOff.title', { name: t('rail.entertainment') })} text={t('app.moduleOff.text')} actions={<a class="sy-btn label" href="/settings/modules">{t('app.moduleOff.open')}</a>} />
      </main>
    );
  }
  if (!Part || Part.loader !== loader || !Part.Part) return <main class="frame__main" aria-busy="true" />;
  const Shown = Part.Part;
  return <Shown />;
}

function Screen() {
  switch (route.value.screen) {
    case 'items': case 'item': return <ItemsScreen />;
    case 'feeds': return <FeedsScreen />;
    case 'feedHealth': return <FeedHealthScreen />;
    case 'feed': return <FeedScreen />;
    case 'add': case 'share': return <AddScreen />;
    case 'settings': return <SettingsScreen />;
    case 'logs': return <LogsScreen />;
    case 'dashboard': return <DashboardScreen />;
    case 'entertainment': case 'title': return <ModuleScreen name={route.value.screen} />;
    case 'organize': return <OrganizeScreen />;
    case 'trash': return <TrashScreen />;
    case 'setup': return <SetupScreen />;
    case 'about': case 'help': return <AboutScreen />;
    case 'connectDone': return <ConnectScreen />;
    default: return <SoonScreen icon="inbox" name={t('app.notFound')} release="v0.2" />;
  }
}

export function App() {
  void formatsChanged.value; // new formats (General settings) redraw every date and number
  const problems = useQuery('problems.open');
  const open = /** @type {any[]} */ (problems.result.value ?? []).length;
  const dark = DARK_THEMES.has(activeTheme.value);
  if (route.value.screen === 'setup') return <><SetupScreen /><Notices /><Dialog /><Announcer /></>;
  // The player docks under every screen once something plays (above the tab bar on a
  // phone, where it gives way while the reader shows the same episode).
  const loaded = current.value;
  const Floating = floating.value;
  const frame = !loaded ? 'frame' : `frame frame--player${options.value.size === 'small' ? ' frame--player-small' : ''}${route.value.params.key === loaded.key ? ' frame--player-here' : ''}`;
  return (
    <div class={frame}>
      <Rail dark={dark} problems={open} />
      <Screen />
      <PlayerBar />
      {Floating && <Floating />}
      <Tabs problems={open} />
      <Notices />
      <ShortcutSheet />
      <CommandPalette />
      <OfflineDialogs />
      <Dialog />
      <Announcer />
    </div>
  );
}
