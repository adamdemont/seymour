-- From commons 1.18.1: PersonOrganizations. Edit before applying if this app needs something different.

-- PersonOrganizations (People). Left out until their tables are added: EstablishmentID, DepartmentID
CREATE TABLE IF NOT EXISTS PersonOrganizations (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  PersonID INTEGER NOT NULL REFERENCES People(ID),
  OrganizationID INTEGER NOT NULL REFERENCES Organizations(ID),
  JobTitle TEXT,
  EmploymentType TEXT,
  Description TEXT,
  StartDate TEXT,
  EndDate TEXT,
  Key TEXT,
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER))
);
CREATE UNIQUE INDEX IF NOT EXISTS ux_PersonOrganizations_Key ON PersonOrganizations(Key) WHERE Key IS NOT NULL;
CREATE INDEX IF NOT EXISTS ix_PersonOrganizations_PersonID ON PersonOrganizations(PersonID);
CREATE INDEX IF NOT EXISTS ix_PersonOrganizations_OrganizationID ON PersonOrganizations(OrganizationID);
CREATE INDEX IF NOT EXISTS ix_PersonOrganizations_TrashedAt ON PersonOrganizations(TrashedAt);
CREATE TRIGGER IF NOT EXISTS trg_PersonOrganizations_updated AFTER UPDATE ON PersonOrganizations FOR EACH ROW WHEN NEW.UpdatedAt = OLD.UpdatedAt
BEGIN UPDATE PersonOrganizations SET UpdatedAt = (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER)) WHERE ID = NEW.ID; END;
