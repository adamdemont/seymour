-- From commons 1.19.0: changes to tables this app copied. Edit before applying if this app needs something different.
-- PersonEducation (your copy: commons 1.4.0)
ALTER TABLE PersonEducation ADD COLUMN Location TEXT;
ALTER TABLE PersonEducation ADD COLUMN PlaceKey TEXT;
ALTER TABLE PersonEducation ADD COLUMN WorkArrangement TEXT;

-- PersonOrganizations (your copy: commons 1.4.0)
ALTER TABLE PersonOrganizations ADD COLUMN Location TEXT;
ALTER TABLE PersonOrganizations ADD COLUMN PlaceKey TEXT;
ALTER TABLE PersonOrganizations ADD COLUMN WorkArrangement TEXT;
