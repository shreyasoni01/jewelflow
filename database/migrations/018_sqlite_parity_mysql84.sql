-- =============================================================================
-- Migration 018: MySQL 8.4 LTS Schema Parity Alignment
-- =============================================================================
-- Filename retained for compatibility with existing schema_migrations history.
-- Ensures master_dropdown_options, ornament_label_settings, and all expected
-- columns/indexes exist on upgraded MySQL 8.4 databases.
--
-- Notes:
--   - Uses idempotent ALTER TABLE statements handled safely by
--     backend/config/database.js (skips duplicate columns/indexes).
--   - Preserves the 5 legacy rate tables (metal_rates, metal_rate_history,
--     live_rate_snapshots, rate_approvals, rate_sources) untouched as empty
--     compatibility tables so no historical data is ever silently dropped.
-- =============================================================================

-- =============================================================================
-- Ensure tables that existed in database/schema.sql but were missing from
-- migrations 001-017 exist before altering them (fixes upgrade path on
-- existing MySQL/MariaDB `newjewel` databases).
-- =============================================================================
CREATE TABLE IF NOT EXISTS `master_dropdown_options` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `group_key` VARCHAR(64) NOT NULL,
  `code` VARCHAR(48) NOT NULL DEFAULT '',
  `label` VARCHAR(160) NOT NULL,
  `meta_json` LONGTEXT NOT NULL,
  `display_order` INT NOT NULL DEFAULT 1,
  `is_active` TINYINT(1) NOT NULL DEFAULT 1,
  `is_system` TINYINT(1) NOT NULL DEFAULT 0,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_mdo_group_label` (`group_key`, `label`),
  KEY `idx_mdo_group_order` (`group_key`, `display_order`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `ornament_label_settings` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `setting_key` VARCHAR(64) NOT NULL DEFAULT 'default',
  `selected_size` VARCHAR(32) NOT NULL DEFAULT '18x12mm',
  `custom_width_mm` DECIMAL(8,2) NOT NULL DEFAULT 18.00,
  `custom_height_mm` DECIMAL(8,2) NOT NULL DEFAULT 12.00,
  `showroom_name` VARCHAR(120) NOT NULL DEFAULT 'BANSI JEWELLERS',
  `fields_config_json` LONGTEXT NOT NULL,
  `updated_by` VARCHAR(120) NULL,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_ols_setting_key` (`setting_key`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- customers
ALTER TABLE `customers`
  ADD COLUMN `is_demo` TINYINT(1) NOT NULL DEFAULT 0;

-- ornament_label_settings (loop-tag strip printing parity from SQLite 020-022)
ALTER TABLE `ornament_label_settings`
  ADD COLUMN `strip_length_mm` DECIMAL(8,2) NOT NULL DEFAULT 30.00;
ALTER TABLE `ornament_label_settings`
  ADD COLUMN `strip_width_mm` DECIMAL(8,2) NOT NULL DEFAULT 2.50;
ALTER TABLE `ornament_label_settings`
  ADD COLUMN `corner_radius_mm` DECIMAL(8,2) NOT NULL DEFAULT 2.00;
ALTER TABLE `ornament_label_settings`
  ADD COLUMN `print_margin_mm` DECIMAL(8,2) NOT NULL DEFAULT 0.80;
ALTER TABLE `ornament_label_settings`
  ADD COLUMN `print_density` INT NOT NULL DEFAULT 100;

-- ornaments (archive + ornament type + unique opaque QR token from SQLite 021 & 024)
ALTER TABLE `ornaments`
  ADD COLUMN `ornament_type` VARCHAR(64) NULL;
ALTER TABLE `ornaments`
  ADD COLUMN `is_archived` TINYINT(1) NOT NULL DEFAULT 0;
ALTER TABLE `ornaments`
  ADD COLUMN `archived_at` DATETIME NULL;
ALTER TABLE `ornaments`
  ADD COLUMN `archived_by` VARCHAR(120) NULL;
ALTER TABLE `ornaments`
  ADD COLUMN `qr_token` VARCHAR(32) NULL;

ALTER TABLE `ornaments`
  ADD UNIQUE INDEX `uq_ornaments_qr_token` (`qr_token`);

-- quotations & quotation_items (rate provenance snapshot columns for historical integrity)
ALTER TABLE `quotations`
  ADD COLUMN `rate_source_basis` VARCHAR(64) NULL;
ALTER TABLE `quotations`
  ADD COLUMN `rate_source_provider` VARCHAR(120) NULL;
ALTER TABLE `quotations`
  ADD COLUMN `rate_source_timestamp` DATETIME NULL;
ALTER TABLE `quotations`
  ADD COLUMN `rate_source_synced_at` DATETIME NULL;
ALTER TABLE `quotations`
  ADD COLUMN `rate_source_market_basis` VARCHAR(64) NULL;
ALTER TABLE `quotations`
  ADD COLUMN `rate_locked_at` DATETIME NULL;

ALTER TABLE `quotation_items`
  ADD COLUMN `rate_source_basis` VARCHAR(64) NULL;
ALTER TABLE `quotation_items`
  ADD COLUMN `rate_source_provider` VARCHAR(120) NULL;
ALTER TABLE `quotation_items`
  ADD COLUMN `rate_source_timestamp` DATETIME NULL;

-- sales_invoices & sales_invoice_items (rate provenance snapshot columns for historical integrity)
ALTER TABLE `sales_invoices`
  ADD COLUMN `rate_source_basis` VARCHAR(64) NULL;
ALTER TABLE `sales_invoices`
  ADD COLUMN `rate_source_provider` VARCHAR(120) NULL;
ALTER TABLE `sales_invoices`
  ADD COLUMN `rate_source_timestamp` DATETIME NULL;
ALTER TABLE `sales_invoices`
  ADD COLUMN `rate_source_synced_at` DATETIME NULL;
ALTER TABLE `sales_invoices`
  ADD COLUMN `rate_source_market_basis` VARCHAR(64) NULL;
ALTER TABLE `sales_invoices`
  ADD COLUMN `rate_locked_at` DATETIME NULL;

ALTER TABLE `sales_invoice_items`
  ADD COLUMN `rate_source_basis` VARCHAR(64) NULL;
ALTER TABLE `sales_invoice_items`
  ADD COLUMN `rate_source_provider` VARCHAR(120) NULL;
ALTER TABLE `sales_invoice_items`
  ADD COLUMN `rate_source_timestamp` DATETIME NULL;
