-- Retried completion IDs share the score's atomic progress revision.
CREATE TABLE progress_score_receipts (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  operation_id TEXT NOT NULL,
  PRIMARY KEY (user_id, operation_id)
);
