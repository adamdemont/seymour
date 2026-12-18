-- From commons 1.22.1: Accounts, Transactions, Budgets, BudgetLines, TaxReturns, TaxDocuments. Edit before applying if this app needs something different.

-- Accounts (Finances). Left out until their tables are added: UserID
CREATE TABLE IF NOT EXISTS Accounts (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  OrganizationID INTEGER REFERENCES Organizations(ID),
  Name TEXT NOT NULL,
  AccountType TEXT NOT NULL,
  LastFour TEXT,
  CurrencyCode TEXT NOT NULL DEFAULT 'USD',
  OpeningBalance DECIMAL(14,2) NOT NULL DEFAULT 0,
  OpeningDate TEXT,
  CreditLimit DECIMAL(14,2),
  InterestRate DECIMAL(6,3),
  IsClosed BOOLEAN NOT NULL DEFAULT 0 CHECK (IsClosed IN (0, 1)),
  ClosedDate TEXT,
  Notes TEXT,
  Key TEXT,
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER))
);
CREATE UNIQUE INDEX IF NOT EXISTS ux_Accounts_Key ON Accounts(Key) WHERE Key IS NOT NULL;
CREATE INDEX IF NOT EXISTS ix_Accounts_OrganizationID ON Accounts(OrganizationID);
CREATE INDEX IF NOT EXISTS ix_Accounts_TrashedAt ON Accounts(TrashedAt);
CREATE TRIGGER IF NOT EXISTS trg_Accounts_updated AFTER UPDATE ON Accounts FOR EACH ROW WHEN NEW.UpdatedAt = OLD.UpdatedAt
BEGIN UPDATE Accounts SET UpdatedAt = (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER)) WHERE ID = NEW.ID; END;

-- Transactions (Finances). Left out until their tables are added: EstablishmentID, InvestmentID
CREATE TABLE IF NOT EXISTS Transactions (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  AccountID INTEGER NOT NULL REFERENCES Accounts(ID),
  TransactionDate TEXT NOT NULL,
  PostedDate TEXT,
  Amount DECIMAL(14,2) NOT NULL,
  PayeeName TEXT,
  PayeeOrganizationID INTEGER REFERENCES Organizations(ID),
  PayeePersonID INTEGER REFERENCES People(ID),
  CategoryID INTEGER REFERENCES Categories(ID),
  PersonOrganizationID INTEGER REFERENCES PersonOrganizations(ID),
  RecurringTransactionID INTEGER REFERENCES RecurringTransactions(ID),
  TransferTransactionID INTEGER REFERENCES Transactions(ID),
  Quantity DECIMAL(18,8),
  UnitPrice DECIMAL(18,8),
  Status TEXT NOT NULL DEFAULT 'Pending',
  ExternalID TEXT,
  IsTaxDeductible BOOLEAN NOT NULL DEFAULT 0 CHECK (IsTaxDeductible IN (0, 1)),
  ReceiptURL TEXT,
  Notes TEXT,
  Key TEXT,
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER)),
  CHECK (((PayeeOrganizationID IS NOT NULL) + (PayeePersonID IS NOT NULL)) <= 1)
);
CREATE UNIQUE INDEX IF NOT EXISTS ux_Transactions_Key ON Transactions(Key) WHERE Key IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS ux_Transactions_AccountID_ExternalID ON Transactions(AccountID, ExternalID) WHERE AccountID IS NOT NULL AND ExternalID IS NOT NULL;
CREATE INDEX IF NOT EXISTS ix_Transactions_AccountID ON Transactions(AccountID);
CREATE INDEX IF NOT EXISTS ix_Transactions_PayeeOrganizationID ON Transactions(PayeeOrganizationID);
CREATE INDEX IF NOT EXISTS ix_Transactions_PayeePersonID ON Transactions(PayeePersonID);
CREATE INDEX IF NOT EXISTS ix_Transactions_CategoryID ON Transactions(CategoryID);
CREATE INDEX IF NOT EXISTS ix_Transactions_PersonOrganizationID ON Transactions(PersonOrganizationID);
CREATE INDEX IF NOT EXISTS ix_Transactions_RecurringTransactionID ON Transactions(RecurringTransactionID);
CREATE INDEX IF NOT EXISTS ix_Transactions_TransferTransactionID ON Transactions(TransferTransactionID);
CREATE INDEX IF NOT EXISTS ix_Transactions_TrashedAt ON Transactions(TrashedAt);
CREATE TRIGGER IF NOT EXISTS trg_Transactions_updated AFTER UPDATE ON Transactions FOR EACH ROW WHEN NEW.UpdatedAt = OLD.UpdatedAt
BEGIN UPDATE Transactions SET UpdatedAt = (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER)) WHERE ID = NEW.ID; END;

