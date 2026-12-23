-- =============================================================================
-- JEWELFLOW SMART JEWELLERY ERP — MIGRATION 002 (RATE DATA SOURCE & TRACKING)
-- Target: MySQL 8 / MariaDB
-- =============================================================================

USE newjewel;

CREATE TABLE IF NOT EXISTS `schema_migrations` (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  version VARCHAR(64) NOT NULL UNIQUE,
  name VARCHAR(191) NOT NULL UNIQUE,
  checksum VARCHAR(64) NOT NULL,
  applied_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

ALTER TABLE `metal_rates`
  ADD COLUMN IF NOT EXISTS `data_source` VARCHAR(64) DEFAULT 'Manual' AFTER `source`;

UPDATE `metal_rates`
SET `data_source` = CASE
  WHEN entered_by = 'System' OR source LIKE '%IBJA Bullion Feed%' THEN 'Seeded'
  WHEN source LIKE '%Live%' OR source LIKE '%API%' THEN 'Live API'
  ELSE COALESCE(data_source, 'Manual')
END;

INSERT IGNORE INTO `schema_migrations` (version, name, checksum)
VALUES
  ('001', '001_initial_136_tables', 'mysql-001'),
  ('002', '002_rate_data_source', 'mysql-002');
