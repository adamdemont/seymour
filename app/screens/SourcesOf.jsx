// A module's sources on a page of their own (December 16): Podcasts' shows and channels,
// Calendar's calendars. The panel's source list, for the sections the module keeps.

import { t } from '@core/catalog.js';
import { route } from '../router.js';
import { ScreenHead } from '../ui.jsx';
import { Icon } from '../Icon.jsx';
import { addOpen } from '../add-open.js';
import { SourcesTab } from '../Panel.jsx';

const OF = /** @type {Record<string, { only: string[], title: string, sub: string, add: string, section: string }>} */ ({
  podcastShows: { only: ['podcasts', 'videos'], title: 'frame.section.podcasts', sub: 'frame.hub.showsSub', add: 'frame.hub.addShow', section: 'podcasts' },
  eventCalendars: { only: ['events'], title: 'frame.section.events', sub: 'frame.hub.calendarsSub', add: 'frame.hub.addCalendar', section: 'events' },
});

export function SourcesOfScreen() {
  const o = OF[route.value.screen] ?? OF.podcastShows;
  return (
    <div class="fr-screen">
      <ScreenHead title={t(o.title)} sub={t(o.sub)}
        actions={<button type="button" class="fr-btn fr-btn--primary" onClick={() => { addOpen.value = { section: o.section }; }}><Icon name="plus" />{t(o.add)}</button>} />
      <section class="fr-setcard"><SourcesTab only={o.only} /></section>
    </div>
  );
}
