// Knowledge (Education; Round 3, December 17, Adam’s notes): the free knowledge around you:
// museums and other places to visit (Attractions, shared with Local’s Attractions), library cards
// (last four only) and loans, public datasets, and a link to Courses’ textbooks.

import { t } from '@core/catalog.js';
import { RecordsScreen, day } from '../RecordsScreen.jsx';
import { useWords } from '../words.js';
import { Icon } from '../Icon.jsx';
import { today } from '@db/v2/records.js';

/** @typedef {import('../RecordsScreen.jsx').RecordModule} RecordModule */

/** Free help to know about (Round 3: "Seymour is for the people"): official sources only, each opening in a new tab. */
export const RESOURCES = [
  { name: 'Museums for All', url: 'https://museums4all.org/', about: 'Free or $3 museum admission for anyone with an EBT (SNAP) card, at over 1,300 museums.' },
  { name: 'Smithsonian', url: 'https://www.si.edu/', about: 'Free museums and the National Zoo in Washington, DC, and millions of free images and records online.' },
  { name: 'Blue Star Museums', url: 'https://www.arts.gov/initiatives/blue-star-museums', about: 'Free museum admission for military families every summer.' },
  { name: 'Find a library (WorldCat)', url: 'https://search.worldcat.org/libraries', about: 'Libraries near you, and which ones have a book.' },
  { name: 'Libby', url: 'https://libbyapp.com/', about: 'Free e-books, audiobooks and magazines with your library card.' },
  { name: 'Kanopy', url: 'https://www.kanopy.com/', about: 'Free films and courses with your library card.' },
  { name: 'Hoopla', url: 'https://www.hoopladigital.com/', about: 'Free movies, TV, music, comics and books with your library card.' },
  { name: 'Project Gutenberg', url: 'https://www.gutenberg.org/', about: 'Over 70,000 free e-books whose US copyright has ended.' },
  { name: 'Internet Archive', url: 'https://archive.org/', about: 'Free books, films, music and saved websites.' },
  { name: 'Digital Public Library of America', url: 'https://dp.la/', about: 'Free photos, maps, books and records from America’s libraries, archives and museums.' },
  { name: 'Library of Congress', url: 'https://www.loc.gov/', about: 'The national library: free digitized collections and research guides.' },
  { name: 'Data.gov', url: 'https://catalog.data.gov/', about: 'Hundreds of thousands of free US government datasets.' },
  { name: 'Census data', url: 'https://data.census.gov/', about: 'Population, income, housing and more, down to your neighborhood.' },
  { name: 'Our World in Data', url: 'https://ourworldindata.org/', about: 'Free charts and data on the world’s largest problems, open to reuse.' },
  { name: 'OpenStax', url: 'https://openstax.org/', about: 'Free, peer-reviewed college textbooks from Rice University.' },
  { name: 'Open Textbook Library', url: 'https://open.umn.edu/opentextbooks/', about: 'Free, openly licensed textbooks, reviewed by faculty.' },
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
export const KNOWLEDGE = {
  id: 'knowledge', group: 'education', icon: 'library', picks: ['r3.libraryCardsNames'],
  sub: (all) => { const n = all.museums.length + all.cards.length + all.datasets.length; return n ? t('frame.knowledge.sub', { n }) : t('frame.knowledge.subEmpty'); },
  tabs: [
    {
      id: 'museums', table: 'Attractions', query: 'knowledge.museums', icon: 'institution',
      fields: [{ col: 'Name', hint: true }, { col: 'AttractionType', words: true, options: ['Museum', 'Art Museum', 'History Museum', 'Science Center', 'Natural History Museum', 'Children’s Museum', 'Historic Site', 'Zoo or Aquarium', 'Botanical Garden', 'Planetarium'] }, { col: 'PlaceName', hint: true }, { col: 'Address', wide: true }, { col: 'Cost', words: true }, { col: 'FreeDays', hint: true }, { col: 'Status', words: true }, { col: 'VisitedDate' }, { col: 'WebsiteURL', loose: true }, { col: 'Phone' }, { col: 'Notes', hint: true, wide: true, table: false }],
      defaults: () => ({ AttractionType: 'Museum', Status: 'Want to go' }),
      title: (r) => String(r.Name ?? ''),
      badges: (r) => [r.Status && { text: t(`frame.knowledge.o.Status.${r.Status}`), tone: (/** @type {Record<string, any>} */ ({ 'Want to go': 'going', 'Been': null, 'Favorite': 'ok' }))[r.Status] }],
      meta: (r) => [(r.AttractionType ? t(`frame.knowledge.o.AttractionType.${r.AttractionType}`) : null), r.PlaceName, (r.Cost ? t(`frame.knowledge.o.Cost.${r.Cost}`) : null), r.FreeDays, (r.VisitedDate ? t('frame.knowledge.m.VisitedDate', { v: day(r.VisitedDate) }) : null)],
      text: (r) => r.Notes,
      links: (r) => [r.WebsiteURL && { href: r.WebsiteURL, text: t('frame.knowledge.open.WebsiteURL'), icon: 'link' }],
      chips: [{ id: 'all', test: (r) => true }, { id: 'want', test: (r) => r.Status === 'Want to go' }, { id: 'been', test: (r) => r.Status === 'Been' || r.Status === 'Favorite' }],
      actions: [{
        id: 'been', icon: 'done', label: 'frame.knowledge.act.been', when: (r) => r.Status === 'Want to go',
        run: (r) => [{ o: 'set', t: 'Attractions', k: r.key, v: { Status: 'Been', VisitedDate: today() } }],
        said: (r) => t('frame.knowledge.act.beenSaid', { name: String(r.Name ?? '') }),
        undo: (r) => [{ o: 'set', t: 'Attractions', k: r.key, v: { Status: r.Status, VisitedDate: r.VisitedDate } }],
      }],
    },
    {
      id: 'cards', table: 'LibraryCards', query: 'knowledge.cards', icon: 'library',
      fields: [{ col: 'Name', as: 'LibraryCardsName', hint: true }, { col: 'CardLastFour', hint: true }, { col: 'PlaceName', as: 'LibraryCardsPlaceName' }, { col: 'ExpiresDate' }, { col: 'Lends', hint: true, wide: true, table: false }, { col: 'WebsiteURL', loose: true }, { col: 'CatalogURL', hint: true, loose: true }, { col: 'Notes', as: 'LibraryCardsNotes', wide: true, table: false }],
      title: (r) => String(r.Name ?? ''),
      meta: (r) => [(r.CardLastFour ? `…${r.CardLastFour}` : null), r.PlaceName, (r.ExpiresDate ? t('frame.knowledge.m.ExpiresDate', { v: day(r.ExpiresDate) }) : null)],
      text: (r) => r.Lends,
      links: (r) => [r.WebsiteURL && { href: r.WebsiteURL, text: t('frame.knowledge.open.WebsiteURL'), icon: 'link' }, r.CatalogURL && { href: r.CatalogURL, text: t('frame.knowledge.open.CatalogURL'), icon: 'link' }],
    },
    {
      id: 'loans', table: 'LibraryLoans', query: 'knowledge.loans', icon: 'book-open',
      fields: [{ col: 'Title' }, { col: 'LibraryCardID', hint: true, pick: 'r3.libraryCardsNames' }, { col: 'Format', words: true }, { col: 'Status', words: true }, { col: 'BorrowedDate' }, { col: 'DueDate' }, { col: 'ReturnedDate' }, { col: 'Renewals' }, { col: 'Notes', as: 'LibraryLoansNotes', wide: true, table: false }],
      defaults: () => ({ Format: 'Book', Status: 'Checked Out' }),
      title: (r) => String(r.Title ?? ''),
      badges: (r) => [r.Status && { text: t(`frame.knowledge.o.Status.${r.Status}`), tone: (/** @type {Record<string, any>} */ ({ 'On Hold': null, 'Ready for Pickup': 'warn', 'Checked Out': 'going', 'Returned': null }))[r.Status] }],
      meta: (r) => [r.LibraryCardName, (r.Format ? t(`frame.knowledge.o.Format.${r.Format}`) : null), (r.DueDate ? t('frame.knowledge.m.DueDate', { v: day(r.DueDate) }) : null), (r.Renewals ? t('frame.knowledge.m.Renewals', { v: r.Renewals }) : null)],
      text: (r) => r.Notes,
      chips: [{ id: 'out', test: (r) => r.Status === 'Checked Out' || r.Status === 'Ready for Pickup' || r.Status === 'On Hold' }, { id: 'all', test: (r) => true }],
      actions: [{
        id: 'returned', icon: 'undo', label: 'frame.knowledge.act.returned', when: (r) => r.Status === 'Checked Out',
        run: (r) => [{ o: 'set', t: 'LibraryLoans', k: r.key, v: { Status: 'Returned' } }],
        said: (r) => t('frame.knowledge.act.returnedSaid', { name: String(r.Title ?? '') }),
        undo: (r) => [{ o: 'set', t: 'LibraryLoans', k: r.key, v: { Status: r.Status } }],
      }],
    },
    {
      id: 'datasets', table: 'Datasets', query: 'knowledge.datasets', icon: 'database',
      fields: [{ col: 'Name', as: 'DatasetsName', hint: true }, { col: 'PublisherName', hint: true }, { col: 'Topic', words: true }, { col: 'Format', words: true }, { col: 'UpdateFrequency', words: true }, { col: 'License', hint: true }, { col: 'DataURL', loose: true }, { col: 'LastCheckedDate' }, { col: 'Notes', as: 'DatasetsNotes', wide: true, table: false }],
      defaults: () => ({ Topic: 'Population' }),
      title: (r) => String(r.Name ?? ''),
      meta: (r) => [r.PublisherName, (r.Topic ? t(`frame.knowledge.o.Topic.${r.Topic}`) : null), (r.Format ? t(`frame.knowledge.o.Format.${r.Format}`) : null), (r.UpdateFrequency ? t('frame.knowledge.m.UpdateFrequency', { v: t(`frame.knowledge.o.UpdateFrequency.${r.UpdateFrequency}`) }) : null), r.License, (r.LastCheckedDate ? t('frame.knowledge.m.LastCheckedDate', { v: day(r.LastCheckedDate) }) : null)],
      text: (r) => r.Notes,
      links: (r) => [r.DataURL && { href: r.DataURL, text: t('frame.knowledge.open.DataURL'), icon: 'link' }],
      actions: [{
        id: 'looked', icon: 'done', label: 'frame.knowledge.act.looked', when: (r) => r.LastCheckedDate !== today(),
        run: (r) => [{ o: 'set', t: 'Datasets', k: r.key, v: { LastCheckedDate: today() } }],
        said: (r) => t('frame.knowledge.act.lookedSaid', { name: String(r.Name ?? '') }),
        undo: (r) => [{ o: 'set', t: 'Datasets', k: r.key, v: { LastCheckedDate: r.LastCheckedDate } }],
      }],
    },
    {
      id: 'help', table: 'Attractions', query: 'knowledge.museums', icon: 'info', fields: [], title: () => '', noTable: true, noImport: true,
      view: () => <Resources />, count: () => RESOURCES.length, always: true, addable: false,
    },
  ],
  links: [{ id: 'textbooks', to: '/courses/textbooks' }],
};

export function KnowledgeScreen() {
  useWords('knowledge');
  return <RecordsScreen m={KNOWLEDGE} />;
}
