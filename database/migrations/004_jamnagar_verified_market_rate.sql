-- =============================================================================
-- JEWELFLOW SMART JEWELLERY ERP — MIGRATION 004 (JAMNAGAR VERIFIED MARKET RATE)
-- Target: MySQL 8 / MariaDB
-- =============================================================================

USE newjewel;

ALTER TABLE `live_rate_snapshots`
  ADD COLUMN IF NOT EXISTS `market_mode` VARCHAR(32) NOT NULL DEFAULT 'spot_adjusted' AFTER `pricing_basis`,
  ADD COLUMN IF NOT EXISTS `external_gold_24k_per_gm` DECIMAL(12,2) NULL AFTER `usd_inr_rate`,
  ADD COLUMN IF NOT EXISTS `external_silver_999_per_gm` DECIMAL(12,2) NULL AFTER `external_gold_24k_per_gm`;

INSERT IGNORE INTO `system_settings` (`setting_key`, `setting_group`, `setting_value`) VALUES
  ('jamnagar_market_mode', 'Rates', 'spot_adjusted'),
  ('jamnagar_verified_gold_24k_per_gm', 'Rates', ''),
  ('jamnagar_verified_silver_999_per_gm', 'Rates', ''),
  ('jamnagar_verified_by', 'Rates', ''),
  ('jamnagar_verified_updated_at', 'Rates', '');

INSERT IGNORE INTO `settings` (`setting_key`, `setting_group`, `setting_value`) VALUES
  ('jamnagar_market_mode', 'Rates', 'spot_adjusted'),
  ('jamnagar_verified_gold_24k_per_gm', 'Rates', ''),
  ('jamnagar_verified_silver_999_per_gm', 'Rates', ''),
  ('jamnagar_verified_by', 'Rates', ''),
  ('jamnagar_verified_updated_at', 'Rates', '');

INSERT IGNORE INTO `schema_migrations` (`version`, `name`, `checksum`)
VALUES ('004', '004_jamnagar_verified_market_rate', 'mysql-004');
