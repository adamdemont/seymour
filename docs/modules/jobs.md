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
  Each move is kept in `History`; the first move past Saved sets `AppliedAt`. Next step and
  date, contact and notes. Coming up lists next steps by date. CSV export (`csvOf`).

## Data

`JobBoards` (sync kind settings) and `JobApplications` (sync kind tasks); see
[data-model.md](../data-model.md). Stage and board kind are checked in the app, not by a
CHECK, so new stages or boards need no new table.

## Free sources and terms

Greenhouse's Job Board API, Lever's Postings API and Ashby's Job Posting API are public,
keyless endpoints that companies publish for careers pages and job sites. Seymour names
itself in the user agent, asks at most once an hour for each board, and links to the
company's page to apply. No scraping of job sites (Indeed, LinkedIn) and no paid APIs.

## Later

- USAJobs search once Adam registers a free key (admin@seymourfeeds.com).
- More boards with public endpoints: Recruitee, Personio.
- A Jobs watch ("tell me about new jobs matching…"): needs its own table, since
  `Watches.Kind` is fixed by a CHECK.
- Reminders for next steps through Tasks.
