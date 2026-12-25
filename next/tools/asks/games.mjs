// Real questions for look-games*.js, for tools/probe.mjs: { 'lookup-id': [{ field: 'value' }] }. before(s) can add rows the checks need. Made-up or public subjects only.
import { addTo, asDay, clock } from '../../app/core/dates.js';
const id = (s, name, type) => s.where('Works', { Name: name, WorkType: type }).at(-1).ID; const film = (n) => (s) => ({ w: id(s, n, 'Movie') }); const who = (s, last) => s.where('People', { LastName: last, PersonKind: 'Public figure' }).at(-1).ID;
export const TRY = {
  'steam-library': [{ steam: 'https://steamcommunity.com/profiles/76561197960435530' }], 'steam-goals': [{ steam: 'https://steamcommunity.com/profiles/76561197960435530' }],
  'show-calendar': [{ cal: 'https://events.cornell.edu/calendar.ics' }],
  'people-all-films': [(s) => ({ p: who(s, 'Weaver') })], 'film-places': [film('Groundhog Day'), film('Alien')],
  'album-credits': [(s) => ({ show: 'Who wrote and played', 'who-w': id(s, 'Rumours', 'Album') })], 'album-links': [(s) => ({ show: 'What to hear next', w: id(s, 'Rumours', 'Album') })],
  'book-free': [{ q: 'Frankenstein' }, { q: 'The Left Hand of Darkness' }], 'book-listen': [{ q: 'Frankenstein' }, { q: 'The Time Machine' }],
  'book-editions': [(s) => ({ show: 'Which edition', 'editions-w': id(s, 'The Brothers Karamazov', 'Book') })], 'book-isbns': [{ list: '9780441478125\n0-14-044913-4\n9780306406157' }],
  'material-facts': [{ ing: 'toluene' }, { ing: 'ethanol' }], 'photo-tides': [(s) => ({ shoot: s.one('PhotoShoots', { Name: 'Pier at dawn' }).ID, spot: s.one('SavedPlaces', { Name: 'Ocean City pier' }).ID, date: addTo(asDay(clock.now()), 9, 'day') })],
};
/** Asked for by name only: does one part of a LibriVox book stream through the relay as sound, and can the player jump in it? */
if (/book-listen/.test(process.env.ONLY ?? '')) { const { default: worker } = await import('../../../relay/src/index.js'); for (const range of [null, 'bytes=1000-1999']) { const r = await worker.fetch(new Request(`https://seymourfeeds.com/api/fetch?url=${encodeURIComponent('https://www.archive.org/download/time_machine_0805_librivox/timemachinewells_01_ae_64kb.mp3')}`, { headers: { 'sec-fetch-site': 'same-origin', 'sec-fetch-dest': 'audio', ...(range ? { range } : {}) } }), { ASSETS: { fetch: async () => new Response('', { status: 404 }) } }, { waitUntil() {} }); const n = (await r.arrayBuffer()).byteLength; console.log(`sound ${r.status} ${r.headers.get('content-type')} ${r.headers.get('content-range') ?? ''} ${n} bytes`); } }
export const before = (s) => {
  const work = (Name, WorkType, ReleaseDate, Status = 'Want to', by = null, role = 'Author') => { const w = s.save('Works', { Name, WorkType, ReleaseDate }); if (Status) s.save('PersonWorks', { WorkID: w.ID, PersonID: s.me()?.ID ?? null, Status }); if (by) s.save('WorkCredits', { WorkID: w.ID, CreditRole: role, CreditedAs: by }); return w; };
  const person = (FirstName, LastName, Role) => { const p = s.save('People', { FirstName, LastName, PersonKind: 'Public figure' }); s.save('FollowedCreators', { CreatorPersonID: p.ID, Role, IsFollowing: 1, TellAboutNewWork: 1 }); };
  work('Hades', 'Video game', null); work('Outer Wilds', 'Video game', '2019'); work('Alien', 'Movie', '1979', 'Want to'); work('Groundhog Day', 'Movie', '1993', 'Completed'); work('Rumours', 'Album', '1977', 'Completed', 'Fleetwood Mac', 'Primary artist'); work('The Left Hand of Darkness', 'Book', null, 'Want to', 'Ursula K. Le Guin'); work('The Brothers Karamazov', 'Book', null, 'Want to', 'Fyodor Dostoyevsky');
  work('Shrek 5', 'Movie', null); const g = work('Portal', 'Video game', '2007', null); s.save('PersonWorks', { WorkID: g.ID, PersonID: s.me()?.ID ?? null, Status: 'Completed', ImportedMinutes: 600 }); s.save('ExternalIDs', { EntityType: 'Works', EntityKey: g.Key, Scheme: 'Steam', Value: '400' });
  person('Sigourney', 'Weaver', 'Actor'); person('Stephen', 'King', 'Author'); person('Dolly', 'Parton', 'Musician');
  s.save('SavedPlaces', { Name: 'Ocean City pier', PlaceType: 'Wish', Latitude: 39.274, Longitude: -74.566 }); s.save('PhotoShoots', { Name: 'Pier at dawn', ShootDate: addTo(asDay(clock.now()), 9, 'day'), TideWanted: 'Low' });
};
