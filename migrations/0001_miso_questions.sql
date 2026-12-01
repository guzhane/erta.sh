-- Anonymous Ask Miso question log (zero visitor identifiers; 90-day retention pruned by Worker cron).
CREATE TABLE IF NOT EXISTS questions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  asked_at TEXT NOT NULL,
  question TEXT NOT NULL,
  answer TEXT,
  action TEXT,
  model TEXT NOT NULL,
  input_tokens INTEGER,
  output_tokens INTEGER,
  ok INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_questions_asked_at ON questions (asked_at);
