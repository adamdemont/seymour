-- From commons 1.18.1: Organizations. Edit before applying if this app needs something different.

-- Organizations (Business). Left out until their tables are added: IndustryID
CREATE TABLE IF NOT EXISTS Organizations (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Key TEXT,
  WikidataID TEXT,
  ParentOrganizationID INTEGER REFERENCES Organizations(ID),
  Name TEXT NOT NULL,
  YearFounded INTEGER,
  StockTicker TEXT,
  EmployeeCount INTEGER,
  EmployeeCountYear INTEGER,
  WikipediaSlug TEXT,
  WebsiteURL TEXT,
  CareersURL TEXT,
  SupportURL TEXT,
  LinkedInSlug TEXT,
  LogoImageURL TEXT,
  OrganizationType TEXT,
  Slug TEXT,
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER)),
  CHECK (ParentOrganizationID IS NULL OR ParentOrganizationID <> ID)
);
CREATE UNIQUE INDEX IF NOT EXISTS ux_Organizations_Key ON Organizations(Key) WHERE Key IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS ux_Organizations_Slug ON Organizations(Slug) WHERE Slug IS NOT NULL;
CREATE INDEX IF NOT EXISTS ix_Organizations_ParentOrganizationID ON Organizations(ParentOrganizationID);
CREATE INDEX IF NOT EXISTS ix_Organizations_TrashedAt ON Organizations(TrashedAt);
CREATE TRIGGER IF NOT EXISTS trg_Organizations_updated AFTER UPDATE ON Organizations FOR EACH ROW WHEN NEW.UpdatedAt = OLD.UpdatedAt
BEGIN UPDATE Organizations SET UpdatedAt = (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER)) WHERE ID = NEW.ID; END;

-- Organizations arrived, so Feeds gets its link
ALTER TABLE Feeds ADD COLUMN OrganizationID INTEGER REFERENCES Organizations(ID);
CREATE INDEX IF NOT EXISTS ix_Feeds_OrganizationID ON Feeds(OrganizationID);

-- Organizations arrived, so PersonDocuments gets its link
ALTER TABLE PersonDocuments ADD COLUMN IssuerOrganizationID INTEGER REFERENCES Organizations(ID);
CREATE INDEX IF NOT EXISTS ix_PersonDocuments_IssuerOrganizationID ON PersonDocuments(IssuerOrganizationID);

-- Organizations arrived, so Posts gets its link
ALTER TABLE Posts ADD COLUMN OrganizationID INTEGER REFERENCES Organizations(ID);
CREATE INDEX IF NOT EXISTS ix_Posts_OrganizationID ON Posts(OrganizationID);
