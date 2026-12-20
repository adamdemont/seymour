-- From commons 1.18.1: PersonCertifications. Edit before applying if this app needs something different.

-- PersonCertifications (Education)
CREATE TABLE IF NOT EXISTS PersonCertifications (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  PersonID INTEGER NOT NULL REFERENCES People(ID),
  CertificationID INTEGER NOT NULL REFERENCES Certifications(ID),
  Status TEXT NOT NULL DEFAULT 'In Progress',
  CredentialID TEXT,
  IssueDate TEXT,
  ExpirationDate TEXT,
  CredentialURL TEXT,
  Key TEXT,
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER))
);
CREATE UNIQUE INDEX IF NOT EXISTS ux_PersonCertifications_Key ON PersonCertifications(Key) WHERE Key IS NOT NULL;
CREATE INDEX IF NOT EXISTS ix_PersonCertifications_PersonID ON PersonCertifications(PersonID);
CREATE INDEX IF NOT EXISTS ix_PersonCertifications_CertificationID ON PersonCertifications(CertificationID);
CREATE INDEX IF NOT EXISTS ix_PersonCertifications_TrashedAt ON PersonCertifications(TrashedAt);
CREATE TRIGGER IF NOT EXISTS trg_PersonCertifications_updated AFTER UPDATE ON PersonCertifications FOR EACH ROW WHEN NEW.UpdatedAt = OLD.UpdatedAt
BEGIN UPDATE PersonCertifications SET UpdatedAt = (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER)) WHERE ID = NEW.ID; END;
