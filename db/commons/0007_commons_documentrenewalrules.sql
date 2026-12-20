-- From commons 1.18.1: DocumentRenewalRules. Edit before applying if this app needs something different.

-- DocumentRenewalRules (Personal Documents)
CREATE TABLE IF NOT EXISTS DocumentRenewalRules (
  ID INTEGER PRIMARY KEY AUTOINCREMENT,
  DocumentType TEXT NOT NULL,
  IssuingPlaceKey TEXT NOT NULL,
  Variant TEXT NOT NULL DEFAULT 'Standard',
  ValidYears INTEGER,
  RenewEarliestMonths INTEGER,
  SuggestedLeadDays INTEGER,
  CanRenewOnline BOOLEAN CHECK (CanRenewOnline IN (0, 1)),
  RenewalURL TEXT,
  SourceURL TEXT NOT NULL,
  CheckedAt TEXT NOT NULL,
  Notes TEXT,
  Key TEXT,
  TrashedAt INTEGER,
  CreatedAt INTEGER NOT NULL DEFAULT (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER)),
  UpdatedAt INTEGER NOT NULL DEFAULT (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER)),
  UNIQUE (DocumentType, IssuingPlaceKey, Variant)
);
CREATE UNIQUE INDEX IF NOT EXISTS ux_DocumentRenewalRules_Key ON DocumentRenewalRules(Key) WHERE Key IS NOT NULL;
CREATE INDEX IF NOT EXISTS ix_DocumentRenewalRules_TrashedAt ON DocumentRenewalRules(TrashedAt);
CREATE TRIGGER IF NOT EXISTS trg_DocumentRenewalRules_updated AFTER UPDATE ON DocumentRenewalRules FOR EACH ROW WHEN NEW.UpdatedAt = OLD.UpdatedAt
BEGIN UPDATE DocumentRenewalRules SET UpdatedAt = (CAST((julianday('now') - 2440587.5) * 86400000 AS INTEGER)) WHERE ID = NEW.ID; END;

-- DocumentRenewalRules: standard list (8 rows; sources and licenses in the group's docs)
INSERT INTO DocumentRenewalRules (ID, DocumentType, IssuingPlaceKey, Variant, ValidYears, RenewEarliestMonths, SuggestedLeadDays, CanRenewOnline, RenewalURL, SourceURL, CheckedAt, Notes) VALUES (1, 'Passport', 'country:US', 'Standard', 10, NULL, 56, 1, 'https://travel.state.gov/content/travel/en/passports/have-passport/renew.html', 'https://travel.state.gov/content/travel/en/passports/have-passport/renew.html', '2026-12-15', 'Adult passports (issued at 16 or older) are valid 10 years. Renew online (routine service) or by mail if issued within the last 15 years. No earliest renewal date is stated. SuggestedLeadDays = routine processing (up to 6 weeks) + mail to the State Department (up to 2 weeks), per travel.state.gov/content/travel/en/passports/how-apply/processing-times.html; it doesn''t include return mail.');
INSERT INTO DocumentRenewalRules (ID, DocumentType, IssuingPlaceKey, Variant, ValidYears, RenewEarliestMonths, SuggestedLeadDays, CanRenewOnline, RenewalURL, SourceURL, CheckedAt, Notes) VALUES (2, 'Trusted Traveler', 'country:US', 'Global Entry', 5, 12, NULL, 1, 'https://ttp.dhs.gov', 'https://www.cbp.gov/travel/trusted-traveler-programs/frequently-asked-questions', '2026-12-15', 'Five-year membership (CBP). Renew on the Trusted Traveler Programs website. If you renew before it expires, benefits continue while the renewal is processed.');
INSERT INTO DocumentRenewalRules (ID, DocumentType, IssuingPlaceKey, Variant, ValidYears, RenewEarliestMonths, SuggestedLeadDays, CanRenewOnline, RenewalURL, SourceURL, CheckedAt, Notes) VALUES (3, 'Trusted Traveler', 'country:US', 'NEXUS', 5, 12, NULL, 1, 'https://ttp.dhs.gov', 'https://www.cbp.gov/travel/trusted-traveler-programs/nexus/apply-renew', '2026-12-15', NULL);
INSERT INTO DocumentRenewalRules (ID, DocumentType, IssuingPlaceKey, Variant, ValidYears, RenewEarliestMonths, SuggestedLeadDays, CanRenewOnline, RenewalURL, SourceURL, CheckedAt, Notes) VALUES (4, 'Trusted Traveler', 'country:US', 'SENTRI', 5, 12, NULL, 1, 'https://ttp.dhs.gov', 'https://www.cbp.gov/travel/trusted-traveler-programs/sentri/sentri-renewal', '2026-12-15', 'Early renewal doesn''t shorten membership: the new period starts the day after the old one ends (CBP).');
INSERT INTO DocumentRenewalRules (ID, DocumentType, IssuingPlaceKey, Variant, ValidYears, RenewEarliestMonths, SuggestedLeadDays, CanRenewOnline, RenewalURL, SourceURL, CheckedAt, Notes) VALUES (5, 'Trusted Traveler', 'country:US', 'FAST', 5, 12, NULL, 1, 'https://ttp.dhs.gov', 'https://www.cbp.gov/travel/trusted-traveler-programs/fast/fast-driver-program/fast-renewal', '2026-12-15', 'For commercial truck drivers. Early renewal doesn''t shorten membership (CBP).');
INSERT INTO DocumentRenewalRules (ID, DocumentType, IssuingPlaceKey, Variant, ValidYears, RenewEarliestMonths, SuggestedLeadDays, CanRenewOnline, RenewalURL, SourceURL, CheckedAt, Notes) VALUES (6, 'Trusted Traveler', 'country:US', 'TSA PreCheck', 5, 6, NULL, 1, 'https://www.tsa.gov/precheck/renew', 'https://tsa.gov/travel/frequently-asked-questions/how-do-i-renew-my-tsa-precheckr-membership', '2026-12-15', 'Renew online through an enrollment provider; the new period begins when the current one ends, so renewing early loses nothing (TSA). Global Entry, NEXUS and SENTRI include PreCheck.');
INSERT INTO DocumentRenewalRules (ID, DocumentType, IssuingPlaceKey, Variant, ValidYears, RenewEarliestMonths, SuggestedLeadDays, CanRenewOnline, RenewalURL, SourceURL, CheckedAt, Notes) VALUES (7, 'Driver''s License', 'state:US-FL', 'Standard', 8, 18, NULL, 1, 'https://www.flhsmv.gov/ddl/replace.html', 'https://www.flhsmv.gov/ddl/replace.html', '2026-12-15', 'Class E. Valid 6 years at age 80 and over (flhsmv.gov). Online renewal (MyDMV Portal) is allowed every other renewal; the next one must be in an office.');
INSERT INTO DocumentRenewalRules (ID, DocumentType, IssuingPlaceKey, Variant, ValidYears, RenewEarliestMonths, SuggestedLeadDays, CanRenewOnline, RenewalURL, SourceURL, CheckedAt, Notes) VALUES (8, 'State ID', 'state:US-FL', 'Standard', 8, 12, NULL, 1, 'https://www.flhsmv.gov/ddl/replace.html', 'https://www.flhsmv.gov/ddl/replace.html', '2026-12-15', 'ID cards issued after age 14. Online renewal (MyDMV Portal) is allowed every other renewal.');
