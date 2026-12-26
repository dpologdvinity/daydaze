-- Permanent hobby milestones paid once per account, stored with XP.
ALTER TABLE progress ADD COLUMN hobbies TEXT NOT NULL DEFAULT '[]';
