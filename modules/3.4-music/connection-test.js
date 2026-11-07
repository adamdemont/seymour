// What Connections' Test asks MusicBrainz (0.11.1), loaded when it's pressed: an artist
// it knows well, through the same one-a-second queue as everything Music asks.

import { timed } from '../../core/connection-tests.js';
import { ask } from './musicbrainz.js';

/** @type {() => Promise<import('../../core/modules.js').ConnectionResult>} */
export const TEST = () => timed('musicBrainz', async () => (await ask('artist/a74b1b7f-71a5-4011-9441-d0b5e4122711'))?.name === 'Radiohead');
