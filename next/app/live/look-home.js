// Outside facts for bank facts, giving, products, homes, pets, vehicles. See look-places.js (a lookup), recalls.js (a job) and README.md, "Live data", for the shape.
import { lookups as cars } from './look-home-cars.js';
import { jobs as recallJobs, lookups as recalls } from './look-home-recalls.js';
import { jobs as moneyJobs, lookups as money } from './look-home-money.js';
import { lookups as houses } from './look-home-places.js';
import { lookups as near } from './look-home-near.js';

export const jobs = [...recallJobs, ...moneyJobs];
export const lookups = [...cars, ...recalls, ...money, ...houses, ...near];
