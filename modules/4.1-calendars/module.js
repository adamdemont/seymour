// 4.1 Calendars: the Calendars feed type and the Event item type
// (docs/modules/4.1-calendars.md). Calendar files and event sites: each event on its
// date, repeating ones on every date they happen, in your time zone, with where and a
// map, and Add to calendar. Calendars have no directory: they're followed by their
// address, a webcal link, or a Meetup group's page. The agenda, the reader part, the
// platforms and the finder load the first time they're needed; this manifest, its
// settings, detection, refinement and words load with the app.

import { t } from '../../core/catalog.js';
import catalog from './catalog.js';
import settings from './settings.js';
import queries from './queries.js';
import { detect } from './detect.js';
import { calendarIn, eventsCalendarOf, mobilizonOf } from './addresses.js';

/** @type {import('../../core/modules.js').Module} */
export default {
  id: '4.1',
  name: 'Calendars',
  label: () => t('calendars.module.name'),
  about: () => t('calendars.module.about'),
  reliesOn: [],
  services: [],
  premium: false,
  feedTypes: [{
    type: 'Calendars',
    itemType: 'Event',
    priority: 60, // a calendar file is events whatever else it is; after Alerts and Status pages
    detect,
  }],
  itemTypes: [{
    type: 'Event',
    later: 'items.readLater',
    reader: () => import('./Reader.jsx'),
    ownLayout: { id: 'agenda', part: () => import('./Agenda.jsx') },
    layoutSetting: 'calendars_sort',
    downloads: ['ics', 'docx', 'pdf', 'md', 'txt'],
    downloadSetting: 'calendars_download_format',
  }],
  finders: [{ id: 'calendars', recognize: (text) => calendarIn(text) !== null, find: () => import('./finder.js') }],
  platforms: [
    { id: 'EventsCalendar', recognize: eventsCalendarOf, part: () => import('./platform.js').then((m) => ({ default: m.EventsCalendar })) },
    { id: 'Mobilizon', recognize: mobilizonOf, part: () => import('./platform.js').then((m) => ({ default: m.Mobilizon })) },
  ],
  settings,
  sections: ['calendars'],
  refine: () => import('./refine.js'),
  afterCheck: () => import('./dates.js'),
  queries,
  catalog,
};
