-- Items lifted from shop counters, so the server pays each one's Street XP
-- once per account: `lifted` is a JSON array of item ids. Existing rows take
-- the ids from their stored cloud save's `crime.stolen` tags (the server has
-- no other record, and every lift already paid would otherwise pay again); an
-- unreadable save or none means nothing lifted.
ALTER TABLE progress ADD COLUMN lifted TEXT NOT NULL DEFAULT '[]';
UPDATE progress SET
  lifted = COALESCE(
    (SELECT json_group_array(j.key)
       FROM saves s, json_each(s.data, '$.crime.stolen') j
      WHERE s.user_id = progress.user_id AND json_valid(s.data)),
    '[]'
  );
