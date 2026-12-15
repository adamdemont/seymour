-- From commons 1.20.0: RecurringTransactions. Edit before applying if this app needs something different.

-- RecurringTransactions (Finances). Left out until their tables are added: AccountID
CREATE TABLE IF NOT EXISTS RecurringTransactions (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  PayeeName TEXT NOT NULL,
  PayeeOrganizationID INTEGER REFERENCES Organizations(ID),
  PayeePersonID INTEGER REFERENCES People(ID),
  PersonOrganizationID INTEGER REFERENCES PersonOrganizations(ID),
  CategoryID INTEGER REFERENCES Categories(ID),
  Amount DECIMAL(14,2) NOT NULL,
  IsVariableAmount BOOLEAN NOT NULL DEFAULT 0 CHECK (IsVariableAmount IN (0, 1)),
  Frequency TEXT NOT NULL,
  NextDueDate TEXT NOT NULL,
  EndDate TEXT,
  IsAutoPay BOOLEAN NOT NULL DEFAULT 0 CHECK (IsAutoPay IN (0, 1)),
  IsActive BOOLEAN NOT NULL DEFAULT 1 CHECK (IsActive IN (0, 1)),
  Key TEXT,
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER)),
  CHECK (((PayeeOrganizationID IS NOT NULL) + (PayeePersonID IS NOT NULL)) <= 1)
);
CREATE UNIQUE INDEX IF NOT EXISTS ux_RecurringTransactions_Key ON RecurringTransactions(Key) WHERE Key IS NOT NULL;
CREATE INDEX IF NOT EXISTS ix_RecurringTransactions_PayeeOrganizationID ON RecurringTransactions(PayeeOrganizationID);
CREATE INDEX IF NOT EXISTS ix_RecurringTransactions_PayeePersonID ON RecurringTransactions(PayeePersonID);
CREATE INDEX IF NOT EXISTS ix_RecurringTransactions_PersonOrganizationID ON RecurringTransactions(PersonOrganizationID);
CREATE INDEX IF NOT EXISTS ix_RecurringTransactions_CategoryID ON RecurringTransactions(CategoryID);
CREATE INDEX IF NOT EXISTS ix_RecurringTransactions_TrashedAt ON RecurringTransactions(TrashedAt);
CREATE TRIGGER IF NOT EXISTS trg_RecurringTransactions_updated AFTER UPDATE ON RecurringTransactions FOR EACH ROW WHEN NEW.UpdatedAt = OLD.UpdatedAt
BEGIN UPDATE RecurringTransactions SET UpdatedAt = (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER)) WHERE ID = NEW.ID; END;