-- Budgets (Finances). Left out until their tables are added: UserID
CREATE TABLE IF NOT EXISTS Budgets (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  Name TEXT NOT NULL,
  PeriodType TEXT NOT NULL DEFAULT 'Monthly',
  StartDate TEXT NOT NULL,
  EndDate TEXT,
  CurrencyCode TEXT NOT NULL DEFAULT 'USD',
  IsActive BOOLEAN NOT NULL DEFAULT 1 CHECK (IsActive IN (0, 1)),
  Notes TEXT,
  Key TEXT,
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER)),
  CHECK (EndDate IS NULL OR EndDate >= StartDate)
);
CREATE UNIQUE INDEX IF NOT EXISTS ux_Budgets_Key ON Budgets(Key) WHERE Key IS NOT NULL;
CREATE INDEX IF NOT EXISTS ix_Budgets_TrashedAt ON Budgets(TrashedAt);
CREATE TRIGGER IF NOT EXISTS trg_Budgets_updated AFTER UPDATE ON Budgets FOR EACH ROW WHEN NEW.UpdatedAt = OLD.UpdatedAt
BEGIN UPDATE Budgets SET UpdatedAt = (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER)) WHERE ID = NEW.ID; END;

-- BudgetLines (Finances)
CREATE TABLE IF NOT EXISTS BudgetLines (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  BudgetID INTEGER NOT NULL REFERENCES Budgets(ID),
  CategoryID INTEGER REFERENCES Categories(ID),
  AccountID INTEGER REFERENCES Accounts(ID),
  Name TEXT NOT NULL,
  PlannedAmount DECIMAL(12,2) NOT NULL,
  RollsOver BOOLEAN NOT NULL DEFAULT 0 CHECK (RollsOver IN (0, 1)),
  AlertPercent DECIMAL(5,2),
  SortOrder INTEGER,
  Key TEXT,
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER))
);
CREATE UNIQUE INDEX IF NOT EXISTS ux_BudgetLines_Key ON BudgetLines(Key) WHERE Key IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS ux_BudgetLines_BudgetID_CategoryID ON BudgetLines(BudgetID, CategoryID) WHERE BudgetID IS NOT NULL AND CategoryID IS NOT NULL;
CREATE INDEX IF NOT EXISTS ix_BudgetLines_BudgetID ON BudgetLines(BudgetID);
CREATE INDEX IF NOT EXISTS ix_BudgetLines_CategoryID ON BudgetLines(CategoryID);
CREATE INDEX IF NOT EXISTS ix_BudgetLines_AccountID ON BudgetLines(AccountID);
CREATE INDEX IF NOT EXISTS ix_BudgetLines_TrashedAt ON BudgetLines(TrashedAt);
CREATE TRIGGER IF NOT EXISTS trg_BudgetLines_updated AFTER UPDATE ON BudgetLines FOR EACH ROW WHEN NEW.UpdatedAt = OLD.UpdatedAt
BEGIN UPDATE BudgetLines SET UpdatedAt = (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER)) WHERE ID = NEW.ID; END;

