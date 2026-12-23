-- =============================================================================
-- Migration 020: Persistent Shared Login Rate Limiting (MySQL 8.4 LTS)
-- =============================================================================
-- Replaces single-process in-memory login rate limiting with a shared InnoDB
-- table suitable for multi-instance production deployments and restart safety.
-- =============================================================================

CREATE TABLE IF NOT EXISTS `login_attempts` (
  `attempt_key` VARCHAR(191) NOT NULL,
  `attempt_count` INT UNSIGNED NOT NULL DEFAULT 1,
  `reset_at` DATETIME NOT NULL,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`attempt_key`),
  KEY `idx_login_attempts_reset_at` (`reset_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
