-- From commons 1.18.1: PersonEducation. Edit before applying if this app needs something different.

-- PersonEducation (Education)
CREATE TABLE IF NOT EXISTS PersonEducation (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  PersonID INTEGER NOT NULL REFERENCES People(ID),
  OrganizationID INTEGER NOT NULL REFERENCES Organizations(ID),
  Credential TEXT NOT NULL,
  StartDate TEXT,
  EndDate TEXT,
  ExpectedEndDate TEXT,
  GPA DECIMAL(4,2),
  GPAScale DECIMAL(4,2),
  Honors TEXT,
  Description TEXT,
  Key TEXT,
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER)),
  CHECK (GPA IS NULL OR GPAScale IS NOT NULL)
);
CREATE UNIQUE INDEX IF NOT EXISTS ux_PersonEducation_Key ON PersonEducation(Key) WHERE Key IS NOT NULL;
CREATE INDEX IF NOT EXISTS ix_PersonEducation_PersonID ON PersonEducation(PersonID);
CREATE INDEX IF NOT EXISTS ix_PersonEducation_OrganizationID ON PersonEducation(OrganizationID);
CREATE INDEX IF NOT EXISTS ix_PersonEducation_TrashedAt ON PersonEducation(TrashedAt);
CREATE TRIGGER IF NOT EXISTS trg_PersonEducation_updated AFTER UPDATE ON PersonEducation FOR EACH ROW WHEN NEW.UpdatedAt = OLD.UpdatedAt
BEGIN UPDATE PersonEducation SET UpdatedAt = (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER)) WHERE ID = NEW.ID; END;

-- PersonEducation arrived, so Achievements gets its link
ALTER TABLE Achievements ADD COLUMN PersonEducationID INTEGER REFERENCES PersonEducation(ID);
CREATE INDEX IF NOT EXISTS ix_Achievements_PersonEducationID ON Achievements(PersonEducationID);
