-- From commons 1.18.1: Lists. Edit before applying if this app needs something different.

-- Lists (Content). Left out until their tables are added: UserID
CREATE TABLE IF NOT EXISTS Lists (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Name TEXT NOT NULL,
  Description TEXT,
  ListType TEXT,
  Visibility TEXT NOT NULL DEFAULT 'Private',
  IsOrdered BOOLEAN NOT NULL DEFAULT 0 CHECK (IsOrdered IN (0, 1)),
  Key TEXT,
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER))
);
CREATE UNIQUE INDEX IF NOT EXISTS ux_Lists_Key ON Lists(Key) WHERE Key IS NOT NULL;
CREATE INDEX IF NOT EXISTS ix_Lists_TrashedAt ON Lists(TrashedAt);
CREATE TRIGGER IF NOT EXISTS trg_Lists_updated AFTER UPDATE ON Lists FOR EACH ROW WHEN NEW.UpdatedAt = OLD.UpdatedAt
BEGIN UPDATE Lists SET UpdatedAt = (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER)) WHERE ID = NEW.ID; END;
