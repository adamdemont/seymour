-- From commons 1.20.0: VehicleMakes, VehicleModels, Vehicles, OdometerReadings, ServiceRecords, ServiceReminders, FuelLogs, VehicleRegistrations. Edit before applying if this app needs something different.

-- VehicleMakes (Vehicles)
CREATE TABLE IF NOT EXISTS VehicleMakes (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  OrganizationID INTEGER REFERENCES Organizations(ID),
  Name TEXT NOT NULL UNIQUE,
  Key TEXT,
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER))
);
CREATE UNIQUE INDEX IF NOT EXISTS ux_VehicleMakes_Key ON VehicleMakes(Key) WHERE Key IS NOT NULL;
CREATE INDEX IF NOT EXISTS ix_VehicleMakes_OrganizationID ON VehicleMakes(OrganizationID);
CREATE INDEX IF NOT EXISTS ix_VehicleMakes_TrashedAt ON VehicleMakes(TrashedAt);
CREATE TRIGGER IF NOT EXISTS trg_VehicleMakes_updated AFTER UPDATE ON VehicleMakes FOR EACH ROW WHEN NEW.UpdatedAt = OLD.UpdatedAt
BEGIN UPDATE VehicleMakes SET UpdatedAt = (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER)) WHERE ID = NEW.ID; END;

-- VehicleModels (Vehicles)
CREATE TABLE IF NOT EXISTS VehicleModels (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  VehicleMakeID INTEGER NOT NULL REFERENCES VehicleMakes(ID),
  Name TEXT NOT NULL,
  VehicleType TEXT NOT NULL,
  FirstYear INTEGER,
  LastYear INTEGER,
  Key TEXT,
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER)),
  UNIQUE (VehicleMakeID, Name)
);
CREATE UNIQUE INDEX IF NOT EXISTS ux_VehicleModels_Key ON VehicleModels(Key) WHERE Key IS NOT NULL;
CREATE INDEX IF NOT EXISTS ix_VehicleModels_VehicleMakeID ON VehicleModels(VehicleMakeID);
CREATE INDEX IF NOT EXISTS ix_VehicleModels_TrashedAt ON VehicleModels(TrashedAt);
CREATE TRIGGER IF NOT EXISTS trg_VehicleModels_updated AFTER UPDATE ON VehicleModels FOR EACH ROW WHEN NEW.UpdatedAt = OLD.UpdatedAt
BEGIN UPDATE VehicleModels SET UpdatedAt = (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER)) WHERE ID = NEW.ID; END;

-- Vehicles (Vehicles). Left out until their tables are added: UserID, PlateStateID, AssetID
CREATE TABLE IF NOT EXISTS Vehicles (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  VehicleModelID INTEGER REFERENCES VehicleModels(ID),
  ModelYear INTEGER,
  Trim TEXT,
  Nickname TEXT,
  VIN TEXT,
  Color TEXT,
  LicensePlate TEXT,
  FuelType TEXT,
  PurchaseDate TEXT,
  PurchaseMileage INTEGER,
  Status TEXT NOT NULL DEFAULT 'Active',
  Key TEXT,
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER))
);
CREATE UNIQUE INDEX IF NOT EXISTS ux_Vehicles_VIN ON Vehicles(VIN) WHERE VIN IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS ux_Vehicles_Key ON Vehicles(Key) WHERE Key IS NOT NULL;
CREATE INDEX IF NOT EXISTS ix_Vehicles_VehicleModelID ON Vehicles(VehicleModelID);
CREATE INDEX IF NOT EXISTS ix_Vehicles_TrashedAt ON Vehicles(TrashedAt);
CREATE TRIGGER IF NOT EXISTS trg_Vehicles_updated AFTER UPDATE ON Vehicles FOR EACH ROW WHEN NEW.UpdatedAt = OLD.UpdatedAt
BEGIN UPDATE Vehicles SET UpdatedAt = (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER)) WHERE ID = NEW.ID; END;

-- OdometerReadings (Vehicles)
CREATE TABLE IF NOT EXISTS OdometerReadings (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  VehicleID INTEGER NOT NULL REFERENCES Vehicles(ID),
  ReadingDate TEXT NOT NULL,
  Odometer INTEGER NOT NULL,
  Key TEXT,
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER))
);
CREATE UNIQUE INDEX IF NOT EXISTS ux_OdometerReadings_Key ON OdometerReadings(Key) WHERE Key IS NOT NULL;
CREATE INDEX IF NOT EXISTS ix_OdometerReadings_VehicleID ON OdometerReadings(VehicleID);
CREATE INDEX IF NOT EXISTS ix_OdometerReadings_TrashedAt ON OdometerReadings(TrashedAt);
CREATE TRIGGER IF NOT EXISTS trg_OdometerReadings_updated AFTER UPDATE ON OdometerReadings FOR EACH ROW WHEN NEW.UpdatedAt = OLD.UpdatedAt
BEGIN UPDATE OdometerReadings SET UpdatedAt = (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER)) WHERE ID = NEW.ID; END;

