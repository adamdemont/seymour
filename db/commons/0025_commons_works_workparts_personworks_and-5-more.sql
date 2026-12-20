-- From commons 1.22.1: Works, WorkParts, PersonWorks, MovieDetails, TVSeriesDetails, TVEpisodeDetails, WorkReleases, WorkAvailability. Edit before applying if this app needs something different.

-- Works (Entertainment). Left out until their tables are added: CountryID
CREATE TABLE IF NOT EXISTS Works (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT,
  WikidataID TEXT,
  WorkType TEXT NOT NULL,
  Name TEXT NOT NULL,
  OriginalName TEXT,
  ReleaseDate TEXT,
  ReleaseYear INTEGER,
  Description TEXT,
  LanguageCode TEXT,
  ImageURL TEXT,
  WebsiteURL TEXT,
  WikipediaSlug TEXT,
  IMDbSlug TEXT,
  Slug TEXT,
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER))
);
CREATE UNIQUE INDEX IF NOT EXISTS ux_Works_Key ON Works(Key) WHERE Key IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS ux_Works_WorkType_Slug ON Works(WorkType, Slug) WHERE WorkType IS NOT NULL AND Slug IS NOT NULL;
CREATE INDEX IF NOT EXISTS ix_Works_TrashedAt ON Works(TrashedAt);
CREATE TRIGGER IF NOT EXISTS trg_Works_updated AFTER UPDATE ON Works FOR EACH ROW WHEN NEW.UpdatedAt = OLD.UpdatedAt
BEGIN UPDATE Works SET UpdatedAt = (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER)) WHERE ID = NEW.ID; END;

-- WorkParts (Entertainment)
CREATE TABLE IF NOT EXISTS WorkParts (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  ParentWorkID INTEGER NOT NULL REFERENCES Works(ID),
  ChildWorkID INTEGER NOT NULL REFERENCES Works(ID),
  Position INTEGER,
  DiscNumber INTEGER,
  IsBonus BOOLEAN NOT NULL DEFAULT 0 CHECK (IsBonus IN (0, 1)),
  Key TEXT,
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER)),
  UNIQUE (ParentWorkID, ChildWorkID),
  CHECK (ParentWorkID <> ChildWorkID)
);
CREATE UNIQUE INDEX IF NOT EXISTS ux_WorkParts_Key ON WorkParts(Key) WHERE Key IS NOT NULL;
CREATE INDEX IF NOT EXISTS ix_WorkParts_ParentWorkID ON WorkParts(ParentWorkID);
CREATE INDEX IF NOT EXISTS ix_WorkParts_ChildWorkID ON WorkParts(ChildWorkID);
CREATE INDEX IF NOT EXISTS ix_WorkParts_TrashedAt ON WorkParts(TrashedAt);
CREATE TRIGGER IF NOT EXISTS trg_WorkParts_updated AFTER UPDATE ON WorkParts FOR EACH ROW WHEN NEW.UpdatedAt = OLD.UpdatedAt
BEGIN UPDATE WorkParts SET UpdatedAt = (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER)) WHERE ID = NEW.ID; END;

-- PersonWorks (Entertainment)
CREATE TABLE IF NOT EXISTS PersonWorks (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  PersonID INTEGER NOT NULL REFERENCES People(ID),
  WorkID INTEGER NOT NULL REFERENCES Works(ID),
  Status TEXT NOT NULL DEFAULT 'Want To',
  Rating INTEGER,
  ProgressWorkID INTEGER REFERENCES Works(ID),
  ProgressValue DECIMAL(8,2),
  StartedDate TEXT,
  FinishedDate TEXT,
  TimesCompleted INTEGER NOT NULL DEFAULT 0,
  IsFavorite BOOLEAN NOT NULL DEFAULT 0 CHECK (IsFavorite IN (0, 1)),
  OwnedFormat TEXT,
  Review TEXT,
  Key TEXT,
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER)),
  UNIQUE (PersonID, WorkID),
  CHECK (Rating IS NULL OR Rating BETWEEN 1 AND 10)
);
CREATE UNIQUE INDEX IF NOT EXISTS ux_PersonWorks_Key ON PersonWorks(Key) WHERE Key IS NOT NULL;
CREATE INDEX IF NOT EXISTS ix_PersonWorks_PersonID ON PersonWorks(PersonID);
CREATE INDEX IF NOT EXISTS ix_PersonWorks_WorkID ON PersonWorks(WorkID);
CREATE INDEX IF NOT EXISTS ix_PersonWorks_ProgressWorkID ON PersonWorks(ProgressWorkID);
CREATE INDEX IF NOT EXISTS ix_PersonWorks_TrashedAt ON PersonWorks(TrashedAt);
CREATE TRIGGER IF NOT EXISTS trg_PersonWorks_updated AFTER UPDATE ON PersonWorks FOR EACH ROW WHEN NEW.UpdatedAt = OLD.UpdatedAt
BEGIN UPDATE PersonWorks SET UpdatedAt = (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER)) WHERE ID = NEW.ID; END;

-- MovieDetails (Entertainment)
CREATE TABLE IF NOT EXISTS MovieDetails (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  WorkID INTEGER NOT NULL UNIQUE REFERENCES Works(ID),
  RuntimeMinutes INTEGER,
  ContentRating TEXT,
  Budget DECIMAL(14,2),
  BoxOffice DECIMAL(14,2),
  CurrencyCode TEXT,
  Key TEXT,
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER))
);
CREATE UNIQUE INDEX IF NOT EXISTS ux_MovieDetails_Key ON MovieDetails(Key) WHERE Key IS NOT NULL;
CREATE INDEX IF NOT EXISTS ix_MovieDetails_TrashedAt ON MovieDetails(TrashedAt);
CREATE TRIGGER IF NOT EXISTS trg_MovieDetails_updated AFTER UPDATE ON MovieDetails FOR EACH ROW WHEN NEW.UpdatedAt = OLD.UpdatedAt
BEGIN UPDATE MovieDetails SET UpdatedAt = (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER)) WHERE ID = NEW.ID; END;

