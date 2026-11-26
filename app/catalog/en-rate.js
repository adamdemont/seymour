// Seymour's words, English (US): one part of the catalog, loaded with the screens that
// show it rather than in the first download (app/words.js). Your rating of a movie or
// special (app/Stars.jsx).

/** @type {Record<string, import('../../core/catalog.js').Entry>} */
export default {
  'frame.rate.yours': 'Your rating',
  'frame.rate.label': 'Your rating of {title}',
  'frame.rate.star': { one: '{n} star', other: '{n} stars' },
  'frame.rate.whole': { one: '{n} star', other: '{n} stars' },
  'frame.rate.half': '{n}½ stars',
  'frame.rate.none': 'Not rated',
  'frame.rate.again': 'Watched again',
  'frame.rate.times': { one: 'Watched once', other: 'Watched {n} times' },
  'frame.rate.againOn': 'Again {day}',
  'frame.rate.againAdded': 'Watched again today',
  'frame.rate.againRemoved': 'Took off {day}',
  'frame.rate.removeAgain': 'Take off {day}',
};
