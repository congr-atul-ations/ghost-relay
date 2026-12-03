CREATE TABLE rounds (
  id TEXT PRIMARY KEY,
  mode TEXT NOT NULL CHECK (mode IN ('quick', 'classic', 'extended')),
  deck TEXT NOT NULL,
  started_at INTEGER NOT NULL
) STRICT;

CREATE INDEX rounds_by_age ON rounds (started_at);
