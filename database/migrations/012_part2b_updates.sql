-- =============================================================================
-- Migration 012: Part 2B Updates (Customer PAN index, Follow-up Time & Private Notes,
-- Order Photo / Wastage / Karigar Link / Change History, and Dedicated Customer Vault)
-- Non-destructive & safe for existing newjewel MySQL/MariaDB databases
-- =============================================================================

SET NAMES utf8mb4;

USE newjewel;

-- 1. Demo markers & PAN index
ALTER TABLE `customers`
  ADD COLUMN IF NOT EXISTS `is_demo` TINYINT(1) NOT NULL DEFAULT 0 AFTER `notes`;

ALTER TABLE `ornaments`
  ADD COLUMN IF NOT EXISTS `is_demo` TINYINT(1) NOT NULL DEFAULT 0 AFTER `remarks`;

ALTER TABLE `customer_saving_accounts`
  ADD COLUMN IF NOT EXISTS `is_demo` TINYINT(1) NOT NULL DEFAULT 0 AFTER `notes`;

-- 2. CRM Follow-up & Notes upgrades (time, internal private flag, authorized edit audit)
ALTER TABLE `customer_interactions`
  ADD COLUMN IF NOT EXISTS `follow_up_time` VARCHAR(32) NULL AFTER `follow_up_date`,
  ADD COLUMN IF NOT EXISTS `is_private` TINYINT(1) NOT NULL DEFAULT 1 AFTER `follow_up_time`,
  ADD COLUMN IF NOT EXISTS `updated_by` VARCHAR(120) NULL AFTER `created_by`,
  ADD COLUMN IF NOT EXISTS `updated_at` DATETIME NULL AFTER `updated_by`;

UPDATE `customer_interactions` SET `is_private` = 1 WHERE `is_private` IS NULL;

-- 3. Jewellery Order photo, wastage, Karigar & inventory linkage, demo marker
ALTER TABLE `customer_jewellery_orders`
  ADD COLUMN IF NOT EXISTS `photo_url` VARCHAR(255) NULL AFTER `huid`,
  ADD COLUMN IF NOT EXISTS `wastage_percent` DECIMAL(6,2) NOT NULL DEFAULT 0.00 AFTER `making_charge`,
  ADD COLUMN IF NOT EXISTS `wastage_charge` DECIMAL(14,2) NOT NULL DEFAULT 0.00 AFTER `wastage_percent`,
  ADD COLUMN IF NOT EXISTS `karigar_id` BIGINT UNSIGNED NULL AFTER `remarks`,
  ADD COLUMN IF NOT EXISTS `karigar_job_id` BIGINT UNSIGNED NULL AFTER `karigar_id`,
  ADD COLUMN IF NOT EXISTS `linked_ornament_id` BIGINT UNSIGNED NULL AFTER `karigar_job_id`,
  ADD COLUMN IF NOT EXISTS `is_demo` TINYINT(1) NOT NULL DEFAULT 0 AFTER `delivered_at`;

CREATE TABLE IF NOT EXISTS `customer_order_history` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `order_id` BIGINT UNSIGNED NOT NULL,
  `action_type` VARCHAR(40) NOT NULL DEFAULT 'EDIT',
  `summary` TEXT NOT NULL,
  `old_value_json` LONGTEXT NULL,
  `new_value_json` LONGTEXT NULL,
  `changed_by` VARCHAR(120) NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_coh_order` (`order_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 4. Dedicated Customer Vault (strictly isolated from showroom `ornaments` inventory)
CREATE TABLE IF NOT EXISTS `customer_vault_items` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `vault_code` VARCHAR(48) NOT NULL,
  `customer_id` BIGINT UNSIGNED NOT NULL,
  `item_name` VARCHAR(255) NOT NULL,
  `category_name` VARCHAR(120) NULL,
  `metal_name` VARCHAR(60) NOT NULL DEFAULT 'Gold',
  `purity_name` VARCHAR(40) NOT NULL DEFAULT '22K',
  `huid` VARCHAR(48) NULL,
  `size` VARCHAR(64) NULL,
  `gross_weight` DECIMAL(14,3) NOT NULL DEFAULT 0.000,
  `net_weight` DECIMAL(14,3) NOT NULL DEFAULT 0.000,
  `stone_weight` DECIMAL(14,3) NOT NULL DEFAULT 0.000,
  `photo_url` VARCHAR(255) NULL,
  `purchase_invoice_id` BIGINT UNSIGNED NULL,
  `purchase_invoice_no` VARCHAR(64) NULL,
  `purchase_date` VARCHAR(20) NULL,
  `purchase_value` DECIMAL(14,2) NOT NULL DEFAULT 0.00,
  `ownership_status` VARCHAR(40) NOT NULL DEFAULT 'In Customer Vault',
  `source_type` VARCHAR(40) NOT NULL DEFAULT 'Showroom Purchase',
  `source_order_id` BIGINT UNSIGNED NULL,
  `source_ornament_id` BIGINT UNSIGNED NULL,
  `notes` TEXT NULL,
  `is_demo` TINYINT(1) NOT NULL DEFAULT 0,
  `created_by` VARCHAR(120) NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uq_cvi_code` (`vault_code`),
  KEY `idx_cvi_customer` (`customer_id`),
  KEY `idx_cvi_huid` (`huid`),
  KEY `idx_cvi_invoice_no` (`purchase_invoice_no`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `customer_vault_transactions` (
  `id` BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  `vault_item_id` BIGINT UNSIGNED NOT NULL,
  `customer_id` BIGINT UNSIGNED NOT NULL,
  `event_type` VARCHAR(48) NOT NULL,
  `event_date` VARCHAR(20) NOT NULL,
  `reference_no` VARCHAR(120) NULL,
  `amount` DECIMAL(14,2) NOT NULL DEFAULT 0.00,
  `notes` TEXT NULL,
  `created_by` VARCHAR(120) NULL,
  `created_at` DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `idx_cvt_item` (`vault_item_id`),
  KEY `idx_cvt_customer` (`customer_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 5. Idempotently backfill customer_jewellery rows into customer_vault_items
