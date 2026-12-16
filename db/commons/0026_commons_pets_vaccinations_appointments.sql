-- From commons 1.22.1: Pets, Vaccinations, Appointments. Edit before applying if this app needs something different.

-- Pets (People). Left out until their tables are added: UserID
CREATE TABLE IF NOT EXISTS Pets (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Name TEXT NOT NULL,
  Species TEXT NOT NULL,
  Breed TEXT,
  Sex TEXT,
  IsSpayedNeutered BOOLEAN CHECK (IsSpayedNeutered IN (0, 1)),
  Birthdate TEXT,
  BirthYear INTEGER,
  DeathDate TEXT,
  MicrochipID TEXT,
  PhotoImageURL TEXT,
  Notes TEXT,
  Key TEXT,
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER))
);
CREATE UNIQUE INDEX IF NOT EXISTS ux_Pets_Key ON Pets(Key) WHERE Key IS NOT NULL;
CREATE INDEX IF NOT EXISTS ix_Pets_TrashedAt ON Pets(TrashedAt);
CREATE TRIGGER IF NOT EXISTS trg_Pets_updated AFTER UPDATE ON Pets FOR EACH ROW WHEN NEW.UpdatedAt = OLD.UpdatedAt
BEGIN UPDATE Pets SET UpdatedAt = (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER)) WHERE ID = NEW.ID; END;

-- Appointments (Health). Left out until their tables are added: UserID, DoctorID, EstablishmentID, InsurancePolicyID, TransactionID
CREATE TABLE IF NOT EXISTS Appointments (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  PersonID INTEGER REFERENCES People(ID),
  PetID INTEGER REFERENCES Pets(ID),
  AppointmentType TEXT NOT NULL,
  Status TEXT NOT NULL DEFAULT 'Scheduled',
  ScheduledAt INTEGER NOT NULL,
  DurationMinutes INTEGER,
  Reason TEXT,
  Notes TEXT,
  Key TEXT,
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER)),
  CHECK (((PersonID IS NOT NULL) + (PetID IS NOT NULL)) = 1)
);
CREATE UNIQUE INDEX IF NOT EXISTS ux_Appointments_Key ON Appointments(Key) WHERE Key IS NOT NULL;
CREATE INDEX IF NOT EXISTS ix_Appointments_PersonID ON Appointments(PersonID);
CREATE INDEX IF NOT EXISTS ix_Appointments_PetID ON Appointments(PetID);
CREATE INDEX IF NOT EXISTS ix_Appointments_TrashedAt ON Appointments(TrashedAt);
CREATE TRIGGER IF NOT EXISTS trg_Appointments_updated AFTER UPDATE ON Appointments FOR EACH ROW WHEN NEW.UpdatedAt = OLD.UpdatedAt
BEGIN UPDATE Appointments SET UpdatedAt = (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER)) WHERE ID = NEW.ID; END;

-- Vaccinations (Health). Left out until their tables are added: UserID, EstablishmentID
CREATE TABLE IF NOT EXISTS Vaccinations (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  PersonID INTEGER REFERENCES People(ID),
  PetID INTEGER REFERENCES Pets(ID),
  VaccineName TEXT NOT NULL,
  DoseNumber INTEGER,
  DateGiven TEXT NOT NULL,
  NextDueDate TEXT,
  AppointmentID INTEGER REFERENCES Appointments(ID),
  LotNumber TEXT,
  Key TEXT,
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER)),
  CHECK (((PersonID IS NOT NULL) + (PetID IS NOT NULL)) = 1)
);
CREATE UNIQUE INDEX IF NOT EXISTS ux_Vaccinations_Key ON Vaccinations(Key) WHERE Key IS NOT NULL;
CREATE INDEX IF NOT EXISTS ix_Vaccinations_PersonID ON Vaccinations(PersonID);
CREATE INDEX IF NOT EXISTS ix_Vaccinations_PetID ON Vaccinations(PetID);
CREATE INDEX IF NOT EXISTS ix_Vaccinations_AppointmentID ON Vaccinations(AppointmentID);
CREATE INDEX IF NOT EXISTS ix_Vaccinations_TrashedAt ON Vaccinations(TrashedAt);
CREATE TRIGGER IF NOT EXISTS trg_Vaccinations_updated AFTER UPDATE ON Vaccinations FOR EACH ROW WHEN NEW.UpdatedAt = OLD.UpdatedAt
BEGIN UPDATE Vaccinations SET UpdatedAt = (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER)) WHERE ID = NEW.ID; END;
