-- Seymour: reference only, never applied (docs/commons.md). Applied by hand in db/v2/schema.sql: PlaceKey on JobApplications and JobSearches, WatchType Words; the Posts columns stay in the section detail tables.
-- From commons 1.16.0: changes to tables this app copied. Edit before applying if this app needs something different.
-- JobApplications (your copy: commons 1.11.0)
ALTER TABLE JobApplications ADD COLUMN PlaceKey TEXT;

-- JobSearches (your copy: commons 1.0.0)
ALTER TABLE JobSearches ADD COLUMN PlaceKey TEXT;

-- Posts (your copy: commons 1.0.0)
ALTER TABLE Posts ADD COLUMN MediaType TEXT;
ALTER TABLE Posts ADD COLUMN MediaSizeBytes INTEGER;
ALTER TABLE Posts ADD COLUMN SeasonNumber INTEGER;
ALTER TABLE Posts ADD COLUMN EpisodeNumber INTEGER;
ALTER TABLE Posts ADD COLUMN ReplyCount INTEGER;
ALTER TABLE Posts ADD COLUMN ParentExternalID TEXT;
ALTER TABLE Posts ADD COLUMN AuthorHandle TEXT;

-- Watches (your copy: commons 1.11.0)
-- WatchType options, new: Weather, Recall, Status, Schedule, Words (options aren't enforced in SQL; update the app's lists)
