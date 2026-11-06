// The Alerts module's words (English, US), for agencies' alerts and, through the Alert
// item type they share, status pages' incidents.

/** @type {Record<string, import('../../core/catalog.js').Entry>} */
export default {
  'feedType.Alerts': 'Alerts',
  'alerts.reason.cap': 'Weather or emergency alerts, in the Common Alerting Protocol',
  'alerts.reason.gdacs': 'GDACS’s disaster alerts',
  'alerts.reason.agency': 'Alerts from {site}',

  'alerts.module.name': 'Alerts',
  'alerts.module.about': 'Weather and emergency alerts from agencies’ feeds: severity, area and expiry, updates grouped as one alert, notices for severe ones, and expired ones put away.',

  'alerts.severity.Extreme': 'Extreme',
  'alerts.severity.Severe': 'Severe',
  'alerts.severity.Moderate': 'Moderate',
  'alerts.severity.Minor': 'Minor',
  'alerts.severity.Unknown': 'Severity unknown',
  'alerts.started': 'Started {when}',
  'alerts.expires': 'Expires {when}',
  'alerts.expired': 'Expired {when}',
  'alerts.notice': '{name}, for {area}',
  'alerts.noticeNoArea': '{name}',
  'alerts.noticeMore': { one: 'And {n} more severe alert', other: 'And {n} more severe alerts' },
  'alerts.open': 'Open',
  'alerts.openAll': 'See all',
  'alerts.incident.open': 'Open',
  'alerts.incident.resolved': 'Resolved {when}',
  'alerts.incident.affects': 'Affects {area}',

  'settings.section.alerts': 'Alerts',
  'settings.section.alerts.intro': 'How agencies’ weather and emergency alerts show, count and go once they’ve expired.',
  'settings.alerts_expired': 'Expired alerts',
  'settings.alerts_expired.help': 'They go to the Trash, where they wait as anything deleted does. Favorites and ones saved for later stay.',
  'settings.alerts_expired.day': 'Hide a day after they expire',
  'settings.alerts_expired.now': 'Hide as soon as they expire',
  'settings.alerts_expired.keep': 'Keep',
  'settings.alerts_band': 'Severity as a color band on the item',
  'settings.alerts_band.help': 'Extreme, severe, moderate or minor, along the edge of each alert in lists. The reader says it in words too.',
  'settings.alerts_notice_severe': 'Notice for Severe and Extreme alerts',
  'settings.alerts_notice_severe.help': 'A notice that stays until you dismiss it, when one arrives.',
  'settings.alerts_unread': 'Alerts in the unread count',
  'settings.alerts_unread.help': 'Open alerts only: one that has expired is marked read.',
  'settings.alerts_unread.open': 'Open alerts only',
  'settings.alerts_unread.all': 'All alerts',
  'settings.alerts_group': 'Group updates to the same alert',
  'settings.alerts_group.help': 'An update replaces the alert it updates, unread again, rather than arriving as one more.',
};
