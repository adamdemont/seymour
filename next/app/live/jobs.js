// Every automatic check, in the order that matters: where you are first, then warnings, then the rest.
import { about } from './places.js';
import { forecast, station, warnings } from './weather.js';
import { brands, products, vehicles } from './recalls.js';
import { jobs as games } from './look-games.js';
import { jobs as shows } from './look-shows.js';
import { jobs as civic } from './look-civic.js';
import { jobs as local } from './look-local.js';
import { jobs as nature } from './look-nature.js';
import { jobs as health } from './look-health.js';
import { jobs as learn } from './look-learn.js';
import { jobs as home } from './look-home.js';
import { jobs as common } from './look-common.js';

export const JOBS = [about, warnings, forecast, station, vehicles, products, brands, ...health, ...home, ...civic, ...local, ...nature, ...learn, ...shows, ...games, ...common];
