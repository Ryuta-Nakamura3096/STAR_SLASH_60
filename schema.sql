-- STAR SLASH 60 ranking table schema & initial seed data for Cloudflare D1

CREATE TABLE IF NOT EXISTS rankings (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  score INTEGER NOT NULL,
  max_combo INTEGER NOT NULL DEFAULT 0,
  defeated INTEGER NOT NULL DEFAULT 0,
  rank_grade TEXT NOT NULL,
  created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_rankings_score
  ON rankings(score DESC, max_combo DESC, created_at ASC);

INSERT OR IGNORE INTO rankings (id, name, score, max_combo, defeated, rank_grade, created_at) VALUES
  ('seed-1', 'ギャラクシー王', 26500, 48, 36, 'SS', '2026-12-01T10:00:00.000Z'),
  ('seed-2', '蒼き流星', 21400, 41, 30, 'S', '2026-12-02T11:30:00.000Z'),
  ('seed-3', '音速ファルコン', 17800, 34, 25, 'S', '2026-12-03T14:20:00.000Z'),
  ('seed-4', '銀河エース', 14200, 29, 21, 'A', '2026-12-04T16:10:00.000Z'),
  ('seed-5', 'スターハンター', 11300, 24, 16, 'A', '2026-12-05T17:45:00.000Z'),
  ('seed-6', 'コメット騎士', 8600, 18, 12, 'B', '2026-12-06T12:00:00.000Z'),
  ('seed-7', 'キラメキ隊長', 5900, 13, 8, 'B', '2026-12-07T09:15:00.000Z'),
  ('seed-8', 'ルーキー星人', 3200, 7, 4, 'C', '2026-12-08T15:00:00.000Z');
