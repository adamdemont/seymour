// Real questions for look-shows*.js, for tools/probe.mjs: { 'lookup-id': [{ field: 'value' }] }. before(s) can add rows the checks need. Made-up or public subjects only.
import { LOOKUPS } from '../../app/live/lookups.js';
const show = (s) => s.where('PodcastEpisodeDetails', (e) => /feeds\.|npr/.test(e.AudioURL ?? '') && (e.TranscriptURL || e.ChaptersURL))[0]?.ID ?? s.where('PodcastEpisodeDetails', (e) => e.TranscriptURL?.includes('podcastindex') || e.ChaptersURL)[0]?.ID;
const team = (s, name) => s.one('SportsTeams', { Name: name })?.ID; const who = (s, last) => s.one('People', { LastName: last })?.ID; const ICS = 'https://goduke.com/calendar.ashx/calendar.ics?path=mbball';
export const TRY = {
  'podcast-find': [{ text: 'planet money' }], 'podcast-link': [{ text: 'https://podcasts.apple.com/us/podcast/planet-money/id290783428' }, { text: 'https://feeds.simplecast.com/BqbsxVfO' }], 'podcast-topic': [{ topic: 'pi:History' }], 'podcast-person': [{ name: 'Roman Mars' }], 'episode-words': [(s) => ({ ep: show(s) })],
  'radio-find': [{ q: 'WNYC' }, { genre: 'Jazz' }], 'radio-near': [{}], 'radio-world': [{ by: 'l:is' }, { by: 'c:country:JP' }],
  'team-find': [{ find: 'Bills' }, { find: 'Arsenal' }, { find: 'New York Liberty' }], 'team-schedule': [(s) => ({ team: team(s, 'Duke Blue Devils'), text: ICS })], 'player-find': [{ name: 'Caitlin Clark' }], 'event-schedule': [{ url: ICS }],
  'tv-find': [{ new: 'Severance' }], 'tv-antenna': [{}],
  'tour-page': [(s) => ({ who: who(s, 'Birbiglia'), text: 'https://www.birbigs.com/' })], 'special-find': [{ new: 'Baby J' }], 'theaters-near': [{ miles: 25 }], 'play-story': [(s) => ({ night: s.one('Events', { Name: 'Our Town, the probe' })?.ID })],
};
export const before = (s) => {
  const follow = (kind, id, name, group) => { const q = LOOKUPS.find((x) => x.id === 'team-find'); const rows = q.show([{ kind, id, name, group }], s).items[0].rows; for (const r of typeof rows === 'function' ? rows(s) : rows) s.save(r.table, r.set); }; follow('nfl', 'BUF', 'Buffalo Bills', 'AFC East'); follow('soccer', 'en.1', 'Arsenal FC');
  const sp = s.save('Sports', { Name: 'Basketball, the probe' }); const t = s.save('SportsTeams', { Name: 'Duke Blue Devils', SportID: sp.ID, TeamKind: 'College', Status: 'Active', ScheduleURL: ICS }); s.save('FollowedTeams', { SportsTeamID: t.ID });
  const p = s.save('People', { FirstName: 'LeBron', LastName: 'James', PersonKind: 'Public figure', WikidataID: 'Q36159' }); s.save('AthleteDetails', { PersonID: p.ID, IsFollowing: 1 });
  for (const [a, b, Role] of [['Mike', 'Birbiglia', 'Comedian'], ['John', 'Mulaney', 'Comedian']]) { const c = s.save('People', { FirstName: a, LastName: b, PersonKind: 'Public figure' }); s.save('FollowedCreators', { CreatorPersonID: c.ID, Role, IsFollowing: 1 }); }
  const w = s.save('Works', { WorkType: 'TV Series', Name: 'Severance' }); s.save('PersonWorks', { WorkID: w.ID, Status: 'In progress' });
  const o = s.save('Works', { WorkType: 'Play', Name: 'Our Town' }); const m = s.save('Works', { WorkType: 'Musical', Name: 'Wicked' }); for (const x of [m, o]) { const r = s.save('TheaterProductions', { WorkID: x.ID, Status: 'Running', ProductionType: 'Community' }); if (x === o) s.save('Events', { EventType: 'Play', Name: 'Our Town, the probe', TheaterProductionID: r.ID, StartTime: Date.now() + 9e8 }); }
  s.save('Works', { WorkType: 'Podcast series', Name: 'Planet Money' }); const src = s.save('Sources', { Name: 'Podcasting 2.0', SourceKind: 'Show' }); s.save('Feeds', { Name: 'Podcasting 2.0', SourceID: src.ID, FeedType: 'Podcast', FeedFormat: 'RSS', FeedURL: 'https://feeds.podcastindex.org/pc20.xml', Status: 'Following' });
};
