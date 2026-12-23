-- =============================================================================
-- Migration 016: Non-Stock Size / HSN Safety Repair & Making Charge Per Gram
-- Non-destructive & safe for existing newjewel MySQL/MariaDB databases
-- =============================================================================

SET NAMES utf8mb4;

USE newjewel;

-- 1. Guarantee size, hsn_code, and making_per_gm across ornaments, POS, quotations, and orders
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
  ADD COLUMN IF NOT EXISTS `making_per_gm` DECIMAL(14,4) NOT NULL DEFAULT 0 AFTER `metal_amount`,
  ADD COLUMN IF NOT EXISTS `hallmark_charge` DECIMAL(14,4) NOT NULL DEFAULT 0 AFTER `stone_value`,
  ADD COLUMN IF NOT EXISTS `other_charges` DECIMAL(14,4) NOT NULL DEFAULT 0 AFTER `hallmark_charge`;

ALTER TABLE `quotation_items`
  ADD COLUMN IF NOT EXISTS `size` VARCHAR(64) NULL AFTER `purity_name`,
  ADD COLUMN IF NOT EXISTS `making_per_gm` DECIMAL(14,4) NOT NULL DEFAULT 0 AFTER `locked_rate`;

ALTER TABLE `customer_jewellery_orders`
  ADD COLUMN IF NOT EXISTS `size` VARCHAR(64) NULL AFTER `purity_name`,
  ADD COLUMN IF NOT EXISTS `making_per_gm` DECIMAL(14,2) NOT NULL DEFAULT 0.00 AFTER `metal_amount`;

-- Backfill safe HSN codes if missing on historical silver vs gold non-stock orders
UPDATE `non_stock_orders`
SET `hsn_code` = CASE WHEN LOWER(COALESCE(`metal_name`, '')) = 'silver' THEN '7114' ELSE '7113' END
WHERE `hsn_code` IS NULL OR TRIM(`hsn_code`) = '';

INSERT IGNORE INTO `schema_migrations` (`version`, `name`, `checksum`)
VALUES ('016', '016_pos_making_per_gm_and_nonstock_fields', 'mysql-016');
