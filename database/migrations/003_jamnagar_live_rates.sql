-- =============================================================================
-- JEWELFLOW SMART JEWELLERY ERP — MIGRATION 003 (JAMNAGAR LIVE RATES & 900S)
-- Target: MySQL 8 / MariaDB
-- =============================================================================

USE newjewel;

CREATE TABLE IF NOT EXISTS `live_rate_snapshots` (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT PRIMARY KEY,
  provider_id VARCHAR(64) NOT NULL,
  provider_name VARCHAR(191) NOT NULL,
  pricing_basis VARCHAR(191) NOT NULL,
  market_location VARCHAR(191) NOT NULL DEFAULT 'Jamnagar, Gujarat, India',
  raw_usd_oz_gold DECIMAL(14,4) NULL,
  raw_usd_oz_silver DECIMAL(14,4) NULL,
  usd_inr_rate DECIMAL(12,4) NULL,
  gold_24k_per_gm DECIMAL(12,2) NULL,
  gold_22k_per_gm DECIMAL(12,2) NULL,
  gold_18k_per_gm DECIMAL(12,2) NULL,
  gold_14k_per_gm DECIMAL(12,2) NULL,
  silver_999_per_gm DECIMAL(12,2) NULL,
  silver_925_per_gm DECIMAL(12,2) NULL,
  silver_900_per_gm DECIMAL(12,2) NULL,
  local_gold_adjustment_per_gm DECIMAL(12,2) NOT NULL DEFAULT 0,
  local_silver_adjustment_per_gm DECIMAL(12,2) NOT NULL DEFAULT 0,
  includes_import_duty TINYINT(1) NOT NULL DEFAULT 0,
  includes_gst TINYINT(1) NOT NULL DEFAULT 0,
  formula_summary TEXT NULL,
  provider_timestamp VARCHAR(128) NULL,
  fetched_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  freshness_status VARCHAR(32) NOT NULL DEFAULT 'LIVE',
  last_error TEXT NULL,
  raw_meta_json TEXT NULL,
  INDEX `idx_live_rate_snapshots_fetched` (`fetched_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

UPDATE `metal_rates`
SET `data_source` = 'Seeded'
WHERE `data_source` = 'Manual'
  AND `source` = 'IBJA Morning Fix'
  AND (`entered_by` = 'System' OR (`entered_by` = 'Vikramaditya Zaveri' AND `id` <= 20));

INSERT IGNORE INTO `purities` (`metal_id`, `code`, `name`, `fineness`, `is_active`)
SELECT `id`, '900S', 'Silver 900 (Coin Silver)', 0.900, 1
FROM `metals`
WHERE `code` = 'AG';

INSERT IGNORE INTO `purity_master` (`metal_id`, `code`, `name`, `fineness`, `karat_label`, `is_active`)
SELECT `metal_id`, `code`, `name`, `fineness`, `code`, `is_active`
FROM `purities`
WHERE `code` = '900S';

INSERT IGNORE INTO `system_settings` (`setting_key`, `setting_group`, `setting_value`) VALUES
  ('live_rate_provider', 'Rates', 'auto'),
  ('live_rate_cache_ttl_sec', 'Rates', '30'),
  ('jamnagar_market_location', 'Rates', 'Jamnagar, Gujarat, India'),
  ('jamnagar_gold_24k_adjustment_per_gm', 'Rates', '0'),
  ('jamnagar_silver_999_adjustment_per_gm', 'Rates', '0'),
  ('jamnagar_includes_import_duty', 'Rates', '0'),
  ('jamnagar_includes_gst', 'Rates', '0'),
  ('jamnagar_rate_basis_note', 'Rates', 'International Spot INR Equivalent (before Customs Duty & 3% GST unless local adjustment is configured)');

INSERT IGNORE INTO `settings` (`setting_key`, `setting_group`, `setting_value`) VALUES
  ('live_rate_provider', 'Rates', 'auto'),
  ('live_rate_cache_ttl_sec', 'Rates', '30'),
  ('jamnagar_market_location', 'Rates', 'Jamnagar, Gujarat, India'),
  ('jamnagar_gold_24k_adjustment_per_gm', 'Rates', '0'),
  ('jamnagar_silver_999_adjustment_per_gm', 'Rates', '0'),
  ('jamnagar_includes_import_duty', 'Rates', '0'),
  ('jamnagar_includes_gst', 'Rates', '0'),
  ('jamnagar_rate_basis_note', 'Rates', 'International Spot INR Equivalent (before Customs Duty & 3% GST unless local adjustment is configured)');

INSERT IGNORE INTO `schema_migrations` (`version`, `name`, `checksum`)
VALUES ('003', '003_jamnagar_live_rates', 'mysql-003');
