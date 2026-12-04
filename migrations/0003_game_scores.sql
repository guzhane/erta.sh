-- Game high scores leaderboard table
CREATE TABLE IF NOT EXISTS game_scores (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  game TEXT NOT NULL,
  name TEXT NOT NULL,
  score INTEGER NOT NULL,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_game_scores_desc ON game_scores (game, score DESC, created_at ASC);
CREATE INDEX IF NOT EXISTS idx_game_scores_asc ON game_scores (game, score ASC, created_at ASC);
