// Outside facts for travel, going out, the town, local history and weather, one file for each. See recalls.js (a job), look-places.js (a lookup) and README.md, "Live data", for the shape.
import { jobs as weather, lookups as weatherLooks } from './look-local-weather.js';
import { jobs as travel, lookups as travelLooks } from './look-local-travel.js';
import { lookups as town } from './look-local-town.js';
import { lookups as past } from './look-local-past.js';

export const jobs = [...weather, ...travel];
export const lookups = [...weatherLooks, ...travelLooks, ...town, ...past];
