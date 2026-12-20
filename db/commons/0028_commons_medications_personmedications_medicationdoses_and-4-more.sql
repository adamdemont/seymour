-- From commons 1.22.1: Medications, PersonMedications, MedicationDoses, HealthMeasurements, MedicalConditions, Workouts, SleepLog. Edit before applying if this app needs something different.

-- Medications (Health)
CREATE TABLE IF NOT EXISTS Medications (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Name TEXT NOT NULL,
  GenericName TEXT,
  MedicationType TEXT NOT NULL,
  Form TEXT,
  Strength TEXT,
  OrganizationID INTEGER REFERENCES Organizations(ID),
  Description TEXT,
  Key TEXT,
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER))
);
CREATE UNIQUE INDEX IF NOT EXISTS ux_Medications_Key ON Medications(Key) WHERE Key IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS ux_Medications_Name_Form_Strength ON Medications(Name, Form, Strength) WHERE Name IS NOT NULL AND Form IS NOT NULL AND Strength IS NOT NULL;
CREATE INDEX IF NOT EXISTS ix_Medications_OrganizationID ON Medications(OrganizationID);
CREATE INDEX IF NOT EXISTS ix_Medications_TrashedAt ON Medications(TrashedAt);
CREATE TRIGGER IF NOT EXISTS trg_Medications_updated AFTER UPDATE ON Medications FOR EACH ROW WHEN NEW.UpdatedAt = OLD.UpdatedAt
BEGIN UPDATE Medications SET UpdatedAt = (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER)) WHERE ID = NEW.ID; END;

-- PersonMedications (Health). Left out until their tables are added: UserID, PrescribedByDoctorID, PharmacyEstablishmentID
CREATE TABLE IF NOT EXISTS PersonMedications (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  PersonID INTEGER REFERENCES People(ID),
  PetID INTEGER REFERENCES Pets(ID),
  MedicationID INTEGER NOT NULL REFERENCES Medications(ID),
  Dosage TEXT,
  Frequency TEXT,
  Instructions TEXT,
  StartDate TEXT,
  EndDate TEXT,
  RefillsRemaining INTEGER,
  Status TEXT NOT NULL DEFAULT 'Active',
  Key TEXT,
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER)),
  CHECK (((PersonID IS NOT NULL) + (PetID IS NOT NULL)) = 1)
);
CREATE UNIQUE INDEX IF NOT EXISTS ux_PersonMedications_Key ON PersonMedications(Key) WHERE Key IS NOT NULL;
CREATE INDEX IF NOT EXISTS ix_PersonMedications_PersonID ON PersonMedications(PersonID);
CREATE INDEX IF NOT EXISTS ix_PersonMedications_PetID ON PersonMedications(PetID);
CREATE INDEX IF NOT EXISTS ix_PersonMedications_MedicationID ON PersonMedications(MedicationID);
CREATE INDEX IF NOT EXISTS ix_PersonMedications_TrashedAt ON PersonMedications(TrashedAt);
CREATE TRIGGER IF NOT EXISTS trg_PersonMedications_updated AFTER UPDATE ON PersonMedications FOR EACH ROW WHEN NEW.UpdatedAt = OLD.UpdatedAt
BEGIN UPDATE PersonMedications SET UpdatedAt = (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER)) WHERE ID = NEW.ID; END;

-- MedicationDoses (Health)
CREATE TABLE IF NOT EXISTS MedicationDoses (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  PersonMedicationID INTEGER NOT NULL REFERENCES PersonMedications(ID),
  ScheduledAt INTEGER,
  TakenAt INTEGER,
  Status TEXT NOT NULL DEFAULT 'Taken',
  Amount TEXT,
  Notes TEXT,
  Key TEXT,
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER))
);
CREATE UNIQUE INDEX IF NOT EXISTS ux_MedicationDoses_Key ON MedicationDoses(Key) WHERE Key IS NOT NULL;
CREATE INDEX IF NOT EXISTS ix_MedicationDoses_PersonMedicationID ON MedicationDoses(PersonMedicationID);
CREATE INDEX IF NOT EXISTS ix_MedicationDoses_TrashedAt ON MedicationDoses(TrashedAt);
CREATE TRIGGER IF NOT EXISTS trg_MedicationDoses_updated AFTER UPDATE ON MedicationDoses FOR EACH ROW WHEN NEW.UpdatedAt = OLD.UpdatedAt
BEGIN UPDATE MedicationDoses SET UpdatedAt = (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER)) WHERE ID = NEW.ID; END;

