-- From commons 1.23.0: Interviews, InterviewParticipants, InterviewQuestions, InterviewQuestionsAsked, WorkReferences, ApplicationReferences, Resumes, ResumeItems, CoverLetters, PersonEmails, PersonPhones, Industries. Edit before applying if this app needs something different.

-- Interviews (Career). Left out until their tables are added: AddressID
CREATE TABLE IF NOT EXISTS Interviews (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  JobApplicationID INTEGER NOT NULL REFERENCES JobApplications(ID),
  InterviewType TEXT,
  Status TEXT NOT NULL DEFAULT 'Scheduled',
  ScheduledAt INTEGER NOT NULL,
  DurationMinutes INTEGER,
  MeetingURL TEXT,
  ThankYouSentAt INTEGER,
  SelfRating INTEGER,
  Notes TEXT,
  Key TEXT,
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER)),
  CHECK (SelfRating IS NULL OR SelfRating BETWEEN 1 AND 5)
);
CREATE UNIQUE INDEX IF NOT EXISTS ux_Interviews_Key ON Interviews(Key) WHERE Key IS NOT NULL;
CREATE INDEX IF NOT EXISTS ix_Interviews_JobApplicationID ON Interviews(JobApplicationID);
CREATE INDEX IF NOT EXISTS ix_Interviews_TrashedAt ON Interviews(TrashedAt);
CREATE TRIGGER IF NOT EXISTS trg_Interviews_updated AFTER UPDATE ON Interviews FOR EACH ROW WHEN NEW.UpdatedAt = OLD.UpdatedAt
BEGIN UPDATE Interviews SET UpdatedAt = (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER)) WHERE ID = NEW.ID; END;

-- InterviewParticipants (Career)
CREATE TABLE IF NOT EXISTS InterviewParticipants (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  InterviewID INTEGER NOT NULL REFERENCES Interviews(ID),
  PersonID INTEGER NOT NULL REFERENCES People(ID),
  Key TEXT,
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER)),
  UNIQUE (InterviewID, PersonID)
);
CREATE UNIQUE INDEX IF NOT EXISTS ux_InterviewParticipants_Key ON InterviewParticipants(Key) WHERE Key IS NOT NULL;
CREATE INDEX IF NOT EXISTS ix_InterviewParticipants_InterviewID ON InterviewParticipants(InterviewID);
CREATE INDEX IF NOT EXISTS ix_InterviewParticipants_PersonID ON InterviewParticipants(PersonID);
CREATE INDEX IF NOT EXISTS ix_InterviewParticipants_TrashedAt ON InterviewParticipants(TrashedAt);
CREATE TRIGGER IF NOT EXISTS trg_InterviewParticipants_updated AFTER UPDATE ON InterviewParticipants FOR EACH ROW WHEN NEW.UpdatedAt = OLD.UpdatedAt
BEGIN UPDATE InterviewParticipants SET UpdatedAt = (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER)) WHERE ID = NEW.ID; END;

-- InterviewQuestions (Career). Left out until their tables are added: JobTitleID
CREATE TABLE IF NOT EXISTS InterviewQuestions (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  PersonID INTEGER NOT NULL REFERENCES People(ID),
  QuestionType TEXT,
  Question TEXT NOT NULL,
  PreparedAnswer TEXT,
  SkillID INTEGER REFERENCES Skills(ID),
  OrganizationID INTEGER REFERENCES Organizations(ID),
  Key TEXT,
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER))
);
CREATE UNIQUE INDEX IF NOT EXISTS ux_InterviewQuestions_Key ON InterviewQuestions(Key) WHERE Key IS NOT NULL;
CREATE INDEX IF NOT EXISTS ix_InterviewQuestions_PersonID ON InterviewQuestions(PersonID);
CREATE INDEX IF NOT EXISTS ix_InterviewQuestions_SkillID ON InterviewQuestions(SkillID);
CREATE INDEX IF NOT EXISTS ix_InterviewQuestions_OrganizationID ON InterviewQuestions(OrganizationID);
CREATE INDEX IF NOT EXISTS ix_InterviewQuestions_TrashedAt ON InterviewQuestions(TrashedAt);
CREATE TRIGGER IF NOT EXISTS trg_InterviewQuestions_updated AFTER UPDATE ON InterviewQuestions FOR EACH ROW WHEN NEW.UpdatedAt = OLD.UpdatedAt
BEGIN UPDATE InterviewQuestions SET UpdatedAt = (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER)) WHERE ID = NEW.ID; END;

