// The frame and the screen the route names (docs/screens.md). v0.1: Items with the
// reader, Feeds, Add, Settings and Logs; Dashboard, Entertainment, Organize and the Trash
// say which release brings them.

import { t } from '@core/catalog.js';
import { route } from '@core/router.js';
import { activeTheme } from '@core/settings.js';
import { DARK_THEMES } from '@core/themes.js';
import { useQuery } from '@core/use-query.js';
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
    case 'entertainment': case 'title': return <SoonScreen icon="entertainment" name={t('rail.entertainment')} release="v0.4" />;
    case 'organize': return <OrganizeScreen />;
    case 'trash': return <TrashScreen />;
    case 'setup': return <SetupScreen />;
    case 'about': case 'help': return <AboutScreen />;
    case 'connectDone': return <ConnectScreen />;
    default: return <SoonScreen icon="inbox" name={t('app.notFound')} release="v0.2" />;
  }
}

export function App() {
  const problems = useQuery('problems.open');
  const open = /** @type {any[]} */ (problems.result.value ?? []).length;
  const dark = DARK_THEMES.has(activeTheme.value);
  if (route.value.screen === 'setup') return <><SetupScreen /><Notices /><Dialog /></>;
  return (
    <div class="frame">
      <Rail dark={dark} problems={open} />
      <Screen />
      <Tabs problems={open} />
      <Notices />
      <ShortcutSheet />
      <CommandPalette />
      <Dialog />
    </div>
  );
}
