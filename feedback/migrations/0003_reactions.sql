CREATE TABLE IF NOT EXISTS reactions (
  target TEXT NOT NULL,
  visitor TEXT NOT NULL,
  PRIMARY KEY(target, visitor)
);
CREATE TABLE IF NOT EXISTS reaction_totals (
  target TEXT PRIMARY KEY,
  total INTEGER NOT NULL CHECK(total >= 0)
);
CREATE TRIGGER IF NOT EXISTS reaction_insert AFTER INSERT ON reactions BEGIN
  INSERT INTO reaction_totals VALUES(NEW.target, 1)
  ON CONFLICT(target) DO UPDATE SET total=total+1;
END;
CREATE TRIGGER IF NOT EXISTS reaction_delete AFTER DELETE ON reactions BEGIN
  UPDATE reaction_totals SET total=total-1 WHERE target=OLD.target;
END;
