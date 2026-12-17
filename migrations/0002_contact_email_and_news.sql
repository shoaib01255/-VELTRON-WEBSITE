-- Apply this after 0001_create_comments.sql. Existing messages remain available.
ALTER TABLE comments ADD COLUMN email TEXT NOT NULL DEFAULT '';

CREATE TABLE IF NOT EXISTS news (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL CHECK(length(title) BETWEEN 4 AND 120),
  category TEXT NOT NULL CHECK(category IN ('Project Update','Development','Ecosystem','Security','Service Notice')),
  summary TEXT NOT NULL CHECK(length(summary) BETWEEN 10 AND 240),
  content TEXT NOT NULL CHECK(length(content) BETWEEN 20 AND 10000),
  status TEXT NOT NULL DEFAULT 'draft' CHECK(status IN ('draft','published','archived')),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  published_at TEXT
);

CREATE INDEX IF NOT EXISTS idx_news_status_published ON news(status, published_at DESC);
CREATE INDEX IF NOT EXISTS idx_news_updated_at ON news(updated_at DESC);
