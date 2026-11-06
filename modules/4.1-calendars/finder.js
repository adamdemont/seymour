// A calendar from Add's box (4.1.2): a webcal:// address, or a Meetup group's page, turned
// into the calendar file to follow (addresses.js). Nothing to look up.

import { calendarIn } from './addresses.js';

/** @returns {Promise<import('../../core/modules.js').FindResult>} */
async function find(/** @type {string} */ text) {
  const url = calendarIn(text);
  return url ? { feeds: [url] } : { error: 'notFound' };
}

export default { find };
