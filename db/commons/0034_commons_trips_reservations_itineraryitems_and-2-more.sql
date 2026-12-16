-- From commons 1.22.1: Trips, Reservations, ItineraryItems, PackingItems, FlightSegments. Edit before applying if this app needs something different.

-- Trips (Travel). Left out until their tables are added: UserID
CREATE TABLE IF NOT EXISTS Trips (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Name TEXT NOT NULL,
  Description TEXT,
  Purpose TEXT,
  Status TEXT NOT NULL DEFAULT 'Planning',
  StartDate TEXT,
  EndDate TEXT,
  EstimatedCost DECIMAL(12,2),
  CurrencyCode TEXT,
  CoverImageURL TEXT,
  Notes TEXT,
  Key TEXT,
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER))
);
CREATE UNIQUE INDEX IF NOT EXISTS ux_Trips_Key ON Trips(Key) WHERE Key IS NOT NULL;
CREATE INDEX IF NOT EXISTS ix_Trips_TrashedAt ON Trips(TrashedAt);
CREATE TRIGGER IF NOT EXISTS trg_Trips_updated AFTER UPDATE ON Trips FOR EACH ROW WHEN NEW.UpdatedAt = OLD.UpdatedAt
BEGIN UPDATE Trips SET UpdatedAt = (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER)) WHERE ID = NEW.ID; END;

-- Reservations (Travel). Left out until their tables are added: UserID, EstablishmentID
CREATE TABLE IF NOT EXISTS Reservations (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  TripID INTEGER REFERENCES Trips(ID),
  ReservationType TEXT NOT NULL,
  Name TEXT NOT NULL,
  ProviderOrganizationID INTEGER REFERENCES Organizations(ID),
  BookedViaOrganizationID INTEGER REFERENCES Organizations(ID),
  ConfirmationCode TEXT,
  Status TEXT NOT NULL DEFAULT 'Confirmed',
  StartAt INTEGER,
  StartTimeZone TEXT,
  EndAt INTEGER,
  EndTimeZone TEXT,
  PartySize INTEGER,
  Details TEXT,
  Cost DECIMAL(12,2),
  CurrencyCode TEXT,
  IsPaid BOOLEAN NOT NULL DEFAULT 0 CHECK (IsPaid IN (0, 1)),
  CancellationDeadline INTEGER,
  BookingURL TEXT,
  DocumentURL TEXT,
  Notes TEXT,
  Key TEXT,
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER))
);
CREATE UNIQUE INDEX IF NOT EXISTS ux_Reservations_Key ON Reservations(Key) WHERE Key IS NOT NULL;
CREATE INDEX IF NOT EXISTS ix_Reservations_TripID ON Reservations(TripID);
CREATE INDEX IF NOT EXISTS ix_Reservations_ProviderOrganizationID ON Reservations(ProviderOrganizationID);
CREATE INDEX IF NOT EXISTS ix_Reservations_BookedViaOrganizationID ON Reservations(BookedViaOrganizationID);
CREATE INDEX IF NOT EXISTS ix_Reservations_TrashedAt ON Reservations(TrashedAt);
CREATE TRIGGER IF NOT EXISTS trg_Reservations_updated AFTER UPDATE ON Reservations FOR EACH ROW WHEN NEW.UpdatedAt = OLD.UpdatedAt
BEGIN UPDATE Reservations SET UpdatedAt = (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER)) WHERE ID = NEW.ID; END;

-- ItineraryItems (Travel). Left out until their tables are added: EstablishmentID, AddressID
CREATE TABLE IF NOT EXISTS ItineraryItems (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  TripID INTEGER NOT NULL REFERENCES Trips(ID),
  ReservationID INTEGER REFERENCES Reservations(ID),
  Name TEXT NOT NULL,
  ItemType TEXT,
  StartAt INTEGER,
  EndAt INTEGER,
  TimeZone TEXT,
  Cost DECIMAL(10,2),
  CurrencyCode TEXT,
  URL TEXT,
  SortOrder INTEGER,
  Notes TEXT,
  Key TEXT,
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER))
);
CREATE UNIQUE INDEX IF NOT EXISTS ux_ItineraryItems_Key ON ItineraryItems(Key) WHERE Key IS NOT NULL;
CREATE INDEX IF NOT EXISTS ix_ItineraryItems_TripID ON ItineraryItems(TripID);
CREATE INDEX IF NOT EXISTS ix_ItineraryItems_ReservationID ON ItineraryItems(ReservationID);
CREATE INDEX IF NOT EXISTS ix_ItineraryItems_TrashedAt ON ItineraryItems(TrashedAt);
CREATE TRIGGER IF NOT EXISTS trg_ItineraryItems_updated AFTER UPDATE ON ItineraryItems FOR EACH ROW WHEN NEW.UpdatedAt = OLD.UpdatedAt
BEGIN UPDATE ItineraryItems SET UpdatedAt = (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER)) WHERE ID = NEW.ID; END;

