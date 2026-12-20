-- From commons 1.22.1: Occasions, GiftIdeas, Gifts, Notes. Edit before applying if this app needs something different.

-- Occasions (Gifts & Mail). Left out until their tables are added: UserID
CREATE TABLE IF NOT EXISTS Occasions (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  PersonID INTEGER REFERENCES People(ID),
  Name TEXT NOT NULL,
  OccasionType TEXT NOT NULL,
  OccasionDate TEXT,
  MonthDay TEXT,
  RemindDaysBefore INTEGER,
  Key TEXT,
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER))
);
CREATE UNIQUE INDEX IF NOT EXISTS ux_Occasions_Key ON Occasions(Key) WHERE Key IS NOT NULL;
CREATE INDEX IF NOT EXISTS ix_Occasions_PersonID ON Occasions(PersonID);
CREATE INDEX IF NOT EXISTS ix_Occasions_TrashedAt ON Occasions(TrashedAt);
CREATE TRIGGER IF NOT EXISTS trg_Occasions_updated AFTER UPDATE ON Occasions FOR EACH ROW WHEN NEW.UpdatedAt = OLD.UpdatedAt
BEGIN UPDATE Occasions SET UpdatedAt = (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER)) WHERE ID = NEW.ID; END;

-- GiftIdeas (Gifts & Mail). Left out until their tables are added: UserID
CREATE TABLE IF NOT EXISTS GiftIdeas (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  ForPersonID INTEGER REFERENCES People(ID),
  Name TEXT NOT NULL,
  URL TEXT,
  EstimatedPrice DECIMAL(10,2),
  CurrencyCode TEXT,
  Priority TEXT,
  Status TEXT NOT NULL DEFAULT 'Idea',
  Notes TEXT,
  Key TEXT,
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER))
);
CREATE UNIQUE INDEX IF NOT EXISTS ux_GiftIdeas_Key ON GiftIdeas(Key) WHERE Key IS NOT NULL;
CREATE INDEX IF NOT EXISTS ix_GiftIdeas_ForPersonID ON GiftIdeas(ForPersonID);
CREATE INDEX IF NOT EXISTS ix_GiftIdeas_TrashedAt ON GiftIdeas(TrashedAt);
CREATE TRIGGER IF NOT EXISTS trg_GiftIdeas_updated AFTER UPDATE ON GiftIdeas FOR EACH ROW WHEN NEW.UpdatedAt = OLD.UpdatedAt
BEGIN UPDATE GiftIdeas SET UpdatedAt = (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER)) WHERE ID = NEW.ID; END;

-- Gifts (Gifts & Mail). Left out until their tables are added: UserID
CREATE TABLE IF NOT EXISTS Gifts (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Direction TEXT NOT NULL,
  PersonID INTEGER REFERENCES People(ID),
  OccasionID INTEGER REFERENCES Occasions(ID),
  GiftIdeaID INTEGER REFERENCES GiftIdeas(ID),
  Description TEXT NOT NULL,
  GiftDate TEXT,
  Cost DECIMAL(10,2),
  CurrencyCode TEXT,
  ThankYouSentAt INTEGER,
  Key TEXT,
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER))
);
CREATE UNIQUE INDEX IF NOT EXISTS ux_Gifts_Key ON Gifts(Key) WHERE Key IS NOT NULL;
CREATE INDEX IF NOT EXISTS ix_Gifts_PersonID ON Gifts(PersonID);
CREATE INDEX IF NOT EXISTS ix_Gifts_OccasionID ON Gifts(OccasionID);
CREATE INDEX IF NOT EXISTS ix_Gifts_GiftIdeaID ON Gifts(GiftIdeaID);
CREATE INDEX IF NOT EXISTS ix_Gifts_TrashedAt ON Gifts(TrashedAt);
CREATE TRIGGER IF NOT EXISTS trg_Gifts_updated AFTER UPDATE ON Gifts FOR EACH ROW WHEN NEW.UpdatedAt = OLD.UpdatedAt
BEGIN UPDATE Gifts SET UpdatedAt = (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER)) WHERE ID = NEW.ID; END;

-- Notes (Content). Left out until their tables are added: UserID
CREATE TABLE IF NOT EXISTS Notes (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  EntityType TEXT,
  EntityID INTEGER,
  EntityKey TEXT,
  Name TEXT,
  Content TEXT NOT NULL,
  Format TEXT NOT NULL DEFAULT 'Markdown',
  IsPinned BOOLEAN NOT NULL DEFAULT 0 CHECK (IsPinned IN (0, 1)),
  IsArchived BOOLEAN NOT NULL DEFAULT 0 CHECK (IsArchived IN (0, 1)),
  Key TEXT,
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER)),
  CHECK (((EntityID IS NOT NULL) + (EntityKey IS NOT NULL)) <= 1)
);
CREATE UNIQUE INDEX IF NOT EXISTS ux_Notes_Key ON Notes(Key) WHERE Key IS NOT NULL;
CREATE INDEX IF NOT EXISTS ix_Notes_TrashedAt ON Notes(TrashedAt);
CREATE TRIGGER IF NOT EXISTS trg_Notes_updated AFTER UPDATE ON Notes FOR EACH ROW WHEN NEW.UpdatedAt = OLD.UpdatedAt
BEGIN UPDATE Notes SET UpdatedAt = (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER)) WHERE ID = NEW.ID; END;
