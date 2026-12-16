-- From commons 1.22.1: HardwareCategories, HardwareModels, HardwareItems, OnlineAccounts, Websites, Domains. Edit before applying if this app needs something different.

-- HardwareCategories (Technology)
CREATE TABLE IF NOT EXISTS HardwareCategories (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  ParentID INTEGER REFERENCES HardwareCategories(ID),
  Name TEXT NOT NULL,
  Description TEXT,
  Key TEXT,
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER))
);
CREATE UNIQUE INDEX IF NOT EXISTS ux_HardwareCategories_Key ON HardwareCategories(Key) WHERE Key IS NOT NULL;
CREATE INDEX IF NOT EXISTS ix_HardwareCategories_ParentID ON HardwareCategories(ParentID);
CREATE INDEX IF NOT EXISTS ix_HardwareCategories_TrashedAt ON HardwareCategories(TrashedAt);
CREATE TRIGGER IF NOT EXISTS trg_HardwareCategories_updated AFTER UPDATE ON HardwareCategories FOR EACH ROW WHEN NEW.UpdatedAt = OLD.UpdatedAt
BEGIN UPDATE HardwareCategories SET UpdatedAt = (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER)) WHERE ID = NEW.ID; END;

-- HardwareModels (Technology)
CREATE TABLE IF NOT EXISTS HardwareModels (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  ManufacturerOrganizationID INTEGER NOT NULL REFERENCES Organizations(ID),
  BrandID INTEGER REFERENCES Brands(ID),
  HardwareCategoryID INTEGER NOT NULL REFERENCES HardwareCategories(ID),
  Name TEXT NOT NULL,
  ModelNumber TEXT,
  ReleaseDate TEXT,
  EndOfSupportDate TEXT,
  ProductURL TEXT,
  ManualURL TEXT,
  ImageURL TEXT,
  Description TEXT,
  Key TEXT,
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER))
);
CREATE UNIQUE INDEX IF NOT EXISTS ux_HardwareModels_Key ON HardwareModels(Key) WHERE Key IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS ux_HardwareModels_ManufacturerOrganizationID_ModelNumber ON HardwareModels(ManufacturerOrganizationID, ModelNumber) WHERE ManufacturerOrganizationID IS NOT NULL AND ModelNumber IS NOT NULL;
CREATE INDEX IF NOT EXISTS ix_HardwareModels_ManufacturerOrganizationID ON HardwareModels(ManufacturerOrganizationID);
CREATE INDEX IF NOT EXISTS ix_HardwareModels_BrandID ON HardwareModels(BrandID);
CREATE INDEX IF NOT EXISTS ix_HardwareModels_HardwareCategoryID ON HardwareModels(HardwareCategoryID);
CREATE INDEX IF NOT EXISTS ix_HardwareModels_TrashedAt ON HardwareModels(TrashedAt);
CREATE TRIGGER IF NOT EXISTS trg_HardwareModels_updated AFTER UPDATE ON HardwareModels FOR EACH ROW WHEN NEW.UpdatedAt = OLD.UpdatedAt
BEGIN UPDATE HardwareModels SET UpdatedAt = (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER)) WHERE ID = NEW.ID; END;

-- HardwareItems (Technology). Left out until their tables are added: UserID, NetworkID, EstablishmentID, AddressID
CREATE TABLE IF NOT EXISTS HardwareItems (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  HardwareModelID INTEGER NOT NULL REFERENCES HardwareModels(ID),
  ParentItemID INTEGER REFERENCES HardwareItems(ID),
  Name TEXT,
  SerialNumber TEXT,
  AssetTag TEXT,
  Status TEXT NOT NULL DEFAULT 'In Use',
  AssignedPersonID INTEGER REFERENCES People(ID),
  PurchaseDate TEXT,
  PurchasePrice DECIMAL(10,2),
  CurrencyCode TEXT,
  VendorOrganizationID INTEGER REFERENCES Organizations(ID),
  WarrantyEndDate TEXT,
  Hostname TEXT,
  IPAddress TEXT,
  MACAddress TEXT,
  Notes TEXT,
  Key TEXT,
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER))
);
CREATE UNIQUE INDEX IF NOT EXISTS ux_HardwareItems_Key ON HardwareItems(Key) WHERE Key IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS ux_HardwareItems_HardwareModelID_SerialNumber ON HardwareItems(HardwareModelID, SerialNumber) WHERE HardwareModelID IS NOT NULL AND SerialNumber IS NOT NULL;
CREATE INDEX IF NOT EXISTS ix_HardwareItems_HardwareModelID ON HardwareItems(HardwareModelID);
CREATE INDEX IF NOT EXISTS ix_HardwareItems_ParentItemID ON HardwareItems(ParentItemID);
CREATE INDEX IF NOT EXISTS ix_HardwareItems_AssignedPersonID ON HardwareItems(AssignedPersonID);
CREATE INDEX IF NOT EXISTS ix_HardwareItems_VendorOrganizationID ON HardwareItems(VendorOrganizationID);
CREATE INDEX IF NOT EXISTS ix_HardwareItems_TrashedAt ON HardwareItems(TrashedAt);
CREATE TRIGGER IF NOT EXISTS trg_HardwareItems_updated AFTER UPDATE ON HardwareItems FOR EACH ROW WHEN NEW.UpdatedAt = OLD.UpdatedAt
BEGIN UPDATE HardwareItems SET UpdatedAt = (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER)) WHERE ID = NEW.ID; END;

