-- Finished order-station shifts, so the server pays their Hustle XP itself:
-- `shifts` is the shifts.ts record ({"day": n, "today": n, "worked": {job: n}})
-- that sets full or half pay, and `shift_at` is when (ms, server clock) the
-- last shift was paid, which spaces shifts apart. Existing rows take `shifts`
-- from their stored cloud save (the server has no other record, and the save
-- overlay would otherwise reset the day's count); an unreadable save or none
-- means no shifts. Every row starts with `shift_at` 0.
ALTER TABLE progress ADD COLUMN shifts TEXT NOT NULL DEFAULT '{"day":0,"today":0,"worked":{}}';
ALTER TABLE progress ADD COLUMN shift_at INTEGER NOT NULL DEFAULT 0;
UPDATE progress SET
  shifts = COALESCE(
    (SELECT json_extract(s.data, '$.shifts')
       FROM saves s
      WHERE s.user_id = progress.user_id AND json_valid(s.data)),
    '{"day":0,"today":0,"worked":{}}'
  );
