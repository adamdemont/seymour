-- From commons 1.21.0: Homes, Appliances, MaintenanceSchedules, MaintenanceLogs. Edit before applying if this app needs something different.

-- Homes (Home). Left out until their tables are added: UserID, AddressID, AssetID
CREATE TABLE IF NOT EXISTS Homes (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Name TEXT NOT NULL,
  HomeType TEXT,
  Ownership TEXT,
  YearBuilt INTEGER,
  SquareFeet INTEGER,
  Bedrooms DECIMAL(3,1),
  Bathrooms DECIMAL(3,1),
  MoveInDate TEXT,
  MoveOutDate TEXT,
  Key TEXT,
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER))
);
CREATE UNIQUE INDEX IF NOT EXISTS ux_Homes_Key ON Homes(Key) WHERE Key IS NOT NULL;
CREATE INDEX IF NOT EXISTS ix_Homes_TrashedAt ON Homes(TrashedAt);
CREATE TRIGGER IF NOT EXISTS trg_Homes_updated AFTER UPDATE ON Homes FOR EACH ROW WHEN NEW.UpdatedAt = OLD.UpdatedAt
BEGIN UPDATE Homes SET UpdatedAt = (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER)) WHERE ID = NEW.ID; END;

-- Appliances (Home). Left out until their tables are added: RoomID, BelongingID, BrandID
CREATE TABLE IF NOT EXISTS Appliances (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  HomeID INTEGER NOT NULL REFERENCES Homes(ID),
  ApplianceType TEXT NOT NULL,
  ModelNumber TEXT,
  SerialNumber TEXT,
  InstalledDate TEXT,
  ManualURL TEXT,
  FilterSize TEXT,
  Notes TEXT,
  Key TEXT,
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER))
);
CREATE UNIQUE INDEX IF NOT EXISTS ux_Appliances_Key ON Appliances(Key) WHERE Key IS NOT NULL;
CREATE INDEX IF NOT EXISTS ix_Appliances_HomeID ON Appliances(HomeID);
CREATE INDEX IF NOT EXISTS ix_Appliances_TrashedAt ON Appliances(TrashedAt);
CREATE TRIGGER IF NOT EXISTS trg_Appliances_updated AFTER UPDATE ON Appliances FOR EACH ROW WHEN NEW.UpdatedAt = OLD.UpdatedAt
BEGIN UPDATE Appliances SET UpdatedAt = (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER)) WHERE ID = NEW.ID; END;

-- MaintenanceSchedules (Home)
CREATE TABLE IF NOT EXISTS MaintenanceSchedules (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  HomeID INTEGER NOT NULL REFERENCES Homes(ID),
  ApplianceID INTEGER REFERENCES Appliances(ID),
  Name TEXT NOT NULL,
  IntervalDays INTEGER NOT NULL,
  LastDoneDate TEXT,
  NextDueDate TEXT,
  Instructions TEXT,
  IsActive BOOLEAN NOT NULL DEFAULT 1 CHECK (IsActive IN (0, 1)),
  Key TEXT,
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER))
);
CREATE UNIQUE INDEX IF NOT EXISTS ux_MaintenanceSchedules_Key ON MaintenanceSchedules(Key) WHERE Key IS NOT NULL;
CREATE INDEX IF NOT EXISTS ix_MaintenanceSchedules_HomeID ON MaintenanceSchedules(HomeID);
CREATE INDEX IF NOT EXISTS ix_MaintenanceSchedules_ApplianceID ON MaintenanceSchedules(ApplianceID);
CREATE INDEX IF NOT EXISTS ix_MaintenanceSchedules_TrashedAt ON MaintenanceSchedules(TrashedAt);
CREATE TRIGGER IF NOT EXISTS trg_MaintenanceSchedules_updated AFTER UPDATE ON MaintenanceSchedules FOR EACH ROW WHEN NEW.UpdatedAt = OLD.UpdatedAt
BEGIN UPDATE MaintenanceSchedules SET UpdatedAt = (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER)) WHERE ID = NEW.ID; END;

-- MaintenanceLogs (Home). Left out until their tables are added: TransactionID
CREATE TABLE IF NOT EXISTS MaintenanceLogs (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  HomeID INTEGER NOT NULL REFERENCES Homes(ID),
  ApplianceID INTEGER REFERENCES Appliances(ID),
  MaintenanceScheduleID INTEGER REFERENCES MaintenanceSchedules(ID),
  Description TEXT NOT NULL,
  DoneDate TEXT NOT NULL,
  ProviderOrganizationID INTEGER REFERENCES Organizations(ID),
  Cost DECIMAL(10,2),
  CurrencyCode TEXT,
  Notes TEXT,
  Key TEXT,
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER))
);
CREATE UNIQUE INDEX IF NOT EXISTS ux_MaintenanceLogs_Key ON MaintenanceLogs(Key) WHERE Key IS NOT NULL;
CREATE INDEX IF NOT EXISTS ix_MaintenanceLogs_HomeID ON MaintenanceLogs(HomeID);
CREATE INDEX IF NOT EXISTS ix_MaintenanceLogs_ApplianceID ON MaintenanceLogs(ApplianceID);
CREATE INDEX IF NOT EXISTS ix_MaintenanceLogs_MaintenanceScheduleID ON MaintenanceLogs(MaintenanceScheduleID);
CREATE INDEX IF NOT EXISTS ix_MaintenanceLogs_ProviderOrganizationID ON MaintenanceLogs(ProviderOrganizationID);
CREATE INDEX IF NOT EXISTS ix_MaintenanceLogs_TrashedAt ON MaintenanceLogs(TrashedAt);
CREATE TRIGGER IF NOT EXISTS trg_MaintenanceLogs_updated AFTER UPDATE ON MaintenanceLogs FOR EACH ROW WHEN NEW.UpdatedAt = OLD.UpdatedAt
BEGIN UPDATE MaintenanceLogs SET UpdatedAt = (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER)) WHERE ID = NEW.ID; END;