-- TaxReturns (Finances). Left out until their tables are added: UserID, StateID
CREATE TABLE IF NOT EXISTS TaxReturns (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  PersonID INTEGER NOT NULL REFERENCES People(ID),
  SpousePersonID INTEGER REFERENCES People(ID),
  TaxYear INTEGER NOT NULL,
  Jurisdiction TEXT NOT NULL DEFAULT 'Federal',
  FilingStatus TEXT,
  Status TEXT NOT NULL DEFAULT 'Not Started',
  FiledDate TEXT,
  RefundOrAmountOwed DECIMAL(12,2),
  FileURL TEXT,
  Key TEXT,
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER))
);
CREATE UNIQUE INDEX IF NOT EXISTS ux_TaxReturns_Key ON TaxReturns(Key) WHERE Key IS NOT NULL;
CREATE INDEX IF NOT EXISTS ix_TaxReturns_PersonID ON TaxReturns(PersonID);
CREATE INDEX IF NOT EXISTS ix_TaxReturns_SpousePersonID ON TaxReturns(SpousePersonID);
CREATE INDEX IF NOT EXISTS ix_TaxReturns_TrashedAt ON TaxReturns(TrashedAt);
CREATE TRIGGER IF NOT EXISTS trg_TaxReturns_updated AFTER UPDATE ON TaxReturns FOR EACH ROW WHEN NEW.UpdatedAt = OLD.UpdatedAt
BEGIN UPDATE TaxReturns SET UpdatedAt = (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER)) WHERE ID = NEW.ID; END;

-- TaxDocuments (Finances). Left out until their tables are added: UserID
CREATE TABLE IF NOT EXISTS TaxDocuments (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  PersonID INTEGER NOT NULL REFERENCES People(ID),
  TaxReturnID INTEGER REFERENCES TaxReturns(ID),
  TaxYear INTEGER NOT NULL,
  DocumentType TEXT NOT NULL,
  IssuerOrganizationID INTEGER REFERENCES Organizations(ID),
  Amount DECIMAL(14,2),
  ReceivedDate TEXT,
  FileURL TEXT,
  Key TEXT,
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER))
);
CREATE UNIQUE INDEX IF NOT EXISTS ux_TaxDocuments_Key ON TaxDocuments(Key) WHERE Key IS NOT NULL;
CREATE INDEX IF NOT EXISTS ix_TaxDocuments_PersonID ON TaxDocuments(PersonID);
CREATE INDEX IF NOT EXISTS ix_TaxDocuments_TaxReturnID ON TaxDocuments(TaxReturnID);
CREATE INDEX IF NOT EXISTS ix_TaxDocuments_IssuerOrganizationID ON TaxDocuments(IssuerOrganizationID);
CREATE INDEX IF NOT EXISTS ix_TaxDocuments_TrashedAt ON TaxDocuments(TrashedAt);
CREATE TRIGGER IF NOT EXISTS trg_TaxDocuments_updated AFTER UPDATE ON TaxDocuments FOR EACH ROW WHEN NEW.UpdatedAt = OLD.UpdatedAt
BEGIN UPDATE TaxDocuments SET UpdatedAt = (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER)) WHERE ID = NEW.ID; END;

-- Transactions arrived, so Appointments gets its link
ALTER TABLE Appointments ADD COLUMN TransactionID INTEGER REFERENCES Transactions(ID);
CREATE INDEX IF NOT EXISTS ix_Appointments_TransactionID ON Appointments(TransactionID);

-- Transactions arrived, so FuelLogs gets its link
ALTER TABLE FuelLogs ADD COLUMN TransactionID INTEGER REFERENCES Transactions(ID);
CREATE INDEX IF NOT EXISTS ix_FuelLogs_TransactionID ON FuelLogs(TransactionID);

-- Transactions arrived, so MaintenanceLogs gets its link
ALTER TABLE MaintenanceLogs ADD COLUMN TransactionID INTEGER REFERENCES Transactions(ID);
CREATE INDEX IF NOT EXISTS ix_MaintenanceLogs_TransactionID ON MaintenanceLogs(TransactionID);

-- Accounts arrived, so RecurringTransactions gets its link
ALTER TABLE RecurringTransactions ADD COLUMN AccountID INTEGER REFERENCES Accounts(ID);
CREATE INDEX IF NOT EXISTS ix_RecurringTransactions_AccountID ON RecurringTransactions(AccountID);

-- Transactions arrived, so ServiceRecords gets its link
ALTER TABLE ServiceRecords ADD COLUMN TransactionID INTEGER REFERENCES Transactions(ID);
CREATE INDEX IF NOT EXISTS ix_ServiceRecords_TransactionID ON ServiceRecords(TransactionID);
