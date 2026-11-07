// What Connections' Test asks Open Library and LibriVox (0.11.1), loaded when it's
// pressed: the cheapest real question, about a book each knows well.

import { timed } from '../../core/connection-tests.js';
import { fetchText } from '../../core/fetch-text.js';

const json = async (/** @type {string} */ url) => JSON.parse((await fetchText(url, { accept: 'application/json' })).text);

/** @type {Record<'openLibrary' | 'librivox', () => Promise<import('../../core/modules.js').ConnectionResult>>} */
export const TESTS = {
  openLibrary: () => timed('openLibrary', async () => (await json('https://openlibrary.org/works/OL45804W.json'))?.key === '/works/OL45804W'),
  librivox: () => timed('librivox', async () => Array.isArray((await json('https://librivox.org/api/feed/audiobooks/id/52?format=json'))?.books)),
};
