// What syncs, table by table (docs/sync.md, "What a change says").
//
// Every synced row has a key that is the same on every device. A row is created once (a
// "put"), changed only by "sets", and deleted at most once, for good. Its columns are of
// two kinds:
//
//   fixed   written when the row is created and never changed by sync
//   groups  named sets of columns that change together. Each group keeps the newest
//           deliberate change; until there is one, it shows the value the row was
//           created with. Grouping keeps related columns from mixing: a post's category
//           and who filed it always come from the same change.
//
// Links to other synced rows travel as keys and are stored as this device's IDs:
//
//   refs     column -> table it links to. A link to a row that was deleted reads as
//            empty; a link to a row this device hasn't received yet fills in when it
//            arrives.
//   parents  links the row can't exist without (when they're set). A post whose feed
//            is deleted goes with it on every device; one that arrives before its feed
//            waits for it.
//   toggle   rows that come and go (a post's tag, its place in Up Next): created once,
//            then switched on and off by the "present" group, since deletes are final.
//   parts    other tables holding more of the same row (a post's text), joined by ID.
//   follows  column -> link: while the link is set, the column follows the linked row
//            (worked out by the database on each device) and values in changes are
//            ignored. A post's type follows its feed; a post added by hand keeps its own.
//   coalesce groups that change often (a podcast's playback position). A newer change to
//            one replaces an older change to it that hasn't been uploaded yet, so a
//            device sends one position per sync, not one every few seconds.
//
// Device-only columns (Feeds.LastFetchedAt...) are simply not listed, so sync never
// reads or writes them.

const g = (...columns) => columns;

export const SPEC = {
  Settings: {
    key: 'SettingKey',
    fixed: ['CreatedAt'],
    groups: { value: g('SettingValue') }, // never deleted: resetting writes JSON null
  },
  Categories: {
    key: 'Key',
    fixed: ['CategoryLevel', 'IsDefault', 'CreatedAt'],
    groups: { name: g('Name'), description: g('Description'), color: g('Color'), position: g('Position'), parent: g('ParentID') },
    refs: { ParentID: 'Categories' },
  },
  Tags: {
    key: 'Key',
    fixed: ['IsDefault', 'CreatedAt'],
    groups: { name: g('Name'), description: g('Description'), color: g('Color'), position: g('Position') },
  },
  Feeds: {
    key: 'Key',
    fixed: ['CreatedAt'],
    groups: {
      name: g('Name'),
      type: g('FeedType', 'TypeSource', 'TypeReason'),
      address: g('FeedURL', 'PreviousFeedURLs'),
      source: g('FeedFormat', 'Platform', 'PlatformID'),
      about: g('Description', 'WebsiteURL', 'ImageURL'),
      filing: g('CategoryID'),
      status: g('Status'),
      favorite: g('IsFavorite'),
      notes: g('Notes'),
      fullText: g('FullText'),
      history: g('OlderPostsFetchedAt'),
    },
    refs: { CategoryID: 'Categories' },
  },
  Posts: {
    key: 'Key',
    fixed: ['FeedID', 'PublishedAt', 'StartTime', 'EndTime', 'IsAllDay', 'IsPrerelease', 'ThreadExternalID', 'StoryHash',
      'TrackersRemoved', 'CreatedAt',
      'PostBodies.ExternalID', 'PostBodies.PostURL', 'PostBodies.Summary', 'PostBodies.Content', 'PostBodies.ImageURL',
      'PostBodies.MediaURL', 'PostBodies.MediaType', 'PostBodies.MediaBytes', 'PostBodies.ChaptersURL', 'PostBodies.Version',
      'PostBodies.LocationText', 'PostBodies.EventTimeZone', 'PostBodies.Recurrence', 'PostBodies.ParentExternalID',
      'PostBodies.CommentsURL'],
    groups: {
      title: g('Name', 'AuthorName'), // fixed in practice for feed posts; editable on posts added by hand
      type: g('PostType'), // set only on posts added by hand; a feed's posts follow the feed
      filing: g('CategoryID', 'FiledBy'),
      read: g('ReadAt'),
      favorite: g('FavoritedAt'),
      saved: g('SavedAt'),
      playback: g('PlaybackPosition'),
      mark: g('Mark'),
      duration: g('DurationSeconds'),
      fullText: g('PostBodies.FullContent', 'WordCount'),
      notes: g('PostBodies.Notes'),
    },
    refs: { FeedID: 'Feeds', CategoryID: 'Categories' },
    parents: ['FeedID'],
    parts: { PostBodies: 'PostID' },
    follows: { PostType: 'FeedID' },
    coalesce: ['playback'], // changes every few seconds while playing: only the newest unsent one goes
  },
  PostTags: {
    key: 'Key', // "<post key> <tag key>"
    linkKey: ['PostID', 'TagID'],
    fixed: ['CreatedAt'],
    groups: {},
    refs: { PostID: 'Posts', TagID: 'Tags' },
    parents: ['PostID', 'TagID'],
    toggle: true,
  },
  FeedTags: {
    key: 'Key', // "<feed key> <tag key>"
    linkKey: ['FeedID', 'TagID'],
    fixed: ['CreatedAt'],
    groups: {},
    refs: { FeedID: 'Feeds', TagID: 'Tags' },
    parents: ['FeedID', 'TagID'],
    toggle: true,
  },
  UpNext: {
    key: 'Key', // "<post key>"
    linkKey: ['PostID'],
    fixed: ['CreatedAt'],
    groups: { position: g('Position') },
    refs: { PostID: 'Posts' },
    parents: ['PostID'],
    toggle: true,
  },
  Rules: {
    key: 'Key',
    fixed: ['CreatedAt'],
    groups: { name: g('Name'), position: g('Position'), enabled: g('IsEnabled'), logic: g('MatchAll', 'Conditions', 'Actions') },
  },
  SavedSearches: {
    key: 'Key',
    fixed: ['CreatedAt'],
    groups: { name: g('Name'), filters: g('Filters'), position: g('Position') },
  },
  CustomThemes: {
    key: 'Key',
    fixed: ['CreatedAt'],
    groups: { name: g('Name'), colors: g('BaseTheme', 'Colors') },
  },
  DashboardWidgets: {
    key: 'Key',
    fixed: ['WidgetType', 'CreatedAt'],
    groups: { name: g('Name'), definition: g('Definition'), position: g('Position'), visible: g('IsVisible') },
  },
};

// The order rows are created in when a snapshot or fresh device has many at once, so
// parents come before the rows that need them.
export const ORDER = ['Settings', 'Categories', 'Tags', 'Feeds', 'Posts', 'PostTags', 'FeedTags', 'UpNext', 'Rules',
  'SavedSearches', 'CustomThemes', 'DashboardWidgets'];

// Every column a change for this table may carry, and the group each belongs to.
export function columnsOf(table) {
  const spec = SPEC[table];
  const out = new Map();
  for (const c of spec.fixed) out.set(c, null);
  for (const [group, cols] of Object.entries(spec.groups)) for (const c of cols) out.set(c, group);
  if (spec.toggle) out.set('present', 'present');
  return out;
}

// Which synced tables link to this one, and by which column, for deletes and arrivals.
export function linksTo(table) {
  const out = [];
  for (const [t, spec] of Object.entries(SPEC)) {
    for (const [col, target] of Object.entries(spec.refs ?? {})) {
      if (target === table) out.push({ table: t, column: col, parent: (spec.parents ?? []).includes(col) });
    }
  }
  return out;
}
