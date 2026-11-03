// Seymour's words, English (US). Keys are dotted by screen or part; values are strings
// with {holes} or plural forms (core/catalog.js). Keep every sentence plain and short.

/** @type {Record<string, import('../../core/catalog.js').Entry>} */
export default {
  'app.name': 'Seymour',

  'rail.menu': 'Menu',
  'rail.dashboard': 'Dashboard',
  'rail.items': 'Items',
  'rail.feeds': 'Feeds',
  'rail.entertainment': 'Entertainment',
  'rail.organize': 'Organize',
  'rail.logs': 'Logs',
  'rail.logs.problems': { one: 'Logs, {n} problem needs attention', other: 'Logs, {n} problems need attention' },
  'rail.settings': 'Settings',
  'rail.trash': 'Trash',

  'items.title': 'Items',
  'items.unread': 'Unread',
  'items.all': 'All items',
  'items.today': 'Today',
  'items.favorites': 'Favorites',
  'items.saved': 'Saved',
  'items.halfFinished': 'Half finished',
  'items.uncategorized': 'Uncategorized',
  'items.offline': 'Offline',
  'items.types': 'Types',
  'items.checkNow': 'Check all feeds now',
  'items.column.title': 'Title',
  'items.column.feed': 'Feed',
  'items.column.date': 'Date',
  'items.column.favorite': 'Favorite',
  'items.unreadMark': 'Unread',
  'items.readMark': 'Read',

  'type.Article': 'Articles',
  'type.Post': 'Posts',
  'type.Discussion': 'Discussions',
  'type.Image': 'Images',
  'type.Book': 'Books',
  'type.Episode': 'Episodes',
  'type.Video': 'Videos',
  'type.Event': 'Events',
  'type.Alert': 'Alerts',
  'type.Release': 'Releases',
  'type.Paper': 'Papers',
  'type.Object': 'Objects',
  'type.Recipe': 'Recipes',
  'items.count': { one: '{n} item', other: '{n} items' },
  'items.add': 'Add',
  'items.empty.title': 'Nothing here yet',
  'items.empty.text': 'A feed is a site’s own list of what it publishes. Add one and its items arrive here, newest first, every one unread.',
  'items.empty.addFeed': 'Add a feed',
  'items.empty.addItem': 'Add an item',
  'items.empty.import': 'Import',
  'items.empty.note': 'Add a feed follows a site; Add an item saves one page.',


  'notice.undo': 'Undo',

};
