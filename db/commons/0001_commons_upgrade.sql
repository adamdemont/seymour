-- Seymour (December 15): kept for reference, never applied (docs/commons.md, "December 15 review, 1.12.1").
-- Declined is already a Seymour stage; Products.InStock is already there; LowestPrice comes from
-- ProductPrices; task favorites are TaskFavorites; ProductPrices.InStock isn't recorded per check yet.

-- From commons 1.12.1: changes to tables this app copied. Edit before applying if this app needs something different.
-- ApplicationStatusHistory (your copy: commons 1.0.0)
-- Status options, new: Declined (options aren't enforced in SQL; update the app's lists)

-- JobApplications (your copy: commons 1.4.0)
-- Status options, new: Declined (options aren't enforced in SQL; update the app's lists)
-- ClosedReason options, new: Declined (options aren't enforced in SQL; update the app's lists)

-- ProductPrices (your copy: commons 1.0.0)
ALTER TABLE ProductPrices ADD COLUMN InStock BOOLEAN CHECK (InStock IN (0, 1));

-- Products (your copy: commons 1.0.0)
ALTER TABLE Products ADD COLUMN InStock BOOLEAN CHECK (InStock IN (0, 1));
ALTER TABLE Products ADD COLUMN LowestPrice DECIMAL(12,2);
ALTER TABLE Products ADD COLUMN LowestPriceAt DATETIME;

-- Tasks (your copy: commons 1.0.0)
ALTER TABLE Tasks ADD COLUMN IsFavorite BOOLEAN NOT NULL DEFAULT 0 CHECK (IsFavorite IN (0, 1));