-- PackingItems (Travel)
CREATE TABLE IF NOT EXISTS PackingItems (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  TripID INTEGER NOT NULL REFERENCES Trips(ID),
  PersonID INTEGER REFERENCES People(ID),
  Name TEXT NOT NULL,
  Category TEXT,
  Quantity INTEGER NOT NULL DEFAULT 1,
  IsPacked BOOLEAN NOT NULL DEFAULT 0 CHECK (IsPacked IN (0, 1)),
  SortOrder INTEGER,
  Key TEXT,
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER))
);
CREATE UNIQUE INDEX IF NOT EXISTS ux_PackingItems_Key ON PackingItems(Key) WHERE Key IS NOT NULL;
CREATE INDEX IF NOT EXISTS ix_PackingItems_TripID ON PackingItems(TripID);
CREATE INDEX IF NOT EXISTS ix_PackingItems_PersonID ON PackingItems(PersonID);
CREATE INDEX IF NOT EXISTS ix_PackingItems_TrashedAt ON PackingItems(TrashedAt);
CREATE TRIGGER IF NOT EXISTS trg_PackingItems_updated AFTER UPDATE ON PackingItems FOR EACH ROW WHEN NEW.UpdatedAt = OLD.UpdatedAt
BEGIN UPDATE PackingItems SET UpdatedAt = (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER)) WHERE ID = NEW.ID; END;

-- Airports (Travel). Left out until their tables are added: LocalityID, EstablishmentID
CREATE TABLE IF NOT EXISTS Airports (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Code TEXT NOT NULL UNIQUE,
  ICAOCode TEXT,
  Name TEXT NOT NULL,
  TimeZone TEXT NOT NULL,
  Latitude DECIMAL(9,6),
  Longitude DECIMAL(9,6),
  CountryCode TEXT,
  Region TEXT,
  City TEXT,
  ElevationFeet INTEGER,
  Key TEXT,
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER))
);
CREATE UNIQUE INDEX IF NOT EXISTS ux_Airports_ICAOCode ON Airports(ICAOCode) WHERE ICAOCode IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS ux_Airports_Key ON Airports(Key) WHERE Key IS NOT NULL;
CREATE INDEX IF NOT EXISTS ix_Airports_TrashedAt ON Airports(TrashedAt);
CREATE TRIGGER IF NOT EXISTS trg_Airports_updated AFTER UPDATE ON Airports FOR EACH ROW WHEN NEW.UpdatedAt = OLD.UpdatedAt
BEGIN UPDATE Airports SET UpdatedAt = (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER)) WHERE ID = NEW.ID; END;

-- FlightSegments (Travel)
CREATE TABLE IF NOT EXISTS FlightSegments (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  ReservationID INTEGER NOT NULL REFERENCES Reservations(ID),
  SortOrder INTEGER NOT NULL,
  AirlineOrganizationID INTEGER REFERENCES Organizations(ID),
  FlightNumber TEXT,
  DepartureAirportID INTEGER NOT NULL REFERENCES Airports(ID),
  ArrivalAirportID INTEGER NOT NULL REFERENCES Airports(ID),
  DepartureAt INTEGER NOT NULL,
  ArrivalAt INTEGER NOT NULL,
  DepartureTerminal TEXT,
  CabinClass TEXT,
  Seats TEXT,
  Status TEXT,
  Key TEXT,
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER)),
  UNIQUE (ReservationID, SortOrder),
  CHECK (DepartureAirportID <> ArrivalAirportID),
  CHECK (ArrivalAt > DepartureAt)
);
CREATE UNIQUE INDEX IF NOT EXISTS ux_FlightSegments_Key ON FlightSegments(Key) WHERE Key IS NOT NULL;
CREATE INDEX IF NOT EXISTS ix_FlightSegments_ReservationID ON FlightSegments(ReservationID);
CREATE INDEX IF NOT EXISTS ix_FlightSegments_AirlineOrganizationID ON FlightSegments(AirlineOrganizationID);
CREATE INDEX IF NOT EXISTS ix_FlightSegments_DepartureAirportID ON FlightSegments(DepartureAirportID);
CREATE INDEX IF NOT EXISTS ix_FlightSegments_ArrivalAirportID ON FlightSegments(ArrivalAirportID);
CREATE INDEX IF NOT EXISTS ix_FlightSegments_TrashedAt ON FlightSegments(TrashedAt);
CREATE TRIGGER IF NOT EXISTS trg_FlightSegments_updated AFTER UPDATE ON FlightSegments FOR EACH ROW WHEN NEW.UpdatedAt = OLD.UpdatedAt
BEGIN UPDATE FlightSegments SET UpdatedAt = (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER)) WHERE ID = NEW.ID; END;
