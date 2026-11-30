-- The last city event (heist, chase) each account joined, as a JSON object of
-- kind -> slot, so the server pays an occurrence's XP once. Existing rows take
-- the claims from their stored cloud save (the server has no other record of
-- them yet, and the save overlay would otherwise wipe them); an unreadable
-- save or none means no claims.
ALTER TABLE progress ADD COLUMN city TEXT NOT NULL DEFAULT '{}';
UPDATE progress SET city = COALESCE(
  (SELECT json_extract(s.data, '$.progression.city')
     FROM saves s
    WHERE s.user_id = progress.user_id AND json_valid(s.data)),
  '{}'
);
