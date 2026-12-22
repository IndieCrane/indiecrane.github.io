CREATE TABLE admin_sessions (
  token_hash TEXT PRIMARY KEY,
  expires INTEGER NOT NULL
);
CREATE INDEX admin_sessions_expiry ON admin_sessions(expires);
