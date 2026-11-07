// 3.4 Music: the Music section of the Entertainment tab (docs/modules/3.4-music.md).
// Artists, albums and songs found by name or a pasted MusicBrainz address, with album
// covers from the Cover Art Archive; an artist followed for its new releases (3.0.5) is a
// Calendars feed with no file, read from MusicBrainz once a day. The search, the platform,
// a title's part and the test load the first time they're needed.

import { t } from '../../core/catalog.js';
import catalog from './catalog.js';
import settings from './settings.js';
import { artistOf, followOf } from './addresses.js';

/** @type {import('../../core/modules.js').Module} */
export default {
  id: '3.4',
  name: 'Music',
  label: () => t('music.module.name'),
  about: () => t('music.module.about'),
  reliesOn: ['3.0'],
  services: [],
  premium: false,
  feedTypes: [],
  itemTypes: [],
  titleSections: [{
    section: 'Music',
    slug: 'music',
    icon: 'type-music',
    label: () => t('music.section'),
    hint: () => t('music.hint'),
    lists: {
      want: () => t('music.list.want'),
      doing: () => t('music.list.doing'),
      paused: () => t('music.list.paused'),
      done: () => t('music.list.done'),
      dropped: () => t('music.list.dropped'),
    },
    sources: [{ id: 'MusicBrainz', label: () => t('music.source.musicBrainz'), service: 'musicBrainz', run: () => import('./search.js'), follow: followOf }],
    titlePart: () => import('./Music.jsx'),
  }],
  platforms: [{ id: 'MusicBrainz', recognize: artistOf, fileless: true, part: () => import('./platform.js') }],
  connections: [
    { id: 'musicBrainz', name: () => t('music.connection.musicBrainz'), about: () => t('music.connection.musicBrainz.about'), paused: () => t('music.connection.paused'), setting: 'music_musicbrainz', test: () => import('./connection-test.js').then((m) => ({ default: m.TEST })) },
  ],
  settings,
  catalog,
};
