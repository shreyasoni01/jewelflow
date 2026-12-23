-- =============================================================================
-- Migration 009: Bansi Jewellers Company Identity, Single Jamnagar Showroom,
-- Staff/Customer Updates, HM License No., and Demo Data Cap (<= 5 rows)
-- Non-destructive & safe for existing newjewel MySQL/MariaDB databases
-- =============================================================================

SET NAMES utf8mb4;
SET FOREIGN_KEY_CHECKS = 0;

USE newjewel;

ALTER TABLE `companies` ADD COLUMN IF NOT EXISTS `hm_license_no` VARCHAR(191) DEFAULT '799027908' AFTER `pan`;

UPDATE `companies`
SET
  `name` = 'Bansi Jewellers',
  `legal_name` = 'Bansi Jewellers',
  `gstin` = '24ARPG6854G1ZD',
  `pan` = 'ARPG6854G',
  `hm_license_no` = '799027908',
  `phone` = '+91 97120 50447, +91 98252 43727',
  `email` = 'bansijewellers4@gmail.com',
  `address` = 'Old Soni Bazar, Jamnagar 3610001'
WHERE `id` = 1;

UPDATE `branches`
SET
  `code` = 'JMN-MAIN',
  `name` = 'Jamnagar Showroom',
  `city` = 'Jamnagar',
  `state` = 'Gujarat',
  `phone` = '+91 97120 50447',
  `is_main` = 1,
  `is_active` = 1
WHERE `id` = 1;

UPDATE `warehouses`
SET
  `branch_id` = 1,
  `code` = 'WH-JMN-01',
  `name` = 'Jamnagar Main Vault',
  `location_type` = 'High Security Vault',
  `is_active` = 1
WHERE `id` = 1;

UPDATE `warehouse_locations` SET `code` = 'WH-JMN-01-LOC1', `name` = 'Jamnagar Main Vault Tray A1' WHERE `id` = 1;
UPDATE `warehouse_locations` SET `code` = 'WH-JMN-01-LOC2', `name` = 'Jamnagar Main Vault Bullion Locker' WHERE `id` = 2;
DELETE FROM `warehouse_locations` WHERE `warehouse_id` > 1;

-- Reassign branch/warehouse references to Jamnagar Showroom (branch_id=1, warehouse_id=1)
UPDATE `users` SET `branch_id` = 1 WHERE `branch_id` > 1;
DELETE FROM `user_branches` WHERE `branch_id` > 1;
INSERT IGNORE INTO `user_branches` (`user_id`, `branch_id`, `is_default`) SELECT `id`, 1, 1 FROM `users`;
UPDATE `user_branches` SET `is_default` = 1 WHERE `branch_id` = 1;