-- ServiceRecords (Vehicles). Left out until their tables are added: ProviderEstablishmentID, TransactionID
CREATE TABLE IF NOT EXISTS ServiceRecords (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  VehicleID INTEGER NOT NULL REFERENCES Vehicles(ID),
  ServiceDate TEXT NOT NULL,
  Odometer INTEGER,
  ServiceType TEXT NOT NULL,
  Description TEXT,
  Cost DECIMAL(10,2),
  CurrencyCode TEXT,
  NextDueMileage INTEGER,
  NextDueDate TEXT,
  ReceiptURL TEXT,
  Key TEXT,
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER))
);
CREATE UNIQUE INDEX IF NOT EXISTS ux_ServiceRecords_Key ON ServiceRecords(Key) WHERE Key IS NOT NULL;
CREATE INDEX IF NOT EXISTS ix_ServiceRecords_VehicleID ON ServiceRecords(VehicleID);
CREATE INDEX IF NOT EXISTS ix_ServiceRecords_TrashedAt ON ServiceRecords(TrashedAt);
CREATE TRIGGER IF NOT EXISTS trg_ServiceRecords_updated AFTER UPDATE ON ServiceRecords FOR EACH ROW WHEN NEW.UpdatedAt = OLD.UpdatedAt
BEGIN UPDATE ServiceRecords SET UpdatedAt = (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER)) WHERE ID = NEW.ID; END;

-- ServiceReminders (Vehicles)
CREATE TABLE IF NOT EXISTS ServiceReminders (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  VehicleID INTEGER NOT NULL REFERENCES Vehicles(ID),
  ServiceType TEXT NOT NULL,
  IntervalMiles INTEGER,
  IntervalMonths INTEGER,
  LastDoneDate TEXT,
  LastDoneOdometer INTEGER,
  IsActive BOOLEAN NOT NULL DEFAULT 1 CHECK (IsActive IN (0, 1)),
  Key TEXT,
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER))
);
CREATE UNIQUE INDEX IF NOT EXISTS ux_ServiceReminders_Key ON ServiceReminders(Key) WHERE Key IS NOT NULL;
CREATE INDEX IF NOT EXISTS ix_ServiceReminders_VehicleID ON ServiceReminders(VehicleID);
CREATE INDEX IF NOT EXISTS ix_ServiceReminders_TrashedAt ON ServiceReminders(TrashedAt);
CREATE TRIGGER IF NOT EXISTS trg_ServiceReminders_updated AFTER UPDATE ON ServiceReminders FOR EACH ROW WHEN NEW.UpdatedAt = OLD.UpdatedAt
BEGIN UPDATE ServiceReminders SET UpdatedAt = (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER)) WHERE ID = NEW.ID; END;

-- FuelLogs (Vehicles). Left out until their tables are added: EstablishmentID, TransactionID
CREATE TABLE IF NOT EXISTS FuelLogs (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  VehicleID INTEGER NOT NULL REFERENCES Vehicles(ID),
  FilledAt INTEGER NOT NULL DEFAULT (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER)),
  Odometer INTEGER,
  Gallons DECIMAL(7,3),
  EnergyKWh DECIMAL(8,3),
  PricePerUnit DECIMAL(7,3),
  TotalCost DECIMAL(8,2),
  IsFullTank BOOLEAN NOT NULL DEFAULT 1 CHECK (IsFullTank IN (0, 1)),
  Key TEXT,
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER))
);
CREATE UNIQUE INDEX IF NOT EXISTS ux_FuelLogs_Key ON FuelLogs(Key) WHERE Key IS NOT NULL;
CREATE INDEX IF NOT EXISTS ix_FuelLogs_VehicleID ON FuelLogs(VehicleID);
CREATE INDEX IF NOT EXISTS ix_FuelLogs_TrashedAt ON FuelLogs(TrashedAt);
CREATE TRIGGER IF NOT EXISTS trg_FuelLogs_updated AFTER UPDATE ON FuelLogs FOR EACH ROW WHEN NEW.UpdatedAt = OLD.UpdatedAt
BEGIN UPDATE FuelLogs SET UpdatedAt = (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER)) WHERE ID = NEW.ID; END;

-- VehicleRegistrations (Vehicles). Left out until their tables are added: StateID
CREATE TABLE IF NOT EXISTS VehicleRegistrations (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  VehicleID INTEGER NOT NULL REFERENCES Vehicles(ID),
  RegistrationType TEXT NOT NULL DEFAULT 'Registration',
  IssueDate TEXT,
  ExpirationDate TEXT,
  Cost DECIMAL(8,2),
  DocumentURL TEXT,
  Key TEXT,
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER))
);
CREATE UNIQUE INDEX IF NOT EXISTS ux_VehicleRegistrations_Key ON VehicleRegistrations(Key) WHERE Key IS NOT NULL;
CREATE INDEX IF NOT EXISTS ix_VehicleRegistrations_VehicleID ON VehicleRegistrations(VehicleID);
CREATE INDEX IF NOT EXISTS ix_VehicleRegistrations_TrashedAt ON VehicleRegistrations(TrashedAt);
CREATE TRIGGER IF NOT EXISTS trg_VehicleRegistrations_updated AFTER UPDATE ON VehicleRegistrations FOR EACH ROW WHEN NEW.UpdatedAt = OLD.UpdatedAt
BEGIN UPDATE VehicleRegistrations SET UpdatedAt = (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER)) WHERE ID = NEW.ID; END;
