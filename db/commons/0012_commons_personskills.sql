-- From commons 1.18.1: PersonSkills. Edit before applying if this app needs something different.

-- PersonSkills (Education)
CREATE TABLE IF NOT EXISTS PersonSkills (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  PersonID INTEGER NOT NULL REFERENCES People(ID),
  SkillID INTEGER NOT NULL REFERENCES Skills(ID),
  Proficiency TEXT,
  YearsOfExperience DECIMAL(4,1),
  Key TEXT,
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER)),
  UNIQUE (PersonID, SkillID)
);
CREATE UNIQUE INDEX IF NOT EXISTS ux_PersonSkills_Key ON PersonSkills(Key) WHERE Key IS NOT NULL;
CREATE INDEX IF NOT EXISTS ix_PersonSkills_PersonID ON PersonSkills(PersonID);
CREATE INDEX IF NOT EXISTS ix_PersonSkills_SkillID ON PersonSkills(SkillID);
CREATE INDEX IF NOT EXISTS ix_PersonSkills_TrashedAt ON PersonSkills(TrashedAt);
CREATE TRIGGER IF NOT EXISTS trg_PersonSkills_updated AFTER UPDATE ON PersonSkills FOR EACH ROW WHEN NEW.UpdatedAt = OLD.UpdatedAt
BEGIN UPDATE PersonSkills SET UpdatedAt = (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER)) WHERE ID = NEW.ID; END;
