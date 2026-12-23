-- =============================================================================
-- Migration 011: Part 2A Updates (Size fields, 20K purity & rate, Old Gold 8-field
-- support, Official Approved Showroom Rate non-overwrite default)
-- Non-destructive & safe for existing newjewel MySQL/MariaDB databases
-- =============================================================================

SET NAMES utf8mb4;

USE newjewel;

-- 1. Size fields across Ornaments, POS Billing, Quotations, Non-Stock Orders & Savings Orders
ALTER TABLE `ornaments`
  ADD COLUMN IF NOT EXISTS `size` VARCHAR(64) NULL AFTER `occasion`;

ALTER TABLE `sales_invoice_items`
  ADD COLUMN IF NOT EXISTS `size` VARCHAR(64) NULL AFTER `huid`;

ALTER TABLE `non_stock_orders`
  ADD COLUMN IF NOT EXISTS `size` VARCHAR(64) NULL AFTER `purity_name`;

ALTER TABLE `quotation_items`
  ADD COLUMN IF NOT EXISTS `size` VARCHAR(64) NULL AFTER `purity_name`;

ALTER TABLE `customer_jewellery_orders`
  ADD COLUMN IF NOT EXISTS `size` VARCHAR(64) NULL AFTER `purity_name`;

-- 2. Live rate snapshots 20K (833 Gold) column
ALTER TABLE `live_rate_snapshots`
  ADD COLUMN IF NOT EXISTS `gold_20k_per_gm` DECIMAL(12,2) NULL AFTER `gold_22k_per_gm`;

-- 3. Old Gold Exchange 8-field support
ALTER TABLE `old_gold_exchanges`
  ADD COLUMN IF NOT EXISTS `metal_type` VARCHAR(40) NOT NULL DEFAULT 'Gold' AFTER `item_description`,
  ADD COLUMN IF NOT EXISTS `testing_deduction` DECIMAL(14,4) NOT NULL DEFAULT 0 AFTER `deduction_amount`;

ALTER TABLE `old_gold_items`
  ADD COLUMN IF NOT EXISTS `metal_type` VARCHAR(40) NOT NULL DEFAULT 'Gold' AFTER `item_description`,
  ADD COLUMN IF NOT EXISTS `testing_deduction` DECIMAL(14,4) NOT NULL DEFAULT 0 AFTER `melting_loss_percent`;

ALTER TABLE `customer_order_old_gold`
  ADD COLUMN IF NOT EXISTS `item_description` VARCHAR(191) NULL AFTER `exchange_no`,
  ADD COLUMN IF NOT EXISTS `fine_gold_gm` DECIMAL(14,4) NOT NULL DEFAULT 0 AFTER `melting_loss_percent`;

-- 4. Ensure 20K (0.833) purity exists in purities & purity_master
INSERT IGNORE INTO `purities` (`metal_id`, `code`, `name`, `fineness`, `is_active`)
SELECT `id`, '20K', '20K (833 Gold)', 0.8330, 1
FROM `metals`
WHERE `code` = 'AU'
LIMIT 1;

INSERT IGNORE INTO `purity_master` (`metal_id`, `code`, `name`, `fineness`, `karat_label`, `is_active`)
SELECT `id`, '20K', '20K (833 Gold)', 0.8330, '20K', 1
FROM `metal_master`
WHERE `code` = 'AU'
LIMIT 1;

-- 5. Persist default invoice numbering padding setting

INSERT IGNORE INTO `system_settings` (`setting_key`, `setting_group`, `setting_value`, `updated_by`, `updated_at`)
SELECT 'invoice_padding', 'Invoice', CAST(COALESCE(`padding`, 3) AS CHAR), 'Migration011', NOW()
FROM `numbering_sequences`
WHERE `module_code` = 'SALES_INVOICE'
LIMIT 1;

INSERT IGNORE INTO `schema_migrations` (`version`, `name`, `checksum`)
VALUES ('011', '011_part2a_updates', 'mysql-011');
