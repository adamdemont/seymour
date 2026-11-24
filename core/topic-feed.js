// Topic feeds (6.11): a few words followed across the world's news, as a feed GDELT's DOC
// 2.0 API makes (ArtList mode, RSS): the newest articles that use them, from news sites in
// every country, in English unless you ask for every language GDELT translates. Pure.

/**
 * The feed's address for the words.
 * @param {string} words as you'd search: a "quoted phrase", OR, a -word to leave out
 * @param {{ english?: boolean }} [o]
 */
export function topicFeedUrl(words, { english = true } = {}) {
  const q = `${topicName(words)}${english ? ' sourcelang:eng' : ''}`;
  return `https://api.gdeltproject.org/api/v2/doc/doc?query=${encodeURIComponent(q)}&mode=ArtList&format=RSS&maxrecords=50&sort=DateDesc&timespan=1w`;
}

/** Words GDELT will take: at least three letters in all, not only operators. @param {string} words */
export const goodTopic = (words) => words.replace(/\b(?:OR|AND|NOT)\b|["()\-]/g, '').replace(/\s+/g, '').length >= 3;

/** What the source is called. @param {string} words */
export const topicName = (words) => words.trim().replace(/\s+/g, ' ');
