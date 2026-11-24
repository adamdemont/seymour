// Which events have a place, and the words to look one up by (app/event-place.js), apart so
// they can be tested on their own.

/** @typedef {{ key: string, lat?: number | null, lon?: number | null, place?: string | null, address?: string | null, onlineUrl?: string | null, status?: string | null }} Placed */

/** The words to look an event up by: its address, with the venue when the address doesn't name it. @param {Placed} e */
export function lookupWords(e) {
  const address = e.address?.trim() || '';
  const place = e.place?.trim() || '';
  if (!address && !place) return '';
  if (!address) return place;
  return place && !address.toLowerCase().includes(place.toLowerCase()) ? `${place}, ${address}` : address;
}

/** Whether it happens somewhere you could stand. @param {Placed} e */
export const inPerson = (e) => e.status !== 'Moved online' && Boolean(e.lat != null || lookupWords(e));
