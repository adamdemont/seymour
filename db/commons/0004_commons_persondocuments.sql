-- From commons 1.17.0: PersonDocuments. Edit before applying if this app needs something different.

-- PersonDocuments (Personal Documents). Left out until their tables are added: UserID, IssuingCountryID, IssuingStateID, IssuerOrganizationID, StorageLocationID
CREATE TABLE IF NOT EXISTS PersonDocuments (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  PersonID INTEGER NOT NULL REFERENCES People(ID),
  Category TEXT NOT NULL,
  DocumentType TEXT NOT NULL,
  Name TEXT,
  IssuingPlaceKey TEXT,
  DocumentLastFour TEXT,
  IssueDate TEXT,
  ExpirationDate TEXT,
  RenewalLeadDays INTEGER,
  RenewalURL TEXT,
  KeptAt TEXT,
  Status TEXT,
  Notes TEXT,
  Key TEXT,
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER)),
  CHECK (DocumentLastFour IS NULL OR length(DocumentLastFour) <= 4),
  CHECK (RenewalLeadDays IS NULL OR RenewalLeadDays >= 0)
);
CREATE UNIQUE INDEX IF NOT EXISTS ux_PersonDocuments_Key ON PersonDocuments(Key) WHERE Key IS NOT NULL;
CREATE INDEX IF NOT EXISTS ix_PersonDocuments_PersonID ON PersonDocuments(PersonID);
CREATE INDEX IF NOT EXISTS ix_PersonDocuments_ExpirationDate ON PersonDocuments(ExpirationDate);
CREATE INDEX IF NOT EXISTS ix_PersonDocuments_TrashedAt ON PersonDocuments(TrashedAt);
CREATE TRIGGER IF NOT EXISTS trg_PersonDocuments_updated AFTER UPDATE ON PersonDocuments FOR EACH ROW WHEN NEW.UpdatedAt = OLD.UpdatedAt
BEGIN UPDATE PersonDocuments SET UpdatedAt = (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER)) WHERE ID = NEW.ID; END;
