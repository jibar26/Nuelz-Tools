-- Nuelz Toolz — MySQL / MariaDB Schema for cPanel Shared Hosting
-- STRICT PRIVACY POLICY: ZERO uploaded files are stored in this database.
-- Only lightweight non-file metadata (QR shortlinks, anonymous counters, user feedback).

CREATE TABLE IF NOT EXISTS floral_qr_links (
  slug VARCHAR(24) NOT NULL PRIMARY KEY,
  target_url TEXT NOT NULL,
  flower_theme VARCHAR(32) NOT NULL DEFAULT 'rose-berry',
  title VARCHAR(120) DEFAULT '',
  views INT UNSIGNED NOT NULL DEFAULT 0,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_floral_qr_created (created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS tool_usage_stats (
  tool_id VARCHAR(64) NOT NULL PRIMARY KEY,
  uses_count BIGINT UNSIGNED NOT NULL DEFAULT 0,
  updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  INDEX idx_tool_stats_count (uses_count)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS tool_feedback (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  category VARCHAR(32) NOT NULL DEFAULT 'suggestion',
  message TEXT NOT NULL,
  tool_id VARCHAR(64) DEFAULT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