ALTER TABLE `ornaments`
  ADD COLUMN IF NOT EXISTS `size` VARCHAR(64) NULL;

ALTER TABLE `ornament_images`
  ADD COLUMN IF NOT EXISTS `sort_order` BIGINT UNSIGNED DEFAULT 1;

INSERT IGNORE INTO `customer_vault_items` (
  `vault_code`, `customer_id`, `item_name`, `category_name`, `metal_name`, `purity_name`, `huid`, `size`,
  `gross_weight`, `net_weight`, `stone_weight`, `photo_url`, `purchase_invoice_id`, `purchase_invoice_no`,
  `purchase_date`, `purchase_value`, `ownership_status`, `source_type`, `source_ornament_id`, `notes`,
  `is_demo`, `created_by`
)
SELECT
  CONCAT('CV-2026-', LPAD(cj.`id`, 4, '0')),
  cj.`customer_id`,
  COALESCE(o.`name`, 'Jewellery Item'),
  COALESCE(c.`name`, 'Ornament'),
  COALESCE(m.`name`, 'Gold'),
  COALESCE(p.`code`, '22K'),
  o.`huid`,
  o.`size`,
  COALESCE(o.`gross_weight`, 0),
  COALESCE(o.`net_weight`, 0),
  COALESCE(o.`stone_weight`, 0),
  (SELECT oi.`file_path` FROM `ornament_images` oi WHERE oi.`ornament_id` = o.`id` ORDER BY oi.`is_primary` DESC, oi.`sort_order` ASC LIMIT 1),
  cj.`invoice_id`,
  si.`invoice_no`,
  cj.`acquired_date`,
  COALESCE(cj.`purchase_value`, 0),
  CASE WHEN cj.`status` = 'Owned' THEN 'In Customer Vault' ELSE COALESCE(cj.`status`, 'In Customer Vault') END,
  'Showroom Purchase',
  cj.`ornament_id`,
  CASE WHEN cj.`certificate_no` IS NOT NULL THEN CONCAT('Certificate: ', cj.`certificate_no`) ELSE NULL END,
  0,
  'System'
FROM `customer_jewellery` cj
JOIN `ornaments` o ON o.`id` = cj.`ornament_id`
LEFT JOIN `categories` c ON c.`id` = o.`category_id`
LEFT JOIN `metals` m ON m.`id` = o.`metal_id`
LEFT JOIN `purities` p ON p.`id` = o.`purity_id`
LEFT JOIN `sales_invoices` si ON si.`id` = cj.`invoice_id`;

INSERT INTO `customer_vault_transactions` (
  `vault_item_id`, `customer_id`, `event_type`, `event_date`, `reference_no`, `amount`, `notes`, `created_by`
)
SELECT
  cvi.`id`,
  cvi.`customer_id`,
  'Purchase',
  COALESCE(cvi.`purchase_date`, CURDATE()),
  COALESCE(cvi.`purchase_invoice_no`, cvi.`vault_code`),
  cvi.`purchase_value`,
  CONCAT('Acquired via showroom purchase (', COALESCE(cvi.`purchase_invoice_no`, cvi.`vault_code`), ')'),
  'System'
FROM `customer_vault_items` cvi
WHERE NOT EXISTS (
  SELECT 1 FROM `customer_vault_transactions` cvt WHERE cvt.`vault_item_id` = cvi.`id`
);

UPDATE `customers` SET `is_demo` = 1 WHERE `customer_code` IN ('CUS-1001', 'CUS-1002', 'CUS-1003', 'CUST-0001', 'CUST-0002', 'CUST-0003');
UPDATE `ornaments` SET `is_demo` = 1 WHERE `ornament_code` IN ('ORN-2026-001', 'ORN-2026-002', 'ORN-2026-003', 'ORN-2026-004', 'ORN-2026-005');
UPDATE `customer_saving_accounts` SET `is_demo` = 1 WHERE `account_no` IN ('SAV-2026-001', 'SAV-2026-002');

INSERT IGNORE INTO `schema_migrations` (`version`, `name`, `checksum`)
VALUES ('012', '012_part2b_updates', 'mysql-012');
