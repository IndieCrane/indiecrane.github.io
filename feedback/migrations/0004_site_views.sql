-- New aggregate only; leaves existing comments, likes and CMS untouched.
CREATE TABLE IF NOT EXISTS site_view_totals (
  id INTEGER PRIMARY KEY CHECK(id = 1),
  day TEXT NOT NULL,
  today INTEGER NOT NULL CHECK(today >= 0),
  total INTEGER NOT NULL CHECK(total >= today)
);
