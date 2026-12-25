// Everything a tool can look up when asked. Each file holds one subject; a lookup names its service, the tools it sits under, what it asks and what it shows.
import { lookups as places } from './look-places.js';
import { lookups as games } from './look-games.js';
import { lookups as shows } from './look-shows.js';
import { lookups as civic } from './look-civic.js';
import { lookups as local } from './look-local.js';
import { lookups as nature } from './look-nature.js';
import { lookups as health } from './look-health.js';
import { lookups as learn } from './look-learn.js';
import { lookups as home } from './look-home.js';
import { lookups as common } from './look-common.js';

export const LOOKUPS = [...places, ...games, ...shows, ...civic, ...local, ...nature, ...health, ...learn, ...home, ...common];