-- OnlineAccounts (Technology). Left out until their tables are added: UserID, ITServiceID
CREATE TABLE IF NOT EXISTS OnlineAccounts (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  OrganizationID INTEGER NOT NULL REFERENCES Organizations(ID),
  Username TEXT,
  LoginEmail TEXT,
  MFAEnabled BOOLEAN NOT NULL DEFAULT 0 CHECK (MFAEnabled IN (0, 1)),
  MFAMethod TEXT,
  PasswordManagerEntry TEXT,
  RecoveryEmail TEXT,
  LastPasswordChangeDate TEXT,
  Status TEXT NOT NULL DEFAULT 'Active',
  Notes TEXT,
  Key TEXT,
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER))
);
CREATE UNIQUE INDEX IF NOT EXISTS ux_OnlineAccounts_Key ON OnlineAccounts(Key) WHERE Key IS NOT NULL;
CREATE INDEX IF NOT EXISTS ix_OnlineAccounts_OrganizationID ON OnlineAccounts(OrganizationID);
CREATE INDEX IF NOT EXISTS ix_OnlineAccounts_TrashedAt ON OnlineAccounts(TrashedAt);
CREATE TRIGGER IF NOT EXISTS trg_OnlineAccounts_updated AFTER UPDATE ON OnlineAccounts FOR EACH ROW WHEN NEW.UpdatedAt = OLD.UpdatedAt
BEGIN UPDATE OnlineAccounts SET UpdatedAt = (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER)) WHERE ID = NEW.ID; END;

-- Domains (Technology). Left out until their tables are added: UserID
CREATE TABLE IF NOT EXISTS Domains (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Name TEXT NOT NULL UNIQUE,
  RegistrarOrganizationID INTEGER REFERENCES Organizations(ID),
  DNSProviderOrganizationID INTEGER REFERENCES Organizations(ID),
  RegisteredDate TEXT,
  ExpirationDate TEXT,
  IsAutoRenew BOOLEAN NOT NULL DEFAULT 1 CHECK (IsAutoRenew IN (0, 1)),
  Notes TEXT,
  Key TEXT,
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER))
);
CREATE UNIQUE INDEX IF NOT EXISTS ux_Domains_Key ON Domains(Key) WHERE Key IS NOT NULL;
CREATE INDEX IF NOT EXISTS ix_Domains_RegistrarOrganizationID ON Domains(RegistrarOrganizationID);
CREATE INDEX IF NOT EXISTS ix_Domains_DNSProviderOrganizationID ON Domains(DNSProviderOrganizationID);
CREATE INDEX IF NOT EXISTS ix_Domains_TrashedAt ON Domains(TrashedAt);
CREATE TRIGGER IF NOT EXISTS trg_Domains_updated AFTER UPDATE ON Domains FOR EACH ROW WHEN NEW.UpdatedAt = OLD.UpdatedAt
BEGIN UPDATE Domains SET UpdatedAt = (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER)) WHERE ID = NEW.ID; END;

-- Websites (Technology). Left out until their tables are added: UserID, HostingSubscriptionID, RepositoryID
CREATE TABLE IF NOT EXISTS Websites (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Name TEXT NOT NULL,
  URL TEXT NOT NULL UNIQUE,
  DomainID INTEGER REFERENCES Domains(ID),
  Status TEXT NOT NULL DEFAULT 'In Development',
  LaunchedDate TEXT,
  Notes TEXT,
  Key TEXT,
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER))
);
CREATE UNIQUE INDEX IF NOT EXISTS ux_Websites_Key ON Websites(Key) WHERE Key IS NOT NULL;
CREATE INDEX IF NOT EXISTS ix_Websites_DomainID ON Websites(DomainID);
CREATE INDEX IF NOT EXISTS ix_Websites_TrashedAt ON Websites(TrashedAt);
CREATE TRIGGER IF NOT EXISTS trg_Websites_updated AFTER UPDATE ON Websites FOR EACH ROW WHEN NEW.UpdatedAt = OLD.UpdatedAt
BEGIN UPDATE Websites SET UpdatedAt = (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER)) WHERE ID = NEW.ID; END;
