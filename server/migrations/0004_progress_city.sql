-- The last city event (heist, chase) each account joined, as a JSON object of
-- kind -> slot, so the server pays an occurrence's XP once. Existing rows
-- start with no claims.
ALTER TABLE progress ADD COLUMN city TEXT NOT NULL DEFAULT '{}';
