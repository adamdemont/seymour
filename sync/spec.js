// @ts-nocheck: Phase 1 code, proven by its tests; typed as it is touched.
// What syncs, table by table (docs/sync.md, "What a change says").
//
// Every synced row has a key that is the same on every device. A row is created by a
// "put", changed by "sets", and deleted at most once, for good. Its columns are of two
// kinds:
//
//   fixed   written when the row is created and changed only by a newer put: a feed that
//           changes an item it already sent (an event moved, an alert updated, an
//           incident resolved) is sent again as a put
//   groups  named sets of columns that change together. Each group keeps the newest
//           deliberate change; until there is one, it shows the value the row was
//           created with. Grouping keeps related columns from mixing: an item's category
//           and who filed it always come from the same change.
//
// Links to other synced rows travel as keys and are stored as this device's IDs:
//
//   refs     column -> table it links to. A link to a row that was deleted reads as
//            empty; a link to a row this device hasn't received yet fills in when it
//            arrives.
//   parents  links the row can't exist without (when they're set). An item whose feed
//            is deleted for good goes with it on every device; one that arrives before
//            its feed waits for it.
//   toggle   rows that come and go (an item's tag, its place in Up Next): created once,
//            then switched on and off by the "present" group, since deletes are final.
//   parts    other tables holding more of the same row (an item's text), joined by ID.
//   coalesce groups that change often (a podcast's playback position). A newer change to
//            one replaces an older change to it that hasn't been uploaded yet, so a
//            device sends one position per sync, not one every few seconds.
//
// Device-only columns (Feeds.LastFetchedAt...) and columns each device works out for
// itself (Items.ItemType, Items.FeedTrashed) are simply not listed, so sync never reads
// or writes them.
//
// Deleting moves a row to the Trash: a set to its "trash" group, which restoring undoes.
// Only deleting from the Trash, or emptying it, sends a delete.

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
    groups: {
      name: g('Name'), description: g('Description'), color: g('Color'), position: g('Position'), parent: g('ParentID'),
      trash: g('TrashedAt', 'TrashedWith'),
    },
    refs: { ParentID: 'Categories' },
  },
  Tags: {
    key: 'Key',
    fixed: ['IsDefault', 'CreatedAt'],
    groups: { name: g('Name'), description: g('Description'), color: g('Color'), position: g('Position'), trash: g('TrashedAt') },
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
      checks: g('CheckEveryMinutes', 'SendNotices'),
      playback: g('PlaybackOptions'),
      history: g('OlderItemsFetchedAt'),
      revive: g('ForgiveDeletesBefore'), // resubscribing with deleted items restored (db/keys.js, itemKeyToFetch)
      trash: g('TrashedAt', 'TrashedWith'),
    },
    refs: { CategoryID: 'Categories' },
  },
  Items: {
    key: 'Key',
    fixed: ['FeedID', 'ContentType', 'PublishedAt', 'StartTime', 'EndTime', 'IsAllDay', 'IsPrerelease', 'Severity', 'VideoKind',
      'IsSensitive', 'ThreadExternalID', 'StoryHash', 'TrackersRemoved', 'CreatedAt',
      'ItemBodies.ExternalID', 'ItemBodies.ItemURL', 'ItemBodies.Summary', 'ItemBodies.Content', 'ItemBodies.ImageURL',
      'ItemBodies.Media', 'ItemBodies.MediaURL', 'ItemBodies.MediaType', 'ItemBodies.MediaBytes', 'ItemBodies.ChaptersURL',
      'ItemBodies.TranscriptURL', 'ItemBodies.Version', 'ItemBodies.LocationText', 'ItemBodies.EventTimeZone',
      'ItemBodies.Recurrence', 'ItemBodies.AreaText', 'ItemBodies.RepostOf', 'ItemBodies.ParentExternalID',
      'ItemBodies.CommentsURL', 'ItemBodies.Details'],
    groups: {
      title: g('Name', 'AuthorName'), // from the feed; editable on items added by hand
      type: g('TypeOverride'), // a type you gave it; the usual one is worked out on each device
      filing: g('CategoryID', 'FiledBy'),
      read: g('ReadAt'),
      favorite: g('FavoritedAt'),
      saved: g('SavedAt'),
      playback: g('PlaybackPosition'),
      mark: g('Mark'),
      duration: g('DurationSeconds'),
      fullText: g('ItemBodies.FullContent', 'WordCount'),
      transcript: g('ItemBodies.Transcript'),
      notes: g('ItemBodies.Notes'),
      trash: g('TrashedAt', 'TrashedWith'),
    },
    refs: { FeedID: 'Feeds', CategoryID: 'Categories' },
    parents: ['FeedID'],
    parts: { ItemBodies: 'ItemID' },
    coalesce: ['playback'], // changes every few seconds while playing: only the newest unsent one goes
  },
  ItemTags: {
    key: 'Key', // "<item key> <tag key>"
    linkKey: ['ItemID', 'TagID'],
    fixed: ['CreatedAt'],
    groups: {},
    refs: { ItemID: 'Items', TagID: 'Tags' },
    parents: ['ItemID', 'TagID'],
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
    key: 'Key', // "<item key>"
    linkKey: ['ItemID'],
    fixed: ['CreatedAt'],
    groups: { position: g('Position') },
    refs: { ItemID: 'Items' },
    parents: ['ItemID'],
    toggle: true,
  },
  Titles: {
    key: 'Key',
    fixed: ['Section', 'TitleKind', 'Source', 'SourceID', 'CreatedAt'],
    groups: {
      about: g('Name', 'Creator', 'ReleaseDate', 'Description', 'ImageURL', 'ExternalIDs', 'Details', 'RefreshedAt'),
      status: g('Status', 'StatusAt', 'StartedAt', 'FinishedAt', 'TimesFinished'),
      progress: g('Progress'),
      rating: g('Rating'),
      favorite: g('FavoritedAt'),
      filing: g('CategoryID'),
      notes: g('Notes'),
      follow: g('FeedID'),
      trash: g('TrashedAt', 'TrashedWith'),
    },
    refs: { CategoryID: 'Categories', FeedID: 'Feeds' },
  },
  TitleTags: {
    key: 'Key', // "<title key> <tag key>"
    linkKey: ['TitleID', 'TagID'],
    fixed: ['CreatedAt'],
    groups: {},
    refs: { TitleID: 'Titles', TagID: 'Tags' },
    parents: ['TitleID', 'TagID'],
    toggle: true,
  },
  Rules: {
    key: 'Key',
    fixed: ['CreatedAt'],
    groups: {
      name: g('Name'), position: g('Position'), enabled: g('IsEnabled'), logic: g('MatchAll', 'Conditions', 'Actions'),
      trash: g('TrashedAt'),
    },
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
export const ORDER = ['Settings', 'Categories', 'Tags', 'Feeds', 'Items', 'ItemTags', 'FeedTags', 'UpNext', 'Titles',
  'TitleTags', 'Rules', 'SavedSearches', 'CustomThemes', 'DashboardWidgets'];

// Every column a change for this table may carry, and the group each belongs to.
/** @param {string} table @param {Record<string, any>} [specs] */
export function columnsOf(table, specs = SPEC) {
  const spec = specs[table];
  const out = new Map();
  for (const c of spec.fixed) out.set(c, null);
  for (const [group, cols] of Object.entries(spec.groups)) for (const c of cols) out.set(c, group);
  if (spec.toggle) out.set('present', 'present');
  return out;
}

// Which synced tables link to this one, and by which column, for deletes and arrivals.
/** @param {string} table @param {Record<string, any>} [specs] */
export function linksTo(table, specs = SPEC) {
  const out = [];
  for (const [t, spec] of Object.entries(specs)) {
    for (const [col, target] of Object.entries(spec.refs ?? {})) {
      if (target === table) out.push({ table: t, column: col, parent: (spec.parents ?? []).includes(col) });
    }
  }
  return out;
}
