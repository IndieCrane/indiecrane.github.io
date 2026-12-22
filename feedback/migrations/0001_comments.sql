CREATE TABLE comments (
  id INTEGER PRIMARY KEY,
  page TEXT NOT NULL,
  nickname TEXT NOT NULL,
  body TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending', 'approved')),
  reply TEXT NOT NULL DEFAULT '',
  created INTEGER NOT NULL
);
CREATE INDEX comments_page_status ON comments(page, status, id);
CREATE INDEX comments_pending ON comments(id) WHERE status='pending';
CREATE TABLE rate_windows (
  bucket TEXT NOT NULL,
  started INTEGER NOT NULL,
  count INTEGER NOT NULL,
  PRIMARY KEY(bucket, started)
);
CREATE INDEX rate_windows_started ON rate_windows(started);
