// The Calendars section of Settings (4.1.1), with the Requirements' defaults.

// Time zone: the device's, or one of these (the zones most people live in, west to east).
export const ZONES = ['device', 'Pacific/Honolulu', 'America/Anchorage', 'America/Los_Angeles', 'America/Denver', 'America/Phoenix', 'America/Chicago',
  'America/New_York', 'America/Halifax', 'America/Sao_Paulo', 'Atlantic/Reykjavik', 'Europe/London', 'Europe/Paris', 'Europe/Berlin', 'Europe/Athens',
  'Africa/Johannesburg', 'Europe/Moscow', 'Asia/Dubai', 'Asia/Kolkata', 'Asia/Bangkok', 'Asia/Shanghai', 'Asia/Tokyo', 'Australia/Sydney', 'Pacific/Auckland', 'Etc/UTC'];

/** @type {import('../../core/settings.js').SettingDef[]} */
export default [
  { key: 'calendars_past', section: 'calendars', type: 'switch', fallback: false },
  { key: 'calendars_upto', section: 'calendars', type: 'choice', fallback: 'all', options: ['week', 'month', 'quarter', 'year', 'all'] },
  // The layout the Events list opens in: the agenda, by start time, or the table, newest added first.
  { key: 'calendars_sort', section: 'calendars', type: 'choice', fallback: 'agenda', options: ['agenda', 'table'] },
  { key: 'calendars_zone', section: 'calendars', type: 'choice', fallback: 'device', options: ZONES },
  { key: 'calendars_download_format', section: 'calendars', type: 'choice', fallback: 'ics', options: ['ics', 'docx', 'pdf', 'md', 'txt'] },
];
