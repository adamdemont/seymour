-- From commons 1.18.1: ListItems. Edit before applying if this app needs something different.

-- ListItems (Content)
CREATE TABLE IF NOT EXISTS ListItems (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  ListID INTEGER NOT NULL REFERENCES Lists(ID),
  EntityType TEXT,
  EntityID INTEGER,
  EntityKey TEXT,
  Text TEXT,
  SortOrder INTEGER,
  IsChecked BOOLEAN NOT NULL DEFAULT 0 CHECK (IsChecked IN (0, 1)),
  Notes TEXT,
  Key TEXT,
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER)),
  CHECK (((EntityID IS NOT NULL) + (Text IS NOT NULL)) <= 1),
  CHECK (((EntityID IS NOT NULL) + (EntityKey IS NOT NULL)) <= 1)
);
CREATE UNIQUE INDEX IF NOT EXISTS ux_ListItems_Key ON ListItems(Key) WHERE Key IS NOT NULL;
CREATE INDEX IF NOT EXISTS ix_ListItems_ListID ON ListItems(ListID);
CREATE INDEX IF NOT EXISTS ix_ListItems_TrashedAt ON ListItems(TrashedAt);
CREATE TRIGGER IF NOT EXISTS trg_ListItems_updated AFTER UPDATE ON ListItems FOR EACH ROW WHEN NEW.UpdatedAt = OLD.UpdatedAt
BEGIN UPDATE ListItems SET UpdatedAt = (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER)) WHERE ID = NEW.ID; END;
