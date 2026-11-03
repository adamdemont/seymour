// The frame and the screen the route names (docs/screens.md). Slice 1: the frame, the
// Items sidebar with live counts and the Items list in the Table layout, from the
// library; feeds, the reader and Add follow in slices 2 and 3.

import { t } from '@core/catalog.js';
import { route } from '@core/router.js';
import { Rail, Tabs } from './components/Rail.jsx';
import { ItemsScreen } from './screens/Items.jsx';

export function App() {
  const screen = route.value.screen;
  const dark = document.documentElement.dataset.theme !== 'daylight';
  return (
    <div class="frame">
      <Rail dark={dark} />
      {screen === 'items' || screen === 'item' ? <ItemsScreen /> : <ItemsScreen />}
      <Tabs />
    </div>
  );
}