-- InterviewQuestionsAsked (Career)
CREATE TABLE IF NOT EXISTS InterviewQuestionsAsked (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  InterviewID INTEGER NOT NULL REFERENCES Interviews(ID),
  InterviewQuestionID INTEGER NOT NULL REFERENCES InterviewQuestions(ID),
  AnswerRating INTEGER,
  Notes TEXT,
  Key TEXT,
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER)),
  UNIQUE (InterviewID, InterviewQuestionID),
  CHECK (AnswerRating IS NULL OR AnswerRating BETWEEN 1 AND 5)
);
CREATE UNIQUE INDEX IF NOT EXISTS ux_InterviewQuestionsAsked_Key ON InterviewQuestionsAsked(Key) WHERE Key IS NOT NULL;
CREATE INDEX IF NOT EXISTS ix_InterviewQuestionsAsked_InterviewID ON InterviewQuestionsAsked(InterviewID);
CREATE INDEX IF NOT EXISTS ix_InterviewQuestionsAsked_InterviewQuestionID ON InterviewQuestionsAsked(InterviewQuestionID);
CREATE INDEX IF NOT EXISTS ix_InterviewQuestionsAsked_TrashedAt ON InterviewQuestionsAsked(TrashedAt);
CREATE TRIGGER IF NOT EXISTS trg_InterviewQuestionsAsked_updated AFTER UPDATE ON InterviewQuestionsAsked FOR EACH ROW WHEN NEW.UpdatedAt = OLD.UpdatedAt
BEGIN UPDATE InterviewQuestionsAsked SET UpdatedAt = (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER)) WHERE ID = NEW.ID; END;

-- WorkReferences (Career)
CREATE TABLE IF NOT EXISTS WorkReferences (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  PersonID INTEGER NOT NULL REFERENCES People(ID),
  ReferencePersonID INTEGER NOT NULL REFERENCES People(ID),
  PersonOrganizationID INTEGER REFERENCES PersonOrganizations(ID),
  Relationship TEXT,
  PermissionDate TEXT,
  IsActive BOOLEAN NOT NULL DEFAULT 1 CHECK (IsActive IN (0, 1)),
  Key TEXT,
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER)),
  UNIQUE (PersonID, ReferencePersonID),
  CHECK (PersonID <> ReferencePersonID)
);
CREATE UNIQUE INDEX IF NOT EXISTS ux_WorkReferences_Key ON WorkReferences(Key) WHERE Key IS NOT NULL;
CREATE INDEX IF NOT EXISTS ix_WorkReferences_PersonID ON WorkReferences(PersonID);
CREATE INDEX IF NOT EXISTS ix_WorkReferences_ReferencePersonID ON WorkReferences(ReferencePersonID);
CREATE INDEX IF NOT EXISTS ix_WorkReferences_PersonOrganizationID ON WorkReferences(PersonOrganizationID);
CREATE INDEX IF NOT EXISTS ix_WorkReferences_TrashedAt ON WorkReferences(TrashedAt);
CREATE TRIGGER IF NOT EXISTS trg_WorkReferences_updated AFTER UPDATE ON WorkReferences FOR EACH ROW WHEN NEW.UpdatedAt = OLD.UpdatedAt
BEGIN UPDATE WorkReferences SET UpdatedAt = (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER)) WHERE ID = NEW.ID; END;

-- ApplicationReferences (Career)
CREATE TABLE IF NOT EXISTS ApplicationReferences (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  JobApplicationID INTEGER NOT NULL REFERENCES JobApplications(ID),
  WorkReferenceID INTEGER NOT NULL REFERENCES WorkReferences(ID),
  ContactedDate TEXT,
  Key TEXT,
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER)),
  UNIQUE (JobApplicationID, WorkReferenceID)
);
CREATE UNIQUE INDEX IF NOT EXISTS ux_ApplicationReferences_Key ON ApplicationReferences(Key) WHERE Key IS NOT NULL;
CREATE INDEX IF NOT EXISTS ix_ApplicationReferences_JobApplicationID ON ApplicationReferences(JobApplicationID);
CREATE INDEX IF NOT EXISTS ix_ApplicationReferences_WorkReferenceID ON ApplicationReferences(WorkReferenceID);
CREATE INDEX IF NOT EXISTS ix_ApplicationReferences_TrashedAt ON ApplicationReferences(TrashedAt);
CREATE TRIGGER IF NOT EXISTS trg_ApplicationReferences_updated AFTER UPDATE ON ApplicationReferences FOR EACH ROW WHEN NEW.UpdatedAt = OLD.UpdatedAt
BEGIN UPDATE ApplicationReferences SET UpdatedAt = (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER)) WHERE ID = NEW.ID; END;

