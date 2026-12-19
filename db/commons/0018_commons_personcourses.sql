-- From commons 1.18.1: PersonCourses. Edit before applying if this app needs something different.

-- PersonCourses (Education)
CREATE TABLE IF NOT EXISTS PersonCourses (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  PersonID INTEGER NOT NULL REFERENCES People(ID),
  CourseID INTEGER NOT NULL REFERENCES Courses(ID),
  Status TEXT NOT NULL DEFAULT 'Planned',
  StartDate TEXT,
  CompletedDate TEXT,
  CertificateURL TEXT,
  Key TEXT,
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER))
);
CREATE UNIQUE INDEX IF NOT EXISTS ux_PersonCourses_Key ON PersonCourses(Key) WHERE Key IS NOT NULL;
CREATE INDEX IF NOT EXISTS ix_PersonCourses_PersonID ON PersonCourses(PersonID);
CREATE INDEX IF NOT EXISTS ix_PersonCourses_CourseID ON PersonCourses(CourseID);
CREATE INDEX IF NOT EXISTS ix_PersonCourses_TrashedAt ON PersonCourses(TrashedAt);
CREATE TRIGGER IF NOT EXISTS trg_PersonCourses_updated AFTER UPDATE ON PersonCourses FOR EACH ROW WHEN NEW.UpdatedAt = OLD.UpdatedAt
BEGIN UPDATE PersonCourses SET UpdatedAt = (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER)) WHERE ID = NEW.ID; END;
