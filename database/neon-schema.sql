-- Nuelz Toolz — PostgreSQL Schema (Neon Postgres for Vercel Demo)
-- STRICT PRIVACY POLICY: Zero uploaded files or personal documents are stored here.
-- Only non-file metadata (QR shortlinks, anonymous tool counters, user feedback).

CREATE TABLE IF NOT EXISTS floral_qr_links (
  slug VARCHAR(24) PRIMARY KEY,
  target_url TEXT NOT NULL,
  flower_theme VARCHAR(32) NOT NULL DEFAULT 'rose-berry',
  title VARCHAR(120) DEFAULT '',
  views INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS tool_usage_stats (
  tool_id VARCHAR(64) PRIMARY KEY,
  uses_count BIGINT NOT NULL DEFAULT 0,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS tool_feedback (
  id BIGSERIAL PRIMARY KEY,
  category VARCHAR(32) NOT NULL DEFAULT 'suggestion',
  message TEXT NOT NULL,
  tool_id VARCHAR(64) DEFAULT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_floral_qr_created ON floral_qr_links (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_tool_stats_count ON tool_usage_stats (uses_count DESC);