-- PersonEmails (People)
CREATE TABLE IF NOT EXISTS PersonEmails (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  PersonID INTEGER NOT NULL REFERENCES People(ID),
  Email TEXT NOT NULL,
  EmailType TEXT NOT NULL,
  IsPrimary BOOLEAN NOT NULL DEFAULT 0 CHECK (IsPrimary IN (0, 1)),
  Key TEXT,
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER)),
  UNIQUE (PersonID, Email)
);
CREATE UNIQUE INDEX IF NOT EXISTS ux_PersonEmails_Key ON PersonEmails(Key) WHERE Key IS NOT NULL;
CREATE INDEX IF NOT EXISTS ix_PersonEmails_PersonID ON PersonEmails(PersonID);
CREATE INDEX IF NOT EXISTS ix_PersonEmails_TrashedAt ON PersonEmails(TrashedAt);
CREATE TRIGGER IF NOT EXISTS trg_PersonEmails_updated AFTER UPDATE ON PersonEmails FOR EACH ROW WHEN NEW.UpdatedAt = OLD.UpdatedAt
BEGIN UPDATE PersonEmails SET UpdatedAt = (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER)) WHERE ID = NEW.ID; END;

-- PersonPhones (People)
CREATE TABLE IF NOT EXISTS PersonPhones (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  PersonID INTEGER NOT NULL REFERENCES People(ID),
  Phone TEXT NOT NULL,
  PhoneType TEXT NOT NULL,
  IsPrimary BOOLEAN NOT NULL DEFAULT 0 CHECK (IsPrimary IN (0, 1)),
  Key TEXT,
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER)),
  UNIQUE (PersonID, Phone)
);
CREATE UNIQUE INDEX IF NOT EXISTS ux_PersonPhones_Key ON PersonPhones(Key) WHERE Key IS NOT NULL;
CREATE INDEX IF NOT EXISTS ix_PersonPhones_PersonID ON PersonPhones(PersonID);
CREATE INDEX IF NOT EXISTS ix_PersonPhones_TrashedAt ON PersonPhones(TrashedAt);
CREATE TRIGGER IF NOT EXISTS trg_PersonPhones_updated AFTER UPDATE ON PersonPhones FOR EACH ROW WHEN NEW.UpdatedAt = OLD.UpdatedAt
BEGIN UPDATE PersonPhones SET UpdatedAt = (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER)) WHERE ID = NEW.ID; END;

-- Resumes (Career). Left out until their tables are added: TargetJobTitleID
CREATE TABLE IF NOT EXISTS Resumes (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  PersonID INTEGER NOT NULL REFERENCES People(ID),
  Name TEXT NOT NULL,
  Summary TEXT,
  PersonEmailID INTEGER REFERENCES PersonEmails(ID),
  PersonPhoneID INTEGER REFERENCES PersonPhones(ID),
  IsDefault BOOLEAN NOT NULL DEFAULT 0 CHECK (IsDefault IN (0, 1)),
  FileURL TEXT,
  Key TEXT,
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER)),
  UNIQUE (PersonID, Name)
);
CREATE UNIQUE INDEX IF NOT EXISTS ux_Resumes_Key ON Resumes(Key) WHERE Key IS NOT NULL;
CREATE INDEX IF NOT EXISTS ix_Resumes_PersonID ON Resumes(PersonID);
CREATE INDEX IF NOT EXISTS ix_Resumes_PersonEmailID ON Resumes(PersonEmailID);
CREATE INDEX IF NOT EXISTS ix_Resumes_PersonPhoneID ON Resumes(PersonPhoneID);
CREATE INDEX IF NOT EXISTS ix_Resumes_TrashedAt ON Resumes(TrashedAt);
CREATE TRIGGER IF NOT EXISTS trg_Resumes_updated AFTER UPDATE ON Resumes FOR EACH ROW WHEN NEW.UpdatedAt = OLD.UpdatedAt
BEGIN UPDATE Resumes SET UpdatedAt = (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER)) WHERE ID = NEW.ID; END;

