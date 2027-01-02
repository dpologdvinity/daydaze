-- An account's server-dealt contract board and history. Existing accounts
-- deal their first board when they open the phone.
ALTER TABLE progress ADD COLUMN contracts TEXT NOT NULL DEFAULT 'null';
