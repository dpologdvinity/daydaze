-- Account-scoped shift settlement receipts so retrying a finished shift
-- returns its original outcome without paying or counting twice.
CREATE TABLE progress_shift_receipts (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  settlement_id TEXT NOT NULL,
  job TEXT NOT NULL,
  right_count INTEGER NOT NULL,
  tips INTEGER NOT NULL,
  ladder TEXT NOT NULL,
  xp_awarded INTEGER NOT NULL,
  created_at INTEGER NOT NULL,
  PRIMARY KEY (user_id, settlement_id)
);
