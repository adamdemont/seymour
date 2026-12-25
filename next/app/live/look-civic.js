// Outside facts for officials, elections, issues, agencies, laws, courts, legal papers. See look-places.js (a lookup), recalls.js (a job) and README.md, "Live data", for the shape.
import * as people from './look-civic-people.js';
import * as votes from './look-civic-votes.js';
import * as rules from './look-civic-rules.js';
import { showUnder } from './feeds.js';

showUnder('feed-posts', ['E01/follow-posts']);

export const jobs = [...people.jobs, ...votes.jobs, ...rules.jobs];
export const lookups = [...people.lookups, ...votes.lookups, ...rules.lookups];
