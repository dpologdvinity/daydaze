-- Expired sessions are deleted in batches as new ones start; this index lets
-- that delete find them without scanning the table.
CREATE INDEX sessions_expires ON sessions (expires_at);
