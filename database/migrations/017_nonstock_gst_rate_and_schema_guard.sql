-- =============================================================================
-- Migration 017: Non-Stock GST Rate & Critical Schema Column Guard
-- Non-destructive & idempotent for existing newjewel MySQL/MariaDB databases
-- =============================================================================

SET NAMES utf8mb4;

USE newjewel;

ALTER TABLE `ornaments`
  ADD COLUMN IF NOT EXISTS `size` VARCHAR(64) NULL AFTER `occasion`,
  ADD COLUMN IF NOT EXISTS `making_per_gm` DECIMAL(14,4) NOT NULL DEFAULT 0 AFTER `making_cost`;

ALTER TABLE `sales_invoice_items`
  ADD COLUMN IF NOT EXISTS `hsn_code` VARCHAR(191) DEFAULT '7113' AFTER `category_name`,
  ADD COLUMN IF NOT EXISTS `size` VARCHAR(64) NULL AFTER `huid`,
  ADD COLUMN IF NOT EXISTS `making_per_gm` DECIMAL(14,4) NOT NULL DEFAULT 0 AFTER `metal_value`;

ALTER TABLE `non_stock_orders`
  ADD COLUMN IF NOT EXISTS `hsn_code` VARCHAR(32) NOT NULL DEFAULT '7113' AFTER `category_name`,
  ADD COLUMN IF NOT EXISTS `size` VARCHAR(64) NULL AFTER `purity_name`,
  ADD COLUMN IF NOT EXISTS `metal_amount` DECIMAL(14,4) NOT NULL DEFAULT 0 AFTER `rate_per_gm`,
  ADD COLUMN IF NOT EXISTS `making_per_gm` DECIMAL(14,4) NOT NULL DEFAULT 0 AFTER `metal_amount`,
  ADD COLUMN IF NOT EXISTS `hallmark_charge` DECIMAL(14,4) NOT NULL DEFAULT 0 AFTER `stone_value`,
  ADD COLUMN IF NOT EXISTS `other_charges` DECIMAL(14,4) NOT NULL DEFAULT 0 AFTER `hallmark_charge`,
  ADD COLUMN IF NOT EXISTS `gst_rate` DECIMAL(6,2) NOT NULL DEFAULT 3 AFTER `discount_amount`;

ALTER TABLE `quotation_items`
  ADD COLUMN IF NOT EXISTS `size` VARCHAR(64) NULL AFTER `purity_name`,
  ADD COLUMN IF NOT EXISTS `making_per_gm` DECIMAL(14,4) NOT NULL DEFAULT 0 AFTER `locked_rate`;

UPDATE `non_stock_orders` nso
JOIN `sales_invoice_items` sii ON sii.id = nso.invoice_item_id
SET nso.gst_rate = COALESCE(NULLIF(sii.gst_rate, 0), 3)
WHERE nso.gst_rate IS NULL OR nso.gst_rate = 0;

INSERT IGNORE INTO `schema_migrations` (`version`, `name`, `checksum`)
VALUES ('017', '017_nonstock_gst_rate_and_schema_guard', 'mysql-017');
