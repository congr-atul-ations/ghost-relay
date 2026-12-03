CREATE TABLE scores (
  round_id TEXT PRIMARY KEY REFERENCES rounds (id),
  player TEXT NOT NULL CHECK (length(player) BETWEEN 2 AND 20),
  moves INTEGER NOT NULL CHECK (moves >= 6),
  submitted_at INTEGER NOT NULL
) STRICT;

CREATE INDEX scores_by_rank ON scores (moves, submitted_at, round_id);
