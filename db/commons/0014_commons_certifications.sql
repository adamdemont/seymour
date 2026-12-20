-- From commons 1.18.1: Certifications. Edit before applying if this app needs something different.

-- Certifications (Education)
CREATE TABLE IF NOT EXISTS Certifications (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  IssuingOrganizationID INTEGER NOT NULL REFERENCES Organizations(ID),
  Name TEXT NOT NULL,
  Description TEXT,
  ValidityMonths INTEGER,
  CertificationURL TEXT,
  Abbreviation TEXT,
  Level TEXT,
  Status TEXT NOT NULL DEFAULT 'Active',
  RetiresOn TEXT,
  ReplacedByCertificationID INTEGER REFERENCES Certifications(ID),
  IsVendorNeutral BOOLEAN CHECK (IsVendorNeutral IN (0, 1)),
  ExamCount INTEGER,
  Cost DECIMAL(10,2),
  CurrencyCode TEXT,
  RenewalPolicy TEXT,
  Key TEXT,
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER)),
  UNIQUE (IssuingOrganizationID, Name),
  CHECK (ReplacedByCertificationID IS NULL OR ReplacedByCertificationID <> ID)
);
CREATE UNIQUE INDEX IF NOT EXISTS ux_Certifications_Key ON Certifications(Key) WHERE Key IS NOT NULL;
CREATE INDEX IF NOT EXISTS ix_Certifications_IssuingOrganizationID ON Certifications(IssuingOrganizationID);
CREATE INDEX IF NOT EXISTS ix_Certifications_ReplacedByCertificationID ON Certifications(ReplacedByCertificationID);
CREATE INDEX IF NOT EXISTS ix_Certifications_TrashedAt ON Certifications(TrashedAt);
CREATE TRIGGER IF NOT EXISTS trg_Certifications_updated AFTER UPDATE ON Certifications FOR EACH ROW WHEN NEW.UpdatedAt = OLD.UpdatedAt
BEGIN UPDATE Certifications SET UpdatedAt = (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER)) WHERE ID = NEW.ID; END;
