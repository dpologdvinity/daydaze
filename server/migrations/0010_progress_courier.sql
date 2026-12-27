-- Server-issued courier contracts so each delivery settles Street XP once.
CREATE TABLE courier_contracts (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  drop_index INTEGER NOT NULL,
  ends_at INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'active',
  health INTEGER,
  xp_awarded INTEGER,
  created_at INTEGER NOT NULL,
  settled_at INTEGER
);
CREATE INDEX courier_contracts_user_status ON courier_contracts (user_id, status);
