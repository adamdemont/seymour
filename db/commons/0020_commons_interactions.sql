-- From commons 1.19.0: Interactions. Edit before applying if this app needs something different.

-- Interactions (Career)
CREATE TABLE IF NOT EXISTS Interactions (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  PersonID INTEGER NOT NULL REFERENCES People(ID),
  ContactPersonID INTEGER NOT NULL REFERENCES People(ID),
  OrganizationID INTEGER REFERENCES Organizations(ID),
  JobApplicationID INTEGER REFERENCES JobApplications(ID),
  InteractionType TEXT,
  InteractionDate TEXT NOT NULL,
  Notes TEXT,
  Key TEXT,
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER)),
  CHECK (PersonID <> ContactPersonID)
);
CREATE UNIQUE INDEX IF NOT EXISTS ux_Interactions_Key ON Interactions(Key) WHERE Key IS NOT NULL;
CREATE INDEX IF NOT EXISTS ix_Interactions_PersonID ON Interactions(PersonID);
CREATE INDEX IF NOT EXISTS ix_Interactions_ContactPersonID ON Interactions(ContactPersonID);
CREATE INDEX IF NOT EXISTS ix_Interactions_OrganizationID ON Interactions(OrganizationID);
CREATE INDEX IF NOT EXISTS ix_Interactions_JobApplicationID ON Interactions(JobApplicationID);
CREATE INDEX IF NOT EXISTS ix_Interactions_TrashedAt ON Interactions(TrashedAt);
CREATE TRIGGER IF NOT EXISTS trg_Interactions_updated AFTER UPDATE ON Interactions FOR EACH ROW WHEN NEW.UpdatedAt = OLD.UpdatedAt
BEGIN UPDATE Interactions SET UpdatedAt = (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER)) WHERE ID = NEW.ID; END;
