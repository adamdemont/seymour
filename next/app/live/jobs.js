// Every automatic check, in the order that matters: where you are first, then warnings, then the rest.
import { about } from './places.js';
import { forecast, station, warnings } from './weather.js';
import { brands, products, vehicles } from './recalls.js';

export const JOBS = [about, warnings, forecast, station, vehicles, products, brands];
