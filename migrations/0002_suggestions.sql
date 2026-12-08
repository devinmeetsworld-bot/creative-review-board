-- Copy edit suggestions from client links. The Worker also creates this table on first use.
CREATE TABLE IF NOT EXISTS suggestions (
  id TEXT PRIMARY KEY, board_id TEXT NOT NULL, item_id TEXT NOT NULL,
  author TEXT NOT NULL DEFAULT '', note TEXT NOT NULL DEFAULT '',
  proposed TEXT NOT NULL, base TEXT NOT NULL, applied TEXT,
  status TEXT NOT NULL DEFAULT 'pending', created INTEGER NOT NULL, resolved INTEGER
);
CREATE INDEX IF NOT EXISTS suggestions_board_status ON suggestions (board_id, status);
