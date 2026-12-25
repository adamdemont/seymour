// Outside facts for A (work), B (school and research) and L (technology). Each part has its own file.
import { jobs as tech, lookups as techAsks } from './look-learn-tech.js';
import { jobs as work, lookups as workAsks } from './look-learn-work.js';
import { jobs as study, lookups as studyAsks } from './look-learn-study.js';
export const jobs = [...tech, ...work, ...study];
export const lookups = [...techAsks, ...workAsks, ...studyAsks];
