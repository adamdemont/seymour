// Outside facts for wildlife, plants, sky, land and water. See look-places.js (a lookup), recalls.js (a job) and README.md, "Live data", for the shape.
import * as land from './look-nature-land.js';
import * as water from './look-nature-water.js';
import * as life from './look-nature-life.js';

export const jobs = [...land.jobs, ...water.jobs, ...life.jobs];
export const lookups = [...land.lookups, ...water.lookups, ...life.lookups];
