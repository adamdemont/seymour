-- From commons 1.19.0: Contacts. Edit before applying if this app needs something different.

-- Contacts (People). Left out until their tables are added: UserID
CREATE TABLE IF NOT EXISTS Contacts (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  PersonID INTEGER NOT NULL REFERENCES People(ID),
  Relationship TEXT NOT NULL,
  Key TEXT,
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER))
);
CREATE UNIQUE INDEX IF NOT EXISTS ux_Contacts_Key ON Contacts(Key) WHERE Key IS NOT NULL;
CREATE INDEX IF NOT EXISTS ix_Contacts_PersonID ON Contacts(PersonID);
CREATE INDEX IF NOT EXISTS ix_Contacts_TrashedAt ON Contacts(TrashedAt);
CREATE TRIGGER IF NOT EXISTS trg_Contacts_updated AFTER UPDATE ON Contacts FOR EACH ROW WHEN NEW.UpdatedAt = OLD.UpdatedAt
BEGIN UPDATE Contacts SET UpdatedAt = (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER)) WHERE ID = NEW.ID; END;
