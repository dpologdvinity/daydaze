-- Session creation purges expired rows by timestamp.
CREATE INDEX sessions_expiry ON sessions (expires_at);
