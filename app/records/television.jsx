// Television (Entertainment; Round 3, December 17, Adam’s notes; split from Watchlist): series you
// watch with your place in each (Watchlist’s list, on commons’ Works), new episodes, the people
// and networks behind them (Creators), and free TV.

import { t } from '@core/catalog.js';
import { RecordsScreen } from '../RecordsScreen.jsx';
import { useWords } from '../words.js';
import { Icon } from '../Icon.jsx';
import { WatchItems, WatchComing, watchSheet } from '../screens/Watchlist.jsx';

/** @typedef {import('../RecordsScreen.jsx').RecordModule} RecordModule */

/** Free help to know about (Round 3: "Seymour is for the people"): official sources only, each opening in a new tab. */
export const RESOURCES = [
  { name: 'FCC reception maps', url: 'https://www.fcc.gov/media/engineering/dtvmaps', about: 'Which free over-the-air channels an antenna gets at your address.' },
  { name: 'PBS', url: 'https://www.pbs.org/', about: 'Free shows and your local station’s live stream.' },
  { name: 'PBS Kids', url: 'https://pbskids.org/', about: 'Free shows and games for children.' },
  { name: 'Pluto TV', url: 'https://pluto.tv/', about: 'Free live channels, with ads.' },
  { name: 'Tubi', url: 'https://tubitv.com/', about: 'Free series and movies, with ads.' },
  { name: 'The Roku Channel', url: 'https://therokuchannel.roku.com/', about: 'Free shows and live channels, with ads.' },
  { name: 'TVmaze', url: 'https://www.tvmaze.com/', about: 'Schedules and episode lists, where Seymour gets them.' },
  { name: 'JustWatch', url: 'https://www.justwatch.com/', about: 'Where a series is streaming.' },
];

/** The free help list. */
function Resources() {
  return (
    <ul class="fr-resume__list fr-r3res">
      {RESOURCES.map((x) => (
        <li key={x.url} class="fr-resume__row">
          <a class="fr-r3res__name" href={x.url} target="_blank" rel="noopener noreferrer">{x.name}<Icon name="ext" /></a>
          <p class="fr-muted">{x.about}</p>
        </li>
      ))}
    </ul>
  );
}

/** @type {RecordModule} */
export const TELEVISION = {
  id: 'television', group: 'entertainment', icon: 'tv', picks: [],
  sub: (all) => { const n = all.shows.length; return n ? t('frame.television.sub', { n }) : t('frame.television.subEmpty'); },
  tabs: [
    {
      id: 'shows', table: 'Creators', query: 'watch.list', icon: 'tv', fields: [], title: () => '', noTable: true, noImport: true, view: (rows, _all, shownAs) => <WatchItems rows={rows} type='TV Series' view={shownAs} />, count: (rows) => rows.filter((r) => r.type === 'TV Series').length, always: true, addable: false, headAdd: { label: 'frame.television.addShow', open: () => { watchSheet.value = { add: 'TV Series' }; } }, headImport: { label: 'frame.records.import', open: () => { watchSheet.value = { import: true }; } }, tableView: true,
    },
    {
      id: 'coming', table: 'Creators', query: 'watch.list', icon: 'tv', fields: [], title: () => '', noTable: true, noImport: true, view: (rows) => <WatchComing rows={rows} type='TV Series' />, count: () => null, always: true, addable: false, headAdd: { label: 'frame.television.addShow', open: () => { watchSheet.value = { add: 'TV Series' }; } }, headImport: { label: 'frame.records.import', open: () => { watchSheet.value = { import: true }; } },
    },
    {
      id: 'people', table: 'Creators', query: 'television.people', icon: 'users',
      fields: [{ col: 'Name' }, { col: 'Role', words: true }, { col: 'KnownFor', hint: true }, { col: 'WebsiteURL', hint: true, loose: true }, { col: 'Notes', wide: true, table: false }],
      defaults: () => ({ Role: 'Actor' }),
      title: (r) => String(r.Name ?? ''),
      meta: (r) => [(r.Role ? t(`frame.television.o.Role.${r.Role}`) : null), (r.KnownFor ? t('frame.television.m.KnownFor', { v: r.KnownFor }) : null)],
      text: (r) => r.Notes,
      links: (r) => [r.WebsiteURL && { href: r.WebsiteURL, text: t('frame.television.open.WebsiteURL'), icon: 'link' }],
    },
    {
      id: 'networks', table: 'Creators', query: 'television.networks', icon: 'tv',
      fields: [{ col: 'Name' }, { col: 'Role', words: true }, { col: 'KnownFor', hint: true }, { col: 'WebsiteURL', hint: true, loose: true }, { col: 'Notes', wide: true, table: false }],
      defaults: () => ({ Role: 'Network' }),
      title: (r) => String(r.Name ?? ''),
      meta: (r) => [(r.Role ? t(`frame.television.o.Role.${r.Role}`) : null), (r.KnownFor ? t('frame.television.m.KnownFor', { v: r.KnownFor }) : null)],
      text: (r) => r.Notes,
      links: (r) => [r.WebsiteURL && { href: r.WebsiteURL, text: t('frame.television.open.WebsiteURL'), icon: 'link' }],
    },
    {
      id: 'help', table: 'Creators', query: 'television.people', icon: 'info', fields: [], title: () => '', noTable: true, noImport: true,
      view: () => <Resources />, count: () => RESOURCES.length, always: true, addable: false,
    },
  ],
};

export function TelevisionScreen() {
  useWords('television');
  return <RecordsScreen m={TELEVISION} />;
}
