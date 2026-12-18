-- From commons 1.18.1: Courses. Edit before applying if this app needs something different.

-- Courses (Education). Left out until their tables are added: SubjectID
CREATE TABLE IF NOT EXISTS Courses (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  OrganizationID INTEGER NOT NULL REFERENCES Organizations(ID),
  Name TEXT NOT NULL,
  Description TEXT,
  Level TEXT,
  DurationHours DECIMAL(6,1),
  Cost DECIMAL(10,2),
  CurrencyCode TEXT,
  CourseURL TEXT,
  Key TEXT,
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER)),
  UNIQUE (OrganizationID, Name)
);
CREATE UNIQUE INDEX IF NOT EXISTS ux_Courses_Key ON Courses(Key) WHERE Key IS NOT NULL;
CREATE INDEX IF NOT EXISTS ix_Courses_OrganizationID ON Courses(OrganizationID);
CREATE INDEX IF NOT EXISTS ix_Courses_TrashedAt ON Courses(TrashedAt);
CREATE TRIGGER IF NOT EXISTS trg_Courses_updated AFTER UPDATE ON Courses FOR EACH ROW WHEN NEW.UpdatedAt = OLD.UpdatedAt
BEGIN UPDATE Courses SET UpdatedAt = (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER)) WHERE ID = NEW.ID; END;
