-- Persistent account-only clubs. Tier is selected by the server, and all
-- current users belong to the 13+ tier. The owner is also an active member.
CREATE TABLE clubs (
  id TEXT PRIMARY KEY,
  owner_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name TEXT NOT NULL,
  interest TEXT NOT NULL,
  badge TEXT NOT NULL,
  color TEXT NOT NULL,
  listed INTEGER NOT NULL CHECK (listed IN (0, 1)),
  tier INTEGER NOT NULL CHECK (tier IN (13, 18)),
  updated_at INTEGER NOT NULL
);
CREATE UNIQUE INDEX club_owner_name ON clubs(owner_id, lower(name));
CREATE INDEX club_directory ON clubs(tier, listed, updated_at DESC);

CREATE TABLE club_members (
  club_id TEXT NOT NULL REFERENCES clubs(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  status TEXT NOT NULL CHECK (status IN ('active', 'pending')),
  at INTEGER NOT NULL,
  PRIMARY KEY (club_id, user_id)
);
CREATE INDEX club_members_user ON club_members(user_id, status, at);
CREATE INDEX club_members_status ON club_members(club_id, status, at);
CREATE TRIGGER club_owner_membership AFTER INSERT ON clubs
BEGIN
  INSERT INTO club_members(club_id, user_id, status, at)
  VALUES (NEW.id, NEW.owner_id, 'active', NEW.updated_at);
END;
CREATE TRIGGER club_owner_activity AFTER UPDATE OF status ON club_members
WHEN NEW.status = 'active' AND OLD.status = 'pending'
BEGIN
  UPDATE clubs SET updated_at = MAX(updated_at, NEW.at) WHERE id = NEW.club_id;
END;

-- Reports retain only the name and accountable owner at submission; disbanding
-- a club must not delete evidence before a moderator can review it.
CREATE TABLE club_reports (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  club_id TEXT NOT NULL,
  name TEXT NOT NULL,
  owner_id TEXT NOT NULL,
  reporter_id TEXT NOT NULL,
  at INTEGER NOT NULL,
  UNIQUE(club_id, reporter_id)
);
