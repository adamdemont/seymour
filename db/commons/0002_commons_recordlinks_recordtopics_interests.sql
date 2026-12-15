-- Seymour: reference only, never applied (docs/commons.md). Adapted into db/v2/schema.sql: STRICT, Key NOT NULL UNIQUE, Categories for topics.
-- From commons 1.16.0: RecordLinks, RecordTopics, Interests. Edit before applying if this app needs something different.

-- RecordLinks (Content)
CREATE TABLE IF NOT EXISTS RecordLinks (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  FromEntityType TEXT NOT NULL,
  FromEntityID INTEGER,
  FromEntityKey TEXT,
  ToEntityType TEXT NOT NULL,
  ToEntityID INTEGER,
  ToEntityKey TEXT,
  RelationType TEXT NOT NULL,
  Note TEXT,
  Key TEXT,
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER)),
  CHECK (((FromEntityID IS NOT NULL) + (FromEntityKey IS NOT NULL)) = 1),
  CHECK (((ToEntityID IS NOT NULL) + (ToEntityKey IS NOT NULL)) = 1)
);
CREATE UNIQUE INDEX IF NOT EXISTS ux_RecordLinks_Key ON RecordLinks(Key) WHERE Key IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS ux_RecordLinks_FromEntityType_FromEntityID_ToEntityType_ToEntityID_RelationType ON RecordLinks(FromEntityType, FromEntityID, ToEntityType, ToEntityID, RelationType) WHERE FromEntityType IS NOT NULL AND FromEntityID IS NOT NULL AND ToEntityType IS NOT NULL AND ToEntityID IS NOT NULL AND RelationType IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS ux_RecordLinks_FromEntityType_FromEntityKey_ToEntityType_ToEntityID_RelationType ON RecordLinks(FromEntityType, FromEntityKey, ToEntityType, ToEntityID, RelationType) WHERE FromEntityType IS NOT NULL AND FromEntityKey IS NOT NULL AND ToEntityType IS NOT NULL AND ToEntityID IS NOT NULL AND RelationType IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS ux_RecordLinks_FromEntityType_FromEntityID_ToEntityType_ToEntityKey_RelationType ON RecordLinks(FromEntityType, FromEntityID, ToEntityType, ToEntityKey, RelationType) WHERE FromEntityType IS NOT NULL AND FromEntityID IS NOT NULL AND ToEntityType IS NOT NULL AND ToEntityKey IS NOT NULL AND RelationType IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS ux_RecordLinks_FromEntityType_FromEntityKey_ToEntityType_ToEntityKey_RelationType ON RecordLinks(FromEntityType, FromEntityKey, ToEntityType, ToEntityKey, RelationType) WHERE FromEntityType IS NOT NULL AND FromEntityKey IS NOT NULL AND ToEntityType IS NOT NULL AND ToEntityKey IS NOT NULL AND RelationType IS NOT NULL;
CREATE INDEX IF NOT EXISTS ix_RecordLinks_ToEntityType_ToEntityID ON RecordLinks(ToEntityType, ToEntityID);
CREATE INDEX IF NOT EXISTS ix_RecordLinks_ToEntityType_ToEntityKey ON RecordLinks(ToEntityType, ToEntityKey);
CREATE INDEX IF NOT EXISTS ix_RecordLinks_TrashedAt ON RecordLinks(TrashedAt);
CREATE TRIGGER IF NOT EXISTS trg_RecordLinks_updated AFTER UPDATE ON RecordLinks FOR EACH ROW WHEN NEW.UpdatedAt = OLD.UpdatedAt
BEGIN UPDATE RecordLinks SET UpdatedAt = (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER)) WHERE ID = NEW.ID; END;

-- RecordTopics (Taxonomy). Left out until their tables are added: TopicID
CREATE TABLE IF NOT EXISTS RecordTopics (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  EntityType TEXT NOT NULL,
  EntityID INTEGER,
  EntityKey TEXT,
  CategoryID INTEGER REFERENCES Categories(ID),
  IsPrimary BOOLEAN NOT NULL DEFAULT 0 CHECK (IsPrimary IN (0, 1)),
  Key TEXT,
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER)),
  CHECK (((EntityID IS NOT NULL) + (EntityKey IS NOT NULL)) = 1)
);
CREATE UNIQUE INDEX IF NOT EXISTS ux_RecordTopics_Key ON RecordTopics(Key) WHERE Key IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS ux_RecordTopics_EntityType_EntityID_CategoryID ON RecordTopics(EntityType, EntityID, CategoryID) WHERE EntityType IS NOT NULL AND EntityID IS NOT NULL AND CategoryID IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS ux_RecordTopics_EntityType_EntityKey_CategoryID ON RecordTopics(EntityType, EntityKey, CategoryID) WHERE EntityType IS NOT NULL AND EntityKey IS NOT NULL AND CategoryID IS NOT NULL;
CREATE INDEX IF NOT EXISTS ix_RecordTopics_CategoryID ON RecordTopics(CategoryID);
CREATE INDEX IF NOT EXISTS ix_RecordTopics_TrashedAt ON RecordTopics(TrashedAt);
CREATE TRIGGER IF NOT EXISTS trg_RecordTopics_updated AFTER UPDATE ON RecordTopics FOR EACH ROW WHEN NEW.UpdatedAt = OLD.UpdatedAt
BEGIN UPDATE RecordTopics SET UpdatedAt = (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER)) WHERE ID = NEW.ID; END;

-- Interests (Taxonomy). Left out until their tables are added: UserID, TopicID
CREATE TABLE IF NOT EXISTS Interests (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Name TEXT NOT NULL,
  CategoryID INTEGER REFERENCES Categories(ID),
  Keywords TEXT,
  IsFollowing BOOLEAN NOT NULL DEFAULT 1 CHECK (IsFollowing IN (0, 1)),
  SortOrder INTEGER,
  Key TEXT,
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER))
);
CREATE UNIQUE INDEX IF NOT EXISTS ux_Interests_Key ON Interests(Key) WHERE Key IS NOT NULL;
CREATE INDEX IF NOT EXISTS ix_Interests_CategoryID ON Interests(CategoryID);
CREATE INDEX IF NOT EXISTS ix_Interests_TrashedAt ON Interests(TrashedAt);
CREATE TRIGGER IF NOT EXISTS trg_Interests_updated AFTER UPDATE ON Interests FOR EACH ROW WHEN NEW.UpdatedAt = OLD.UpdatedAt
BEGIN UPDATE Interests SET UpdatedAt = (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER)) WHERE ID = NEW.ID; END;
