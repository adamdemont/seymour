-- From commons 1.18.1: Achievements. Edit before applying if this app needs something different.

-- Achievements (Career). Left out until their tables are added: PersonEducationID
CREATE TABLE IF NOT EXISTS Achievements (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  PersonID INTEGER NOT NULL REFERENCES People(ID),
  PersonOrganizationID INTEGER REFERENCES PersonOrganizations(ID),
  AchievementType TEXT NOT NULL,
  Name TEXT NOT NULL,
  Description TEXT,
  AchievedDate TEXT,
  URL TEXT,
  Key TEXT,
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER))
);
CREATE UNIQUE INDEX IF NOT EXISTS ux_Achievements_Key ON Achievements(Key) WHERE Key IS NOT NULL;
CREATE INDEX IF NOT EXISTS ix_Achievements_PersonID ON Achievements(PersonID);
CREATE INDEX IF NOT EXISTS ix_Achievements_PersonOrganizationID ON Achievements(PersonOrganizationID);
CREATE INDEX IF NOT EXISTS ix_Achievements_TrashedAt ON Achievements(TrashedAt);
CREATE TRIGGER IF NOT EXISTS trg_Achievements_updated AFTER UPDATE ON Achievements FOR EACH ROW WHEN NEW.UpdatedAt = OLD.UpdatedAt
BEGIN UPDATE Achievements SET UpdatedAt = (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER)) WHERE ID = NEW.ID; END;