-- HealthMeasurements (Health). Left out until their tables are added: UserID
CREATE TABLE IF NOT EXISTS HealthMeasurements (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  PersonID INTEGER REFERENCES People(ID),
  PetID INTEGER REFERENCES Pets(ID),
  MeasurementType TEXT NOT NULL,
  Name TEXT,
  Value DECIMAL(10,3) NOT NULL,
  Unit TEXT NOT NULL,
  ReferenceLow DECIMAL(10,3),
  ReferenceHigh DECIMAL(10,3),
  MeasuredAt INTEGER NOT NULL DEFAULT (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER)),
  AppointmentID INTEGER REFERENCES Appointments(ID),
  Notes TEXT,
  Key TEXT,
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER)),
  CHECK (((PersonID IS NOT NULL) + (PetID IS NOT NULL)) = 1)
);
CREATE UNIQUE INDEX IF NOT EXISTS ux_HealthMeasurements_Key ON HealthMeasurements(Key) WHERE Key IS NOT NULL;
CREATE INDEX IF NOT EXISTS ix_HealthMeasurements_PersonID ON HealthMeasurements(PersonID);
CREATE INDEX IF NOT EXISTS ix_HealthMeasurements_PetID ON HealthMeasurements(PetID);
CREATE INDEX IF NOT EXISTS ix_HealthMeasurements_AppointmentID ON HealthMeasurements(AppointmentID);
CREATE INDEX IF NOT EXISTS ix_HealthMeasurements_TrashedAt ON HealthMeasurements(TrashedAt);
CREATE TRIGGER IF NOT EXISTS trg_HealthMeasurements_updated AFTER UPDATE ON HealthMeasurements FOR EACH ROW WHEN NEW.UpdatedAt = OLD.UpdatedAt
BEGIN UPDATE HealthMeasurements SET UpdatedAt = (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER)) WHERE ID = NEW.ID; END;

-- MedicalConditions (Health). Left out until their tables are added: UserID, AnatomyID, FoodID, DiagnosedByDoctorID
CREATE TABLE IF NOT EXISTS MedicalConditions (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  PersonID INTEGER REFERENCES People(ID),
  PetID INTEGER REFERENCES Pets(ID),
  Name TEXT NOT NULL,
  ConditionType TEXT NOT NULL,
  MedicationID INTEGER REFERENCES Medications(ID),
  Status TEXT NOT NULL DEFAULT 'Active',
  Severity TEXT,
  Reaction TEXT,
  DiagnosedDate TEXT,
  ResolvedDate TEXT,
  Notes TEXT,
  Key TEXT,
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER)),
  CHECK (((PersonID IS NOT NULL) + (PetID IS NOT NULL)) = 1)
);
CREATE UNIQUE INDEX IF NOT EXISTS ux_MedicalConditions_Key ON MedicalConditions(Key) WHERE Key IS NOT NULL;
CREATE INDEX IF NOT EXISTS ix_MedicalConditions_PersonID ON MedicalConditions(PersonID);
CREATE INDEX IF NOT EXISTS ix_MedicalConditions_PetID ON MedicalConditions(PetID);
CREATE INDEX IF NOT EXISTS ix_MedicalConditions_MedicationID ON MedicalConditions(MedicationID);
CREATE INDEX IF NOT EXISTS ix_MedicalConditions_TrashedAt ON MedicalConditions(TrashedAt);
CREATE TRIGGER IF NOT EXISTS trg_MedicalConditions_updated AFTER UPDATE ON MedicalConditions FOR EACH ROW WHEN NEW.UpdatedAt = OLD.UpdatedAt
BEGIN UPDATE MedicalConditions SET UpdatedAt = (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER)) WHERE ID = NEW.ID; END;

-- Workouts (Health). Left out until their tables are added: UserID, EstablishmentID
CREATE TABLE IF NOT EXISTS Workouts (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  PersonID INTEGER NOT NULL REFERENCES People(ID),
  Name TEXT,
  WorkoutType TEXT NOT NULL,
  StartedAt INTEGER NOT NULL,
  DurationMinutes INTEGER,
  DistanceMiles DECIMAL(8,2),
  CaloriesBurned INTEGER,
  AvgHeartRate INTEGER,
  Notes TEXT,
  Key TEXT,
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER))
);
CREATE UNIQUE INDEX IF NOT EXISTS ux_Workouts_Key ON Workouts(Key) WHERE Key IS NOT NULL;
CREATE INDEX IF NOT EXISTS ix_Workouts_PersonID ON Workouts(PersonID);
CREATE INDEX IF NOT EXISTS ix_Workouts_TrashedAt ON Workouts(TrashedAt);
CREATE TRIGGER IF NOT EXISTS trg_Workouts_updated AFTER UPDATE ON Workouts FOR EACH ROW WHEN NEW.UpdatedAt = OLD.UpdatedAt
BEGIN UPDATE Workouts SET UpdatedAt = (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER)) WHERE ID = NEW.ID; END;

-- SleepLog (Health). Left out until their tables are added: UserID
CREATE TABLE IF NOT EXISTS SleepLog (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  PersonID INTEGER NOT NULL REFERENCES People(ID),
  SleepStart INTEGER,
  SleepEnd INTEGER NOT NULL,
  Quality INTEGER,
  Notes TEXT,
  Key TEXT,
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER)),
  CHECK (SleepStart IS NULL OR SleepEnd > SleepStart),
  CHECK (Quality IS NULL OR Quality BETWEEN 1 AND 5)
);
CREATE UNIQUE INDEX IF NOT EXISTS ux_SleepLog_Key ON SleepLog(Key) WHERE Key IS NOT NULL;
CREATE INDEX IF NOT EXISTS ix_SleepLog_PersonID ON SleepLog(PersonID);
CREATE INDEX IF NOT EXISTS ix_SleepLog_TrashedAt ON SleepLog(TrashedAt);
CREATE TRIGGER IF NOT EXISTS trg_SleepLog_updated AFTER UPDATE ON SleepLog FOR EACH ROW WHEN NEW.UpdatedAt = OLD.UpdatedAt
BEGIN UPDATE SleepLog SET UpdatedAt = (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER)) WHERE ID = NEW.ID; END;
