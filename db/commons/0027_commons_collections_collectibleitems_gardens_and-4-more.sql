-- From commons 1.22.1: Collections, CollectibleItems, Gardens, PlantSpecies, Plantings, PlantCareSchedules, PlantCareLogs. Edit before applying if this app needs something different.

-- Collections (Collections). Left out until their tables are added: UserID
CREATE TABLE IF NOT EXISTS Collections (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Name TEXT NOT NULL,
  CollectionType TEXT,
  Description TEXT,
  Key TEXT,
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER))
);
CREATE UNIQUE INDEX IF NOT EXISTS ux_Collections_Key ON Collections(Key) WHERE Key IS NOT NULL;
CREATE INDEX IF NOT EXISTS ix_Collections_TrashedAt ON Collections(TrashedAt);
CREATE TRIGGER IF NOT EXISTS trg_Collections_updated AFTER UPDATE ON Collections FOR EACH ROW WHEN NEW.UpdatedAt = OLD.UpdatedAt
BEGIN UPDATE Collections SET UpdatedAt = (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER)) WHERE ID = NEW.ID; END;

-- CollectibleItems (Collections). Left out until their tables are added: UserID, AssetID
CREATE TABLE IF NOT EXISTS CollectibleItems (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  CollectionID INTEGER REFERENCES Collections(ID),
  Name TEXT NOT NULL,
  Category TEXT,
  BrandID INTEGER REFERENCES Brands(ID),
  Year INTEGER,
  Edition TEXT,
  Identifier TEXT,
  Condition TEXT,
  Grade TEXT,
  GradingCompany TEXT,
  Quantity INTEGER NOT NULL DEFAULT 1,
  StorageLocation TEXT,
  Status TEXT NOT NULL DEFAULT 'Keeping',
  PhotoURL TEXT,
  Notes TEXT,
  Key TEXT,
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER))
);
CREATE UNIQUE INDEX IF NOT EXISTS ux_CollectibleItems_Key ON CollectibleItems(Key) WHERE Key IS NOT NULL;
CREATE INDEX IF NOT EXISTS ix_CollectibleItems_CollectionID ON CollectibleItems(CollectionID);
CREATE INDEX IF NOT EXISTS ix_CollectibleItems_BrandID ON CollectibleItems(BrandID);
CREATE INDEX IF NOT EXISTS ix_CollectibleItems_TrashedAt ON CollectibleItems(TrashedAt);
CREATE TRIGGER IF NOT EXISTS trg_CollectibleItems_updated AFTER UPDATE ON CollectibleItems FOR EACH ROW WHEN NEW.UpdatedAt = OLD.UpdatedAt
BEGIN UPDATE CollectibleItems SET UpdatedAt = (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER)) WHERE ID = NEW.ID; END;

-- Gardens (Garden). Left out until their tables are added: UserID, AddressID
CREATE TABLE IF NOT EXISTS Gardens (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Name TEXT NOT NULL,
  GardenType TEXT,
  HardinessZone TEXT,
  Notes TEXT,
  Key TEXT,
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER))
);
CREATE UNIQUE INDEX IF NOT EXISTS ux_Gardens_Key ON Gardens(Key) WHERE Key IS NOT NULL;
CREATE INDEX IF NOT EXISTS ix_Gardens_TrashedAt ON Gardens(TrashedAt);
CREATE TRIGGER IF NOT EXISTS trg_Gardens_updated AFTER UPDATE ON Gardens FOR EACH ROW WHEN NEW.UpdatedAt = OLD.UpdatedAt
BEGIN UPDATE Gardens SET UpdatedAt = (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER)) WHERE ID = NEW.ID; END;

-- PlantSpecies (Garden)
CREATE TABLE IF NOT EXISTS PlantSpecies (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  CommonName TEXT NOT NULL,
  ScientificName TEXT,
  PlantType TEXT,
  Sunlight TEXT,
  WaterNeeds TEXT,
  HardinessZones TEXT,
  DaysToMaturity INTEGER,
  IsPerennial BOOLEAN CHECK (IsPerennial IN (0, 1)),
  IsToxicToPets BOOLEAN CHECK (IsToxicToPets IN (0, 1)),
  Notes TEXT,
  Key TEXT,
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER))
);
CREATE UNIQUE INDEX IF NOT EXISTS ux_PlantSpecies_Key ON PlantSpecies(Key) WHERE Key IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS ux_PlantSpecies_ScientificName ON PlantSpecies(ScientificName) WHERE ScientificName IS NOT NULL;
CREATE INDEX IF NOT EXISTS ix_PlantSpecies_TrashedAt ON PlantSpecies(TrashedAt);
CREATE TRIGGER IF NOT EXISTS trg_PlantSpecies_updated AFTER UPDATE ON PlantSpecies FOR EACH ROW WHEN NEW.UpdatedAt = OLD.UpdatedAt
BEGIN UPDATE PlantSpecies SET UpdatedAt = (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER)) WHERE ID = NEW.ID; END;

