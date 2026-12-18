-- From commons 1.18.1: changes to tables this app copied. Edit before applying if this app needs something different.
-- PersonDocuments (your copy: commons 1.17.0)
ALTER TABLE PersonDocuments ADD COLUMN RenewalRuleID INTEGER REFERENCES DocumentRenewalRules(ID);
CREATE INDEX IF NOT EXISTS ix_PersonDocuments_RenewalRuleID ON PersonDocuments(RenewalRuleID);