-- ResumeItems (Career). Left out until their tables are added: PersonLanguageID
CREATE TABLE IF NOT EXISTS ResumeItems (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  ResumeID INTEGER NOT NULL REFERENCES Resumes(ID),
  PersonOrganizationID INTEGER REFERENCES PersonOrganizations(ID),
  PersonEducationID INTEGER REFERENCES PersonEducation(ID),
  PersonCertificationID INTEGER REFERENCES PersonCertifications(ID),
  PersonSkillID INTEGER REFERENCES PersonSkills(ID),
  AchievementID INTEGER REFERENCES Achievements(ID),
  SortOrder INTEGER NOT NULL,
  CustomText TEXT,
  Key TEXT,
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER)),
  CHECK (((PersonOrganizationID IS NOT NULL) + (PersonEducationID IS NOT NULL) + (PersonCertificationID IS NOT NULL) + (PersonSkillID IS NOT NULL) + (AchievementID IS NOT NULL)) = 1)
);
CREATE UNIQUE INDEX IF NOT EXISTS ux_ResumeItems_Key ON ResumeItems(Key) WHERE Key IS NOT NULL;
CREATE INDEX IF NOT EXISTS ix_ResumeItems_ResumeID ON ResumeItems(ResumeID);
CREATE INDEX IF NOT EXISTS ix_ResumeItems_PersonOrganizationID ON ResumeItems(PersonOrganizationID);
CREATE INDEX IF NOT EXISTS ix_ResumeItems_PersonEducationID ON ResumeItems(PersonEducationID);
CREATE INDEX IF NOT EXISTS ix_ResumeItems_PersonCertificationID ON ResumeItems(PersonCertificationID);
CREATE INDEX IF NOT EXISTS ix_ResumeItems_PersonSkillID ON ResumeItems(PersonSkillID);
CREATE INDEX IF NOT EXISTS ix_ResumeItems_AchievementID ON ResumeItems(AchievementID);
CREATE INDEX IF NOT EXISTS ix_ResumeItems_TrashedAt ON ResumeItems(TrashedAt);
CREATE TRIGGER IF NOT EXISTS trg_ResumeItems_updated AFTER UPDATE ON ResumeItems FOR EACH ROW WHEN NEW.UpdatedAt = OLD.UpdatedAt
BEGIN UPDATE ResumeItems SET UpdatedAt = (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER)) WHERE ID = NEW.ID; END;

-- CoverLetters (Career)
CREATE TABLE IF NOT EXISTS CoverLetters (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  PersonID INTEGER NOT NULL REFERENCES People(ID),
  Name TEXT NOT NULL,
  Content TEXT,
  FileURL TEXT,
  Key TEXT,
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER)),
  UNIQUE (PersonID, Name)
);
CREATE UNIQUE INDEX IF NOT EXISTS ux_CoverLetters_Key ON CoverLetters(Key) WHERE Key IS NOT NULL;
CREATE INDEX IF NOT EXISTS ix_CoverLetters_PersonID ON CoverLetters(PersonID);
CREATE INDEX IF NOT EXISTS ix_CoverLetters_TrashedAt ON CoverLetters(TrashedAt);
CREATE TRIGGER IF NOT EXISTS trg_CoverLetters_updated AFTER UPDATE ON CoverLetters FOR EACH ROW WHEN NEW.UpdatedAt = OLD.UpdatedAt
BEGIN UPDATE CoverLetters SET UpdatedAt = (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER)) WHERE ID = NEW.ID; END;

-- Industries (Business)
CREATE TABLE IF NOT EXISTS Industries (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  ParentID INTEGER REFERENCES Industries(ID),
  Code TEXT NOT NULL UNIQUE,
  Name TEXT NOT NULL,
  WikipediaSlug TEXT,
  Key TEXT,
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER))
);
CREATE UNIQUE INDEX IF NOT EXISTS ux_Industries_Key ON Industries(Key) WHERE Key IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS ux_Industries_ParentID_Name ON Industries(ParentID, Name) WHERE ParentID IS NOT NULL AND Name IS NOT NULL;
CREATE INDEX IF NOT EXISTS ix_Industries_ParentID ON Industries(ParentID);
CREATE INDEX IF NOT EXISTS ix_Industries_TrashedAt ON Industries(TrashedAt);
CREATE TRIGGER IF NOT EXISTS trg_Industries_updated AFTER UPDATE ON Industries FOR EACH ROW WHEN NEW.UpdatedAt = OLD.UpdatedAt
BEGIN UPDATE Industries SET UpdatedAt = (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER)) WHERE ID = NEW.ID; END;

-- Industries arrived, so Organizations gets its link
ALTER TABLE Organizations ADD COLUMN IndustryID INTEGER REFERENCES Industries(ID);
CREATE INDEX IF NOT EXISTS ix_Organizations_IndustryID ON Organizations(IndustryID);

-- Industries: standard list (2125 rows; sources and licenses in the group's docs)
-- Seymour: Industries' 2,125 NAICS rows are not copied here. Each device makes an industry's row the first time an organization uses it, from core/industries.json (scripts/industries.mjs).