-- Plantings (Garden). Left out until their tables are added: GardenBedID
CREATE TABLE IF NOT EXISTS Plantings (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  GardenID INTEGER NOT NULL REFERENCES Gardens(ID),
  PlantSpeciesID INTEGER NOT NULL REFERENCES PlantSpecies(ID),
  Variety TEXT,
  Quantity INTEGER NOT NULL DEFAULT 1,
  StartMethod TEXT,
  PlantedDate TEXT,
  ExpectedHarvestDate TEXT,
  Status TEXT NOT NULL DEFAULT 'Growing',
  Nickname TEXT,
  Key TEXT,
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER))
);
CREATE UNIQUE INDEX IF NOT EXISTS ux_Plantings_Key ON Plantings(Key) WHERE Key IS NOT NULL;
CREATE INDEX IF NOT EXISTS ix_Plantings_GardenID ON Plantings(GardenID);
CREATE INDEX IF NOT EXISTS ix_Plantings_PlantSpeciesID ON Plantings(PlantSpeciesID);
CREATE INDEX IF NOT EXISTS ix_Plantings_TrashedAt ON Plantings(TrashedAt);
CREATE TRIGGER IF NOT EXISTS trg_Plantings_updated AFTER UPDATE ON Plantings FOR EACH ROW WHEN NEW.UpdatedAt = OLD.UpdatedAt
BEGIN UPDATE Plantings SET UpdatedAt = (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER)) WHERE ID = NEW.ID; END;

-- PlantCareSchedules (Garden)
CREATE TABLE IF NOT EXISTS PlantCareSchedules (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  PlantingID INTEGER NOT NULL REFERENCES Plantings(ID),
  CareType TEXT NOT NULL,
  IntervalDays INTEGER NOT NULL,
  NextDueDate TEXT,
  Key TEXT,
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER))
);
CREATE UNIQUE INDEX IF NOT EXISTS ux_PlantCareSchedules_Key ON PlantCareSchedules(Key) WHERE Key IS NOT NULL;
CREATE INDEX IF NOT EXISTS ix_PlantCareSchedules_PlantingID ON PlantCareSchedules(PlantingID);
CREATE INDEX IF NOT EXISTS ix_PlantCareSchedules_TrashedAt ON PlantCareSchedules(TrashedAt);
CREATE TRIGGER IF NOT EXISTS trg_PlantCareSchedules_updated AFTER UPDATE ON PlantCareSchedules FOR EACH ROW WHEN NEW.UpdatedAt = OLD.UpdatedAt
BEGIN UPDATE PlantCareSchedules SET UpdatedAt = (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER)) WHERE ID = NEW.ID; END;

-- PlantCareLogs (Garden)
CREATE TABLE IF NOT EXISTS PlantCareLogs (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  PlantingID INTEGER NOT NULL REFERENCES Plantings(ID),
  CareType TEXT NOT NULL,
  DoneAt INTEGER NOT NULL DEFAULT (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER)),
  Notes TEXT,
  PhotoURL TEXT,
  Key TEXT,
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER))
);
CREATE UNIQUE INDEX IF NOT EXISTS ux_PlantCareLogs_Key ON PlantCareLogs(Key) WHERE Key IS NOT NULL;
CREATE INDEX IF NOT EXISTS ix_PlantCareLogs_PlantingID ON PlantCareLogs(PlantingID);
CREATE INDEX IF NOT EXISTS ix_PlantCareLogs_TrashedAt ON PlantCareLogs(TrashedAt);
CREATE TRIGGER IF NOT EXISTS trg_PlantCareLogs_updated AFTER UPDATE ON PlantCareLogs FOR EACH ROW WHEN NEW.UpdatedAt = OLD.UpdatedAt
BEGIN UPDATE PlantCareLogs SET UpdatedAt = (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER)) WHERE ID = NEW.ID; END;