-- TVSeriesDetails (Entertainment)
CREATE TABLE IF NOT EXISTS TVSeriesDetails (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  WorkID INTEGER NOT NULL UNIQUE REFERENCES Works(ID),
  Status TEXT,
  FirstAirDate TEXT,
  LastAirDate TEXT,
  ContentRating TEXT,
  EpisodeRuntimeMinutes INTEGER,
  Key TEXT,
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER))
);
CREATE UNIQUE INDEX IF NOT EXISTS ux_TVSeriesDetails_Key ON TVSeriesDetails(Key) WHERE Key IS NOT NULL;
CREATE INDEX IF NOT EXISTS ix_TVSeriesDetails_TrashedAt ON TVSeriesDetails(TrashedAt);
CREATE TRIGGER IF NOT EXISTS trg_TVSeriesDetails_updated AFTER UPDATE ON TVSeriesDetails FOR EACH ROW WHEN NEW.UpdatedAt = OLD.UpdatedAt
BEGIN UPDATE TVSeriesDetails SET UpdatedAt = (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER)) WHERE ID = NEW.ID; END;

-- TVEpisodeDetails (Entertainment)
CREATE TABLE IF NOT EXISTS TVEpisodeDetails (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  WorkID INTEGER NOT NULL UNIQUE REFERENCES Works(ID),
  AbsoluteEpisodeNumber INTEGER,
  AirDate TEXT,
  RuntimeMinutes INTEGER,
  ProductionCode TEXT,
  Key TEXT,
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER))
);
CREATE UNIQUE INDEX IF NOT EXISTS ux_TVEpisodeDetails_Key ON TVEpisodeDetails(Key) WHERE Key IS NOT NULL;
CREATE INDEX IF NOT EXISTS ix_TVEpisodeDetails_TrashedAt ON TVEpisodeDetails(TrashedAt);
CREATE TRIGGER IF NOT EXISTS trg_TVEpisodeDetails_updated AFTER UPDATE ON TVEpisodeDetails FOR EACH ROW WHEN NEW.UpdatedAt = OLD.UpdatedAt
BEGIN UPDATE TVEpisodeDetails SET UpdatedAt = (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER)) WHERE ID = NEW.ID; END;

-- WorkReleases (Entertainment)
CREATE TABLE IF NOT EXISTS WorkReleases (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  WorkID INTEGER NOT NULL REFERENCES Works(ID),
  ReleaseType TEXT NOT NULL,
  ReleaseDate TEXT NOT NULL,
  CountryCode TEXT,
  OrganizationID INTEGER REFERENCES Organizations(ID),
  Place TEXT,
  Note TEXT,
  Source TEXT,
  SourceURL TEXT,
  IsPrimary BOOLEAN NOT NULL DEFAULT 0 CHECK (IsPrimary IN (0, 1)),
  SortOrder INTEGER,
  Key TEXT,
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER))
);
CREATE UNIQUE INDEX IF NOT EXISTS ux_WorkReleases_Key ON WorkReleases(Key) WHERE Key IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS ux_WorkReleases_WorkID_when ON WorkReleases(WorkID) WHERE IsPrimary = 1;
CREATE INDEX IF NOT EXISTS ix_WorkReleases_WorkID ON WorkReleases(WorkID);
CREATE INDEX IF NOT EXISTS ix_WorkReleases_OrganizationID ON WorkReleases(OrganizationID);
CREATE INDEX IF NOT EXISTS ix_WorkReleases_ReleaseDate ON WorkReleases(ReleaseDate);
CREATE INDEX IF NOT EXISTS ix_WorkReleases_TrashedAt ON WorkReleases(TrashedAt);
CREATE TRIGGER IF NOT EXISTS trg_WorkReleases_updated AFTER UPDATE ON WorkReleases FOR EACH ROW WHEN NEW.UpdatedAt = OLD.UpdatedAt
BEGIN UPDATE WorkReleases SET UpdatedAt = (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER)) WHERE ID = NEW.ID; END;

-- WorkAvailability (Entertainment). Left out until their tables are added: CountryID
CREATE TABLE IF NOT EXISTS WorkAvailability (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  WorkID INTEGER NOT NULL REFERENCES Works(ID),
  OrganizationID INTEGER NOT NULL REFERENCES Organizations(ID),
  AvailabilityType TEXT NOT NULL,
  Price DECIMAL(8,2),
  CurrencyCode TEXT,
  URL TEXT,
  StartDate TEXT,
  EndDate TEXT,
  Key TEXT,
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER))
);
CREATE UNIQUE INDEX IF NOT EXISTS ux_WorkAvailability_Key ON WorkAvailability(Key) WHERE Key IS NOT NULL;
CREATE INDEX IF NOT EXISTS ix_WorkAvailability_WorkID ON WorkAvailability(WorkID);
CREATE INDEX IF NOT EXISTS ix_WorkAvailability_OrganizationID ON WorkAvailability(OrganizationID);
CREATE INDEX IF NOT EXISTS ix_WorkAvailability_TrashedAt ON WorkAvailability(TrashedAt);
CREATE TRIGGER IF NOT EXISTS trg_WorkAvailability_updated AFTER UPDATE ON WorkAvailability FOR EACH ROW WHEN NEW.UpdatedAt = OLD.UpdatedAt
BEGIN UPDATE WorkAvailability SET UpdatedAt = (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER)) WHERE ID = NEW.ID; END;
