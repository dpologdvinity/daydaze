-- Club-night attendance and the daily challenges reached, so the server pays
-- their XP once: `events` is a JSON object of night id -> the end (ms) of the
-- last night attended, `challenges` is {"day": n, "done": [game, ...]}.
-- Existing rows take both from their stored cloud save (the server has no
-- other record of them, and the save overlay would otherwise wipe them); an
-- unreadable save or none means no claims.
ALTER TABLE progress ADD COLUMN events TEXT NOT NULL DEFAULT '{}';
ALTER TABLE progress ADD COLUMN challenges TEXT NOT NULL DEFAULT '{"day":0,"done":[]}';
UPDATE progress SET
  events = COALESCE(
    (SELECT json_extract(s.data, '$.progression.events')
       FROM saves s
      WHERE s.user_id = progress.user_id AND json_valid(s.data)),
    '{}'
  ),
  challenges = COALESCE(
    (SELECT json_extract(s.data, '$.challenges')
       FROM saves s
      WHERE s.user_id = progress.user_id AND json_valid(s.data)),
    '{"day":0,"done":[]}'
  );
