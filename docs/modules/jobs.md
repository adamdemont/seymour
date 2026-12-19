# Jobs

Added December 11, 2026 (the "See More" plan). A section you turn on (`OPT_IN` in
`app/sections.js`), like Weather.

## What it does

- **Find jobs.** Follow a company by pasting a link to its public job board on Greenhouse
  (`boards.greenhouse.io`, `job-boards.greenhouse.io`), Lever (`jobs.lever.co`) or Ashby
  (`jobs.ashbyhq.com`), SmartRecruiters (`jobs.smartrecruiters.com`, 100 a page, up to
  10 pages) or Workable (`apply.workable.com/<account>`); `boardOf` in `app/jobs-math.js` reads the link. The relay asks the
  board for its open jobs (`GET /api/svc/jobs/board?ats=&org=`, `relay/src/jobs.js`), cut
  to title, where, remote/hybrid/on-site, team, type, pay, posted and page, cached an
  hour. Search with words, place, remote only, posted within and company (`matching`).
  Jobs newer than your last visit on this device say New.
- **My applications.** Track a board job or one typed in. Stages: Saved, Applied,
  Interviewing, Offer, Accepted, Declined, Rejected (shown as "Not selected"), Withdrawn.
  Each move is kept as an `ApplicationStatusHistory` row (commons' table, December 15).
  The first move past Saved sets `AppliedAt`. Next step and
  date, contact and notes. Coming up lists next steps by date. CSV export (`csvOf`).
- **Saved searches** ("Tell me about new jobs like these"). Saves the search (words, place,
  remote only, company) with the ids (`ats:org:id`) of the jobs it matches now.
  `app/job-watch.js` checks each search every six hours from the tab in charge while Jobs
  is on (started by `app/watches.js`), keeps new matches as hits (newest 20) and tells
  them once as a notification where allowed. Seen ids sync, so a second device doesn't
  tell them again.

## Data

`JobBoards` and `JobSearches` (sync kind settings) and `JobApplications` (sync kind tasks); see
[data-model.md](../data-model.md). Stage and board kind are checked in the app, not by a
CHECK, so new stages or boards need no new table.

## Free sources and terms

Greenhouse's Job Board API, Lever's Postings API and Ashby's Job Posting API are public,
keyless endpoints that companies publish for careers pages and job sites. Seymour names
itself in the user agent, asks at most once an hour for each board, and links to the
company's page to apply. No scraping of job sites (Indeed, LinkedIn) and no paid APIs.

Remote job boards (Round 2, December 16; `relay/src/remote-jobs.js`): Remotive, Remote OK,
Jobicy, Himalayas and Arbeitnow publish free lists with no key. Each board's rules are kept:
Remotive's whole list is fetched at most four times a day (kept six hours in Cloudflare's
cache), Jobicy and Remote OK hourly, Himalayas' search kept a day (its data changes daily);
the relay searches the kept list itself, so the words searched go only to Himalayas. Every
job names its board ("via Remotive", linked) and opens on the board's own page (Himalayas:
its applicationLink). Jobs are shown only to the person searching: never passed to another
job board, never marked up as JobPosting data. Checked December 16: Remotive's README (at
most 4 a day, link back, no reposting), Himalayas' API docs (attribution, applicationLink,
no reposting), Jobicy's README (at most hourly, keep its URL), Arbeitnow's API page,
Remote OK's terms (link to the posting, name Remote OK, no logo).

## Later

- USAJobs search once Adam registers a free key (admin@seymourfeeds.com).
- More boards with public endpoints: Recruitee, Personio.
- Reminders for next steps through Tasks.
