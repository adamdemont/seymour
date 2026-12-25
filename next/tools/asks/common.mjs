// Real questions for look-common.js, for tools/probe.mjs: { 'lookup-id': [{ field: 'value' }] }. before(s) adds rows the checks need. Public sites only.
const inList = (o) => (s) => ({ list: s.all('Lists')[0]?.ID, ...o });
export const TRY = {
  'feed-find': [{ url: 'https://apod.nasa.gov' }, { url: 'https://blog.cloudflare.com' }, { url: 'https://mastodon.social/@Mastodon' }, { url: 'https://bsky.app/profile/bsky.app' }, { url: 'https://github.com/jellyfin/jellyfin' }, { url: 'https://podcasts.apple.com/us/podcast/99-invisible/id394775318' }, { url: 'https://www.youtube.com/channel/UCLA_DiR1FfKNvjuUpBHmylQ' }, { url: 'https://www.loc.gov/rss/' }, { url: 'https://www.platformer.news' }],
  'page-save': [{ url: 'https://www.nasa.gov/missions/europa-clipper/' }, { url: 'https://en.wikipedia.org/wiki/To_Serve_Man_(The_Twilight_Zone)' }, { url: 'https://blog.cloudflare.com/welcome-to-birthday-week-2025/' }],
  'page-first': [{ url: 'https://www.weather.gov/safety/winter' }, { url: 'https://www.iana.org/domains/reserved' }],
  'calendar-link': [{ text: 'https://calendar.google.com/calendar/ical/en.usa%23holiday%40group.v.calendar.google.com/public/basic.ics' }],
  'know-public': [inList({ one: 'The Twilight Zone', kind: 'Anything' }), inList({ one: 'Rod Serling', kind: 'Anything' }), inList({ one: 'Piranesi', kind: 'Anything' })], 'know-book': inList({ one: 'Piranesi', kind: 'Book' }), 'know-town': inList({ one: 'Point Pleasant, West Virginia', kind: 'Town' }),
  'free-copy': [{ q: 'Frankenstein' }, { q: 'cordless drill' }], 'search-public': [{ q: 'Mothman' }, { q: 'Rod Serling' }],
};
/** A page to watch. */
export const before = (s) => { if (s.byKey('Watches', 'try-watch')) return; const src = s.save('Sources', { Name: 'Reserved names', SourceKind: 'Site', WebsiteURL: 'https://www.iana.org/domains/reserved' }, { key: 'try-watch-src' }); s.save('Watches', { Name: 'Reserved names', WatchType: 'Page change', EntityType: 'Sources', EntityKey: src.Key, TargetURL: 'https://www.iana.org/domains/reserved', CheckIntervalMinutes: 1440, IsActive: 1 }, { key: 'try-watch' }); };
