// The Status pages module's words (English, US). An incident's own words in the reader are
// the Alert item type's, in the Alerts module's catalog.

/** @type {Record<string, import('../../core/catalog.js').Entry>} */
export default {
  'feedType.Status': 'Status page',
  'status.reason.page': '{site}’s status page',
  'status.reason.states': { one: 'An incident’s updates in {n} of {total} items', other: 'Incidents’ updates in {n} of {total} items' },

  'status.module.name': 'Status pages',
  'status.module.about': 'Services’ status pages: each incident as one item, open or resolved, updated as its page adds to it.',
  'status.notice': 'New incident: {name}',
  'status.open': 'Open',

  'settings.section.status': 'Status pages',
  'settings.section.status.intro': 'How services’ incidents show, update and go once they’re resolved.',
  'settings.status_open_first': 'Open incidents first',
  'settings.status_open_first.help': 'In the Alerts list, what hasn’t ended yet comes before the rest. Agencies’ open alerts come first too.',
  'settings.status_resolved': 'Resolved incidents',
  'settings.status_resolved.help': 'How long a resolved incident stays before it goes to the Trash. Favorites and ones saved for later stay.',
  'settings.status_resolved.now': 'Hide at once',
  'settings.status_resolved.day': 'Show for a day',
  'settings.status_resolved.week': 'Show for 7 days',
  'settings.status_resolved.keep': 'Keep',
  'settings.status_updates': 'Updates to one incident',
  'settings.status_updates.help': 'Grouped: an incident is one item, unread again when its page adds an update.',
  'settings.status_updates.grouped': 'Grouped as one item',
  'settings.status_updates.each': 'Each update its own item',
  'settings.status_notice': 'Notice for new incidents',
  'settings.status_notice.help': 'A notice that stays until you dismiss it, when a status page reports a new one.',
  'settings.status_maintenance': 'Scheduled maintenance',
  'settings.status_maintenance.help': 'Planned work a status page announces ahead.',
  'settings.status_maintenance.show': 'Show',
  'settings.status_maintenance.hide': 'Hide',
};
