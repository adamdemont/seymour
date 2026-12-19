-- From commons 1.22.1: WorkCredits, BookEditions. Edit before applying if this app needs something different.

-- WorkCredits (Entertainment)
CREATE TABLE IF NOT EXISTS WorkCredits (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  WorkID INTEGER NOT NULL REFERENCES Works(ID),
  PersonID INTEGER REFERENCES People(ID),
  OrganizationID INTEGER REFERENCES Organizations(ID),
  CreditRole TEXT NOT NULL,
  BillingOrder INTEGER,
  CreditedAs TEXT,
  Key TEXT,
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER)),
  CHECK (((PersonID IS NOT NULL) + (OrganizationID IS NOT NULL)) = 1)
);
CREATE UNIQUE INDEX IF NOT EXISTS ux_WorkCredits_Key ON WorkCredits(Key) WHERE Key IS NOT NULL;
CREATE INDEX IF NOT EXISTS ix_WorkCredits_WorkID ON WorkCredits(WorkID);
CREATE INDEX IF NOT EXISTS ix_WorkCredits_PersonID ON WorkCredits(PersonID);
CREATE INDEX IF NOT EXISTS ix_WorkCredits_OrganizationID ON WorkCredits(OrganizationID);
CREATE INDEX IF NOT EXISTS ix_WorkCredits_TrashedAt ON WorkCredits(TrashedAt);
CREATE TRIGGER IF NOT EXISTS trg_WorkCredits_updated AFTER UPDATE ON WorkCredits FOR EACH ROW WHEN NEW.UpdatedAt = OLD.UpdatedAt
BEGIN UPDATE WorkCredits SET UpdatedAt = (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER)) WHERE ID = NEW.ID; END;

-- BookEditions (Entertainment)
CREATE TABLE IF NOT EXISTS BookEditions (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  WorkID INTEGER NOT NULL REFERENCES Works(ID),
  Format TEXT NOT NULL,
  ISBN13 TEXT,
  PublisherOrganizationID INTEGER REFERENCES Organizations(ID),
  PublicationDate TEXT,
  Edition TEXT,
  LanguageCode TEXT,
  TranslatorPersonID INTEGER REFERENCES People(ID),
  NarratorPersonID INTEGER REFERENCES People(ID),
  PageCount INTEGER,
  AudioDurationMinutes INTEGER,
  ImageURL TEXT,
  Key TEXT,
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER))
);
CREATE UNIQUE INDEX IF NOT EXISTS ux_BookEditions_ISBN13 ON BookEditions(ISBN13) WHERE ISBN13 IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS ux_BookEditions_Key ON BookEditions(Key) WHERE Key IS NOT NULL;
CREATE INDEX IF NOT EXISTS ix_BookEditions_WorkID ON BookEditions(WorkID);
CREATE INDEX IF NOT EXISTS ix_BookEditions_PublisherOrganizationID ON BookEditions(PublisherOrganizationID);
CREATE INDEX IF NOT EXISTS ix_BookEditions_TranslatorPersonID ON BookEditions(TranslatorPersonID);
CREATE INDEX IF NOT EXISTS ix_BookEditions_NarratorPersonID ON BookEditions(NarratorPersonID);
CREATE INDEX IF NOT EXISTS ix_BookEditions_TrashedAt ON BookEditions(TrashedAt);
CREATE TRIGGER IF NOT EXISTS trg_BookEditions_updated AFTER UPDATE ON BookEditions FOR EACH ROW WHEN NEW.UpdatedAt = OLD.UpdatedAt
BEGIN UPDATE BookEditions SET UpdatedAt = (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER)) WHERE ID = NEW.ID; END;