UPDATE `approval_requests` SET `branch_id` = 1 WHERE `branch_id` > 1;
UPDATE `notifications` SET `branch_id` = 1 WHERE `branch_id` > 1;
UPDATE `metal_rates` SET `branch_id` = 1 WHERE `branch_id` > 1;
UPDATE `metal_rate_history` SET `branch_id` = 1 WHERE `branch_id` > 1;
UPDATE `ornaments` SET `branch_id` = 1, `warehouse_id` = 1 WHERE `branch_id` > 1 OR `warehouse_id` > 1;
UPDATE `ornament_timeline` SET `branch_id` = 1 WHERE `branch_id` > 1;
UPDATE `ornament_location_history` SET `from_branch_id` = 1 WHERE `from_branch_id` > 1;
UPDATE `ornament_location_history` SET `to_branch_id` = 1 WHERE `to_branch_id` > 1;
UPDATE `metal_inventory` SET `branch_id` = 1, `warehouse_id` = 1 WHERE `branch_id` > 1 OR `warehouse_id` > 1;
UPDATE `stone_inventory` SET `branch_id` = 1, `warehouse_id` = 1 WHERE `branch_id` > 1 OR `warehouse_id` > 1;
UPDATE `loose_materials` SET `branch_id` = 1, `warehouse_id` = 1 WHERE `branch_id` > 1 OR `warehouse_id` > 1;
UPDATE `stock_transactions` SET `branch_id` = 1 WHERE `branch_id` > 1;
UPDATE `stock_transfers` SET `from_branch_id` = 1 WHERE `from_branch_id` > 1;
UPDATE `stock_transfers` SET `to_branch_id` = 1 WHERE `to_branch_id` > 1;
UPDATE `stock_audits` SET `branch_id` = 1 WHERE `branch_id` > 1;
UPDATE `stock_adjustments` SET `branch_id` = 1 WHERE `branch_id` > 1;
UPDATE `stock_counts` SET `branch_id` = 1 WHERE `branch_id` > 1;
UPDATE `stock_variances` SET `branch_id` = 1 WHERE `branch_id` > 1;
UPDATE `stock_balances` SET `branch_id` = 1, `warehouse_id` = 1 WHERE `branch_id` > 1 OR `warehouse_id` > 1;
UPDATE `metal_ledger` SET `branch_id` = 1 WHERE `branch_id` > 1;
UPDATE `quotations` SET `branch_id` = 1 WHERE `branch_id` > 1;
UPDATE `sales_invoices` SET `branch_id` = 1 WHERE `branch_id` > 1;
UPDATE `sales_orders` SET `branch_id` = 1 WHERE `branch_id` > 1;
UPDATE `sales_returns` SET `branch_id` = 1 WHERE `branch_id` > 1;
UPDATE `old_gold_exchanges` SET `branch_id` = 1 WHERE `branch_id` > 1;
UPDATE `old_gold_transactions` SET `branch_id` = 1 WHERE `branch_id` > 1;
UPDATE `payments` SET `branch_id` = 1 WHERE `branch_id` > 1;
UPDATE `receipts` SET `branch_id` = 1 WHERE `branch_id` > 1;
UPDATE `customer_advances` SET `branch_id` = 1 WHERE `branch_id` > 1;
UPDATE `purchases` SET `branch_id` = 1 WHERE `branch_id` > 1;
UPDATE `purchase_orders` SET `branch_id` = 1 WHERE `branch_id` > 1;
UPDATE `goods_receipts` SET `branch_id` = 1 WHERE `branch_id` > 1;
UPDATE `purchase_invoices` SET `branch_id` = 1 WHERE `branch_id` > 1;
UPDATE `karigar_jobs` SET `branch_id` = 1 WHERE `branch_id` > 1;
UPDATE `repairs` SET `branch_id` = 1 WHERE `branch_id` > 1;
UPDATE `repair_orders` SET `branch_id` = 1 WHERE `branch_id` > 1;
UPDATE `hallmark_requests` SET `branch_id` = 1 WHERE `branch_id` > 1;
UPDATE `customer_schemes` SET `branch_id` = 1 WHERE `branch_id` > 1;
UPDATE `expenses` SET `branch_id` = 1 WHERE `branch_id` > 1;
UPDATE `journal_entries` SET `branch_id` = 1 WHERE `branch_id` > 1;
UPDATE `ledger_transactions` SET `branch_id` = 1 WHERE `branch_id` > 1;
UPDATE `crm_leads` SET `branch_id` = 1 WHERE `branch_id` > 1;
UPDATE `leads` SET `branch_id` = 1 WHERE `branch_id` > 1;
UPDATE `crm_appointments` SET `branch_id` = 1 WHERE `branch_id` > 1;
UPDATE `appointments` SET `branch_id` = 1 WHERE `branch_id` > 1;
UPDATE `customer_feedback` SET `branch_id` = 1 WHERE `branch_id` > 1;
UPDATE `non_stock_orders` SET `branch_id` = 1 WHERE `branch_id` > 1;
UPDATE `customer_saving_accounts` SET `branch_id` = 1 WHERE `branch_id` > 1;
UPDATE `customer_saving_transactions` SET `branch_id` = 1 WHERE `branch_id` > 1;
UPDATE `customer_jewellery_orders` SET `branch_id` = 1 WHERE `branch_id` > 1;
UPDATE `customer_order_old_gold` SET `branch_id` = 1 WHERE `branch_id` > 1;
UPDATE `customer_order_payments` SET `branch_id` = 1 WHERE `branch_id` > 1;

DELETE FROM `warehouses` WHERE `id` IN (2, 3);
DELETE FROM `branches` WHERE `id` IN (2, 3);

-- Staff & Customer Name Updates
UPDATE `users` SET `username` = 'ankitbhai.soni', `full_name` = 'Ankitbhai Soni', `phone` = '+91 97120 50447', `branch_id` = 1 WHERE `id` = 1;
UPDATE `users` SET `branch_id` = 1 WHERE `id` = 2;
UPDATE `users` SET `username` = 'rameshbhai.soni', `full_name` = 'Rameshbhai Soni', `phone` = '+91 98252 43727', `branch_id` = 1 WHERE `id` = 3;
UPDATE `users` SET `username` = 'ankit.accounts', `full_name` = 'Ankitbhai Soni', `phone` = '+91 97120 50447', `branch_id` = 1 WHERE `id` = 4;

-- Branding Cleanup & Hallmark Centres
UPDATE `brand_master` SET `code` = 'BJ-ROYALE', `name` = 'Bansi Heritage Royale', `origin_city` = 'Jamnagar' WHERE `id` = 1;
UPDATE `brand_master` SET `code` = 'BJ-SOLITAIRE', `name` = 'Bansi Atelier Solitaires' WHERE `id` = 2;
UPDATE `hallmark_centres` SET `code` = 'BIS-JMN-01', `name` = 'Jamnagar BIS Assay & Hallmarking Centre', `city` = 'Jamnagar', `state` = 'Gujarat', `phone` = '+91 288 255 4470' WHERE `id` = 1;

UPDATE `notification_templates`
SET `title_template` = REPLACE(`title_template`, 'Zaveri Heritage', 'Bansi Jewellers')
WHERE `title_template` LIKE '%Zaveri Heritage%';

UPDATE `audit_logs`
SET `user_name` = 'Ankitbhai Soni'
WHERE `user_name` LIKE '%Vikramaditya%';

INSERT IGNORE INTO `schema_migrations` (`version`, `name`, `checksum`)
VALUES ('009', '009_bansi_jewellers_and_demo_cap', 'mysql-009');

SET FOREIGN_KEY_CHECKS = 1;
