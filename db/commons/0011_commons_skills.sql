-- From commons 1.18.1: Skills. Edit before applying if this app needs something different.

-- Skills (Education)
CREATE TABLE IF NOT EXISTS Skills (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  ParentID INTEGER REFERENCES Skills(ID),
  Name TEXT NOT NULL,
  SkillType TEXT,
  Description TEXT,
  Key TEXT,
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER))
);
CREATE UNIQUE INDEX IF NOT EXISTS ux_Skills_Key ON Skills(Key) WHERE Key IS NOT NULL;
CREATE INDEX IF NOT EXISTS ix_Skills_ParentID ON Skills(ParentID);
CREATE INDEX IF NOT EXISTS ix_Skills_TrashedAt ON Skills(TrashedAt);
CREATE TRIGGER IF NOT EXISTS trg_Skills_updated AFTER UPDATE ON Skills FOR EACH ROW WHEN NEW.UpdatedAt = OLD.UpdatedAt
BEGIN UPDATE Skills SET UpdatedAt = (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER)) WHERE ID = NEW.ID; END;
