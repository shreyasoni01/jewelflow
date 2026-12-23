-- =============================================================================
-- JEWELFLOW SMART JEWELLERY ERP — MIGRATION 005 (LIVE MARKET MOVEMENT & TIMESTAMPS)
-- Target: MySQL 8 / MariaDB
-- =============================================================================

USE newjewel;

ALTER TABLE `live_rate_snapshots`
  ADD COLUMN IF NOT EXISTS `prev_external_gold_24k_per_gm` DECIMAL(12,2) NULL AFTER `external_silver_999_per_gm`,
  ADD COLUMN IF NOT EXISTS `prev_external_silver_999_per_gm` DECIMAL(12,2) NULL AFTER `prev_external_gold_24k_per_gm`,
  ADD COLUMN IF NOT EXISTS `price_change_24k_per_gm` DECIMAL(12,2) NOT NULL DEFAULT 0 AFTER `silver_900_per_gm`,
  ADD COLUMN IF NOT EXISTS `price_change_percent_24k` DECIMAL(10,4) NOT NULL DEFAULT 0 AFTER `price_change_24k_per_gm`,
  ADD COLUMN IF NOT EXISTS `silver_price_change_per_gm` DECIMAL(12,2) NOT NULL DEFAULT 0 AFTER `price_change_percent_24k`,
  ADD COLUMN IF NOT EXISTS `silver_price_change_percent` DECIMAL(10,4) NOT NULL DEFAULT 0 AFTER `silver_price_change_per_gm`,
  ADD COLUMN IF NOT EXISTS `market_direction` VARCHAR(16) NOT NULL DEFAULT 'flat' AFTER `silver_price_change_percent`,
  ADD COLUMN IF NOT EXISTS `last_attempt_at` VARCHAR(64) NULL AFTER `fetched_at`;

UPDATE `system_settings`
SET `setting_value` = 'spot_adjusted', `updated_at` = NOW()
WHERE `setting_key` = 'jamnagar_market_mode';

UPDATE `settings`
SET `setting_value` = 'spot_adjusted', `updated_at` = NOW()
WHERE `setting_key` = 'jamnagar_market_mode';

INSERT IGNORE INTO `schema_migrations` (`version`, `name`, `checksum`)
VALUES ('005', '005_live_market_movement_and_timestamps', 'mysql-005');
